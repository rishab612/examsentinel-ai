"""Local, temporary Android practice session. Run as its own process only."""

import argparse
import csv
import hmac
import ipaddress
import os
import secrets
import tempfile
import threading
import time
from contextlib import asynccontextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def run(address, port, folder, qr_path):
    ip = ipaddress.ip_address(address)
    if ip.version != 4 or not any(
        ip in ipaddress.ip_network(x)
        for x in ("192.168.0.0/16", "10.0.0.0/8", "172.16.0.0/12", "127.0.0.0/8")
    ):
        raise SystemExit("Use a private IPv4 Wi-Fi address or loopback.")
    net = ipaddress.ip_network(address + "/24", strict=False)
    host = f"{address}:{port}"
    origin = f"http://{host}"
    os.environ.update(
        APP_ENV="test",
        PUBLIC_ORIGIN=origin,
        DATA_DIR=folder,
        DATABASE_URL="",
        SMTP_HOST="",
        EVIDENCE_KEY="",
    )
    import qrcode
    import uvicorn
    from qrcode.image.pure import PyPNGImage
    from fastapi import FastAPI, Request, Response
    from fastapi.responses import JSONResponse, FileResponse
    from fastapi.staticfiles import StaticFiles
    from pydantic import Field
    from backend import auth, db, exams, monitor
    from backend.auth import Body, Ctx, DB, require

    if (
        not db.sqlite
        or Path(db.engine.url.database).resolve().parent != Path(folder).resolve()
    ):
        raise RuntimeError("An isolated practice database is required.")
    web = ROOT / "web" / "dist-phone"
    if not (web / "phone.html").exists():
        raise SystemExit("Build the phone interface first.")
    db.migrate()
    with (ROOT / "Manual-Testing-50-Scenarios.csv").open(
        encoding="utf-8-sig", newline=""
    ) as file:
        items = []
        for row in csv.DictReader(file):
            question = exams.Item(**{k: v for k, v in row.items() if v})
            if question.kind != "Scenario":
                raise ValueError("Only manual practice scenarios may be imported")
            question.validate_key()
            items.append(question.model_dump() | {"id": db.uid()})
    if len(items) != 50:
        raise ValueError("Expected 50 questions")
    with db.session() as s:
        o = s.put(db.Org, slug="practice", name="Practice", plan="trial")
        s.bind_org(o.id)
        candidate = s.put(
            db.Member,
            role="candidate",
            name="Practice candidate",
            email="practice@example.invalid",
            verified=True,
        )
        paper = exams.Paper(
            title="Manual testing practice",
            description="Write your answers, mark questions for review and compare your responses with the grading criteria after submission.",
            instructions="Use test answers only. Answer as many questions as you like. The timer starts when you tap Start examination. You can submit early and review your answers. This practice session does not affect your official exam.",
            minutes=150,
            passing=60,
            level="Basic",
            attempts=3,
            shuffle=False,
            questions=[q["id"] for q in items],
        ).model_dump()
        exam = s.put(db.Exam, data=paper, status="published", number=1)
        version = s.put(
            db.Version, exam=exam.id, number=1, data=paper | {"questions": items}
        )
        s.put(db.Assignment, version=version.id, candidate=candidate.id, extra=0)
        member_id = candidate.id
        org_id = o.id

    code = "".join(
        secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(10)
    )
    url = origin + "/#/join/" + code
    start = time.monotonic()
    paired = None
    failures = []
    stop = threading.Event()

    def maintenance():
        while not stop.wait(5):
            if time.monotonic() > (
                (paired + 4 * 3600) if paired is not None else (start + 3600)
            ):
                server.should_exit = True
                break
            monitor.sweep()

    @asynccontextmanager
    async def lifespan(app):
        thread = threading.Thread(target=maintenance, daemon=True)
        thread.start()
        try:
            yield
        finally:
            stop.set()
            thread.join(10)
            db.engine.dispose()

    app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None, lifespan=lifespan)

    @app.middleware("http")
    async def practice_guard(request: Request, call_next):
        if (
            not request.client
            or ipaddress.ip_address(request.client.host) not in net
            or request.headers.get("host") != host
        ):
            return JSONResponse({"detail": "Wi-Fi only"}, 403)
        if request.method not in ("GET", "POST", "HEAD"):
            return JSONResponse({}, 405)
        if request.method == "POST":
            if (
                request.headers.get("origin") != origin
                or request.headers.get("content-type") != "application/json"
            ):
                return JSONResponse({"detail": "Invalid origin or request"}, 403)
            length = request.headers.get("content-length", "")
            if not length.isdigit() or int(length) > 200000:
                return JSONResponse({}, 413)
        response = await call_next(request)
        response.headers.update(
            {
                "Cache-Control": "no-store",
                "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'; object-src 'none'; base-uri 'none'",
                "Permissions-Policy": "camera=(), microphone=(), geolocation=(), display-capture=()",
                "X-Content-Type-Options": "nosniff",
                "Referrer-Policy": "no-referrer",
            }
        )
        return response

    def practice(data):
        data["org"]["practice"] = True
        return data

    @app.get("/api/v1/me")
    def profile(request: Request, s: DB):
        raw = request.cookies.get(auth.COOKIE, "")
        if not raw:
            return {}
        try:
            context = auth.identify(s, raw, False)
        except auth.HTTPException:
            return {}
        return practice(auth.info(context))

    class Access(Body):
        code: str = Field(min_length=10, max_length=10, pattern="^[A-Z0-9]{10}$")

    @app.post("/api/v1/join")
    def join(b: Access, request: Request, response: Response, s: DB):
        nonlocal paired
        current = time.monotonic()
        failures[:] = [n for n in failures if n > current - 60]
        require(len(failures) < 12, "Wait one minute before retrying.", 429)
        require(
            not paired and current < start + 3600,
            "This code was used or has expired. Open the original browser or restart the phone session.",
            409,
        )
        if not hmac.compare_digest(b.code, code):
            failures.append(current)
            require(False, "Check your practice code.", 403)
        s.bind_org(org_id)
        result = auth.enter(s, s.get(db.Member, member_id), request, response)
        paired = current
        return practice(result)

    @app.get("/api/v1/health")
    def health():
        return {"server": db.now()}

    @app.get("/api/v1/practice-review/{id}")
    def review(id: str, c: Ctx):
        t, a, p = exams.access(c, id)
        require(t.ended, "Submit the practice attempt first.", 403)
        answers = exams.revisions(c.s, t)
        return {
            "questions": [
                {k: q[k] for k in ("topic", "id", "prompt", "explanation")}
                | {"answer": answers.get(q["id"], {}).get("value", "")}
                for q in p["questions"]
            ]
        }

    # Explicit candidate-only routes. No admin, login, bank, recording or other endpoints.
    for route, fn in [
        ("assignments", exams.assignments),
        ("attempts/{id}", exams.read),
    ]:
        app.get("/api/v1/" + route)(fn)
    for route, fn in [
        ("assignments/{id}/start", exams.start),
        ("attempts/{id}/answers", exams.save),
        ("attempts/{id}/submit", exams.submit),
        ("attempts/{id}/events", monitor.signal),
        ("attempts/{id}/heartbeat", monitor.heartbeat),
    ]:
        app.post("/api/v1/" + route)(fn)

    @app.get("/")
    def index():
        return FileResponse(web / "phone.html")

    @app.get("/mark.svg")
    def logo():
        return FileResponse(web / "mark.svg")

    app.mount("/assets", StaticFiles(directory=web / "assets"))
    server = uvicorn.Server(
        uvicorn.Config(
            app,
            host=address,
            port=port,
            proxy_headers=False,
            access_log=False,
            ws="none",
            limit_concurrency=40,
        )
    )
    qr_path.parent.mkdir(parents=True, exist_ok=True)
    qrcode.make(url, image_factory=PyPNGImage, box_size=9, border=4).save(str(qr_path))
    print(
        f"Practice link {url}\nQR code at {qr_path}\nJoin within one hour. The session closes four hours after pairing. Ctrl+C stops it.",
        flush=True,
    )
    try:
        server.run()
    finally:
        db.engine.dispose()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--address", required=True)
    parser.add_argument("--port", type=int, default=8787)
    parser.add_argument(
        "--qr", type=Path, default=Path.home() / ".examsentinel" / "phone-practice.png"
    )
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="sentinel-practice-") as folder:
        run(args.address, args.port, folder, args.qr)
