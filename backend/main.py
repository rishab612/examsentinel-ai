import logging
import os
import threading
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from . import (
    analytics,
    auth,
    billing,
    coding,
    companion,
    exams,
    monitor,
    passkeys,
    reports,
)
from .auth import DB, Body, Ctx, Message, get, pick
from .db import ORIGIN, PROD, Audit, Member, Notice, Org, Ticket, engine, migrate, now
from .monitor import Chat, sweep


def worker(stop):
    while not stop.wait(5):
        try:
            sweep()
        except Exception:
            logging.exception("Maintenance failed")


@asynccontextmanager
async def lifespan(app):
    if not PROD:
        migrate()
    else:
        with engine.connect() as db:
            if db.scalar(
                text(
                    "SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname=current_user"
                )
            ):
                raise RuntimeError("Use a restricted runtime role")
            if db.scalar(text("SELECT max(version) FROM schema_revision")) != 3:
                raise RuntimeError("Apply migrations before serving")
    # Vercel functions are short-lived and may scale horizontally. A perpetual
    # sweep thread in every warm function creates competing database sessions
    # and can exhaust Supabase's connection quota. Run maintenance only in the
    # long-lived self-hosted process; production deployments can invoke sweep
    # from a scheduled job instead.
    stop = threading.Event()
    thread = None
    if not os.getenv("VERCEL"):
        thread = threading.Thread(target=worker, args=(stop,), daemon=True)
        thread.start()
    yield
    if thread:
        stop.set()
        thread.join(timeout=10)


app = FastAPI(
    title="ExamSentinel AI",
    version="1.0",
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url="/api/v1/openapi.json",
)
prefix = "/api/v1"
for mod in (
    analytics,
    auth,
    exams,
    monitor,
    billing,
    passkeys,
    reports,
    coding,
    companion,
):
    app.include_router(mod.router, prefix=prefix)
limits = defaultdict(deque)


@app.exception_handler(IntegrityError)
async def conflict(request, exc):
    return JSONResponse({"detail": "Conflicting record. Refresh and try again."}, 409)


@app.middleware("http")
async def guard(request: Request, call_next):
    path = request.url.path
    if not PROD and request.url.hostname not in (
        "localhost",
        "127.0.0.1",
        "::1",
        "testserver",
    ) and path.startswith("/api/"):
        return JSONResponse({"detail": "Local mode only"}, 403)
    if path.startswith("/api/"):
        special = (
            "/code/" in path
            or path.startswith(prefix + "/auth/")
            or path == prefix + "/contact"
        )
        ip = request.client.host if request.client else "unknown"
        key = (ip, special)
        bucket = limits[key]
        while bucket and bucket[0] < now() - 60:
            bucket.popleft()
        if len(bucket) >= (30 if special else 600):
            return JSONResponse({"detail": "Try again in one minute"}, 429)
        bucket.append(now())
        if request.method != "GET":
            if (
                request.headers.get("origin", ORIGIN) != ORIGIN
                or request.headers.get("sec-fetch-site", "") == "cross-site"
            ):
                return JSONResponse({"detail": "Origin rejected"}, 403)
            if request.headers.get("content-type", "").split(";")[0] not in (
                "application/json",
                "video/webm",
            ):
                return JSONResponse({"detail": "Unsupported content type"}, 415)
            length = request.headers.get("content-length", "0")
            if not length.isdigit() or int(length) > 9 * 1024**2:
                return JSONResponse({"detail": "Request too large"}, 413)
    result = await call_next(request)
    result.headers.update(
        {
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "X-Frame-Options": "DENY",
            "Permissions-Policy": "camera=(self), microphone=(self), display-capture=(self), geolocation=()",
            "Content-Security-Policy": "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; img-src 'self' data:; connect-src 'self' "
            + ORIGIN.replace("http", "ws", 1)
            + "; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
            "Cache-Control": "no-store" if path.startswith("/api") else "no-cache",
        }
    )
    if PROD:
        result.headers["Strict-Transport-Security"] = "max-age=31536000"
    return result


@app.get(prefix + "/health")
def health(s: DB):
    s.execute(select(Org.id).limit(1))
    return {
        "database": "available",
        "server": now(),
        "local": not PROD,
        "mail": bool(os.getenv("SMTP_HOST")),
    }


class Support(Body):
    kind: Literal[
        "Technical",
        "Appeal",
        "Accommodation",
        "Access",
        "Correction",
        "Deletion",
        "Billing",
    ]
    message: Message


@app.post(prefix + "/tickets")
def ticket(c: Ctx, b: Support):
    row = c.s.put(Ticket, owner=c.u.id, **b.model_dump())
    c.log("opened " + b.kind, row.id)
    return {"id": row.id}


@app.get(prefix + "/tickets")
def tickets(c: Ctx):
    return [
        pick(t, "id kind message reply created")
        | {"name": get(c.s, Member, t.owner).name}
        for t in c.s.rows(
            Ticket, *([] if c.u.role == "admin" else [Ticket.owner == c.u.id])
        )
    ]


@app.post(prefix + "/tickets/{id}")
def resolve(id: str, c: Ctx, b: Chat):
    c.allow("admin")
    t = get(c.s, Ticket, id)
    t.reply = b.message
    c.notify(t.owner, "Response to " + t.kind + " request • " + b.message)
    c.log("responded to ticket", id)
    return {}


@app.get(prefix + "/audit")
def audit(c: Ctx):
    c.allow("admin", "auditor", "platform")
    return [
        pick(a, "actor action target created signature previous")
        for a in c.s.rows(Audit)
    ]


@app.get(prefix + "/notifications")
def notifications(c: Ctx):
    return [
        pick(n, "id message seen created")
        for n in c.s.rows(Notice, Notice.owner == c.u.id)
    ]


@app.post(prefix + "/notifications/read")
def seen(c: Ctx):
    for n in c.s.rows(Notice, Notice.owner == c.u.id):
        n.seen = True
    return {}


dist = Path(__file__).resolve().parent.parent / "web" / "dist"
if dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True), name="website")
