import asyncio
import json
from typing import Literal

from fastapi import (
    APIRouter,
    HTTPException,
    Request,
    Response,
    WebSocket,
    WebSocketDisconnect,
)
from pydantic import Field
from sqlalchemy import delete, select
from starlette.concurrency import run_in_threadpool

from .auth import (
    COOKIE,
    Body,
    Ctx,
    Message,
    Name,
    current,
    get,
    identify,
    pick,
    require,
)
from .companion import check as companion_authorized
from .companion import ice
from .db import (
    ORIGIN,
    Assignment,
    Attempt,
    Challenge,
    Event,
    Login,
    Media,
    Member,
    Org,
    Revision,
    cipher,
    now,
    session,
)
from .exams import Decision, access, expired, revisions, seal, spec, writable

router = APIRouter()
technical = {
    "offline",
    "online",
    "latency",
    "camera stopped",
    "microphone stopped",
    "share stopped",
    "recording failed",
    "heartbeat lost",
    "connection lost",
    "camera dark",
    "audio noise",
    "model unavailable",
    "camera frozen",
    "media restored",
    "recording restored",
}
contextual = {
    "tab hidden",
    "focus lost",
    "fullscreen exit",
    "clipboard",
    "navigation",
    "face absent",
    "orientation away",
    "voice activity",
    "shortcut",
}
alerts = {"multiple faces", "cell phone", "book", "laptop", "prolonged absence"}
models = {
    "face absent": "BlazeFace short range 1",
    "orientation away": "BlazeFace geometry 1",
    "multiple faces": "BlazeFace short range 1",
    "prolonged absence": "BlazeFace short range 1",
    **{x: "EfficientDet Lite0 1" for x in ("cell phone", "book", "laptop")},
}
categories = {
    **dict.fromkeys(technical, "technical"),
    **dict.fromkeys(contextual, "context"),
    **dict.fromkeys(alerts, "review"),
    "refresh": "information",
}


class Signal(Body):
    kind: Name
    confidence: float | None = Field(default=None, ge=0, le=1)
    duration: float = Field(default=0, ge=0, le=86400)


class Health(Body):
    camera: bool
    microphone: bool
    screen: bool
    latency: int = Field(ge=0, le=360000)


class Action(Decision):
    action: Literal[
        "pause",
        "resume",
        "terminate",
        "warn",
        "note",
        "bookmark",
        "escalate",
        "sign off",
    ]


class Review(Body):
    status: Literal[
        "Confirmed violation",
        "False positive",
        "Technical issue",
        "Permitted activity",
        "Insufficient evidence",
        "Requires further review",
    ]
    comment: Message


class Chat(Body):
    message: Message


def record(s, t, p, kind, category, author, message="", confidence=None, duration=0):
    if not message and s.find(
        Event,
        Event.attempt == t.id,
        Event.kind == kind,
        Event.created > now() - p["cooldown"],
    ):
        return None
    return s.put(
        Event,
        attempt=t.id,
        kind=kind,
        category=category,
        author=author,
        message=message,
        confidence=confidence,
        duration=duration,
        model=models.get(kind, ""),
    )


def disposition(e):
    return e.reviews[-1]["status"] if e.reviews else ""


def priority(events):
    weights = []
    for e in events:
        if e.category in ("technical", "information", "chat"):
            continue
        d = disposition(e)
        if d in (
            "Technical issue",
            "False positive",
            "Permitted activity",
            "Insufficient evidence",
        ):
            continue
        if d == "Confirmed violation":
            return "Human review", ["Human-confirmed incident"]
        weight = (
            (2 if e.category == "review" else 1)
            * (1 + min(e.duration / 30, 1))
            * (e.confidence if e.confidence != None else 1)
        )
        weights.append((e.kind, weight))
    points = sum(w for _, w in weights)
    label = (
        "High"
        if points >= 6
        else "Moderate"
        if points >= 2
        else "Low"
        if points
        else "None"
    )
    return label, [f"{k} +{w:.1f}" for k, w in weights]


def supervises(c):
    c.allow("admin", "proctor", "auditor")


@router.post("/attempts/{id}/heartbeat")
def heartbeat(id: str, b: Health, c: Ctx):
    c.allow("candidate")
    t, a, p = access(c, id)
    if expired(t, p):
        seal(c.s, t, a, p, "expired")
    if not t.ended:
        t.heartbeat = now()
        t.devices = b.model_dump()
    return pick(t, "state deadline paused ended reason") | {
        "server": now(),
        "messages": messages(c, t),
    }


@router.post("/attempts/{id}/events")
def signal(id: str, b: Signal, c: Ctx):
    c.allow("candidate")
    t, a, p = access(c, id)
    require(b.kind in categories, "Unsupported event", 422)
    if t.ended:
        return {}
    if b.kind in models:
        require(p["level"] != "Basic")
    if b.kind in ("cell phone", "laptop", "book"):
        require(b.kind in p["objects"])
    e = record(
        c.s,
        t,
        p,
        b.kind,
        categories[b.kind],
        c.u.id,
        confidence=b.confidence,
        duration=b.duration,
    )
    return {"id": e.id if e else None}


def messages(c, t):
    return [
        pick(e, "id kind message created author")
        for e in reversed(
            c.s.rows(
                Event,
                Event.attempt == t.id,
                Event.kind.in_(["message", "warn", "pause", "resume", "terminate"]),
                limit=100,
            )
        )
    ]


@router.post("/attempts/{id}/messages")
def send(id: str, b: Chat, c: Ctx):
    c.allow("admin", "proctor", "candidate")
    t, a, p = access(c, id)
    require(not t.ended, "Session closed", 409)
    record(c.s, t, p, "message", "chat", c.u.id, b.message)
    c.log("message", id)
    return messages(c, t)


@router.get("/monitor")
def monitor(c: Ctx):
    supervises(c)
    rows = []
    for t in c.s.rows(Attempt):
        a = get(c.s, Assignment, t.assignment)
        if c.u.role == "proctor" and a.proctor != c.u.id:
            continue
        p = spec(c.s, a)
        events = c.s.rows(Event, Event.attempt == t.id, limit=None)
        rank, weights = priority(events)
        rows.append(
            pick(
                t, "id state deadline paused heartbeat devices created ended signed_off"
            )
            | dict(
                candidate=get(c.s, Member, a.candidate).name,
                title=p["title"],
                level=p["level"],
                version=a.version,
                answered=sum(bool(x["value"]) for x in revisions(c.s, t).values()),
                count=len(t.order),
                priority=rank,
                explanation=weights,
                technical=sum(e.category == "technical" for e in events),
                confirmed=sum(disposition(e) == "Confirmed violation" for e in events),
            )
        )
    return {"items": rows, "server": now()}


@router.get("/attempts/{id}/timeline")
def timeline(id: str, c: Ctx):
    supervises(c)
    t, a, p = access(c, id)
    events = [
        pick(
            e,
            "id kind category duration model author message confidence created reviews",
        )
        for e in c.s.rows(Event, Event.attempt == id, limit=None)
    ]
    events.extend(
        dict(
            id=r.id,
            created=r.created,
            kind="Answer saved • Q" + str(t.order.index(r.q) + 1),
            category="information",
            reviews=[],
        )
        for r in c.s.rows(Revision, Revision.attempt == id, limit=None)
    )
    media = [
        pick(m, "id track offset created size")
        for m in c.s.rows(Media, Media.attempt == id, Media.expires > now(), limit=None)
    ]
    return {
        "events": sorted(events, key=lambda x: x["created"], reverse=True),
        "media": media,
        "messages": messages(c, t),
    }


@router.post("/attempts/{id}/action")
def intervene(id: str, c: Ctx, b: Action):
    c.allow("admin", "proctor")
    t, a, p = access(c, id)
    op = b.action
    if op == "sign off":
        require(t.ended, "Wait for submission", 409)
        for e in c.s.rows(
            Event,
            Event.attempt == id,
            Event.category.in_(["context", "review"]),
            limit=None,
        ):
            require(
                disposition(e) not in ("", "Requires further review"),
                "Resolve outstanding signals before sign-off",
                409,
            )
        t.signed_off = True
    else:
        require(not t.ended and not expired(t, p), "Attempt ended", 409)
        if op == "pause":
            writable(t, p)
            t.paused = now()
            t.state = "paused"
        if op == "resume":
            require(t.paused, "Not paused", 409)
            end = t.deadline + now() - t.paused
            t.deadline = min(p["end"] or end, end)
            t.paused = 0
            t.state = "running"
        if op == "terminate":
            seal(c.s, t, a, p, "terminated")
    record(
        c.s, t, p, op, "review" if op == "escalate" else "information", c.u.id, b.reason
    )
    c.log(op, id)
    return {}


@router.post("/events/{id}/review")
def review(id: str, c: Ctx, b: Review):
    c.allow("admin", "proctor")
    e = get(c.s, Event, id)
    t, a, p = access(c, e.attempt)
    require(e.category in ("context", "review", "technical"))
    require(
        e.category != "technical" or b.status != "Confirmed violation",
        "Technical issues cannot be classified as violations",
        422,
    )
    e.reviews = [*e.reviews, b.model_dump() | {"reviewer": c.u.name, "created": now()}]
    t.signed_off = False
    c.log("reviewed " + b.status, id)
    return {}


@router.post("/attempts/{id}/media/{track}")
async def upload(
    id: str, track: Literal["camera", "screen"], offset: float, request: Request
):
    require(
        request.headers.get("content-type", "").startswith("video/webm")
        and 0 <= offset <= 130000,
        "Invalid recording",
        422,
    )
    buf = bytearray()
    async for part in request.stream():
        buf.extend(part)
        require(len(buf) <= 8 * 1024**2, "Segment too large", 413)
    require(
        buf.startswith(b"\x1aE\xdf\xa3") and b"webm" in buf[:128], "Expected WebM", 422
    )

    def persist():
        with session() as s:
            c = current(request, s)
            c.allow("candidate")
            t, a, p = access(c, id)
            require(
                p["level"] in ("Advanced", "Ultra")
                and (not t.ended or now() - t.ended < 90)
            )
            old = s.find(
                Media, Media.attempt == id, Media.offset == offset, Media.track == track
            )
            if old:
                return {"id": old.id}
            m = s.put(
                Media,
                attempt=id,
                track=track,
                offset=offset,
                size=len(buf),
                expires=t.created + t.consent["retention"] * 86400,
                payload=cipher.encrypt(bytes(buf)),
            )
            return {"id": m.id}

    return await run_in_threadpool(persist)


@router.get("/media/{id}")
def download(id: str, c: Ctx):
    supervises(c)
    m = get(c.s, Media, id)
    t, a, p = access(c, m.attempt)
    require(m.expires > now(), "Evidence expired", 410)
    c.log("viewed evidence", id)
    return Response(
        cipher.decrypt(m.payload),
        media_type="video/webm",
        headers={"Content-Disposition": "inline"},
    )


def sweep():
    with session() as s:
        ids = s.scalars(select(Org.id)).all()
        s.execute(delete(Login).where(Login.expires <= now()))
        s.execute(delete(Challenge).where(Challenge.expires <= now()))
    for oid in ids:
        with session() as s:
            s.bind_org(oid)
            s.execute(delete(Media).where(Media.expires <= now()))
            for t in s.rows(Attempt, Attempt.ended == 0, limit=None):
                a = get(s, Assignment, t.assignment)
                p = spec(s, a)
                if expired(t, p):
                    seal(s, t, a, p, "expired")
                elif now() - t.heartbeat > 25 and not s.find(
                    Event,
                    Event.attempt == t.id,
                    Event.kind == "heartbeat lost",
                    Event.created >= t.heartbeat,
                ):
                    record(s, t, p, "heartbeat lost", "technical", "system")


peers = {}


def permitted(ws, id, initial=False):
    with session(initial) as s:
        secondary = ws.query_params.get("secondary") == "1"
        if secondary and ws.cookies.get("sentinel_camera"):
            code, _ = companion_authorized(
                s, id, ws.cookies["sentinel_camera"], "camera"
            )
            if initial:
                s.audit(code.user, "secondary connection", id)
            return "mobile", code.user
        c = identify(s, ws.cookies.get(COOKIE, ""), initial)
        c.allow("candidate", "admin", "proctor")
        t, a, p = access(c, id)
        require(not t.ended and p["level"] != "Basic" and not expired(t, p))
        if initial:
            c.log("live connection", id)
        if secondary:
            require(c.u.role != "candidate" and p["level"] == "Ultra")
            return "secondary", c.u.id
        return ("candidate" if c.u.role == "candidate" else "staff"), c.u.id


@router.websocket("/live/{id}")
async def live(ws: WebSocket, id: str):
    if ws.headers.get("origin") != ORIGIN:
        await ws.close(code=1008)
        return
    me = None
    try:
        me, user = await run_in_threadpool(permitted, ws, id, True)
        await ws.accept()
        link = (id, me)
        await ws.send_json({"type": "config", "ice": ice(user)})
        other = (
            id,
            {
                "candidate": "staff",
                "staff": "candidate",
                "secondary": "mobile",
                "mobile": "secondary",
            }[me],
        )
        if link in peers:
            await peers[link].close(code=4000)
        peers[link] = ws
        if other in peers:
            await peers[
                (id, "secondary" if me in ("mobile", "secondary") else "staff")
            ].send_json({"type": "ready"})
        while peers.get(link) == ws:
            try:
                data = await asyncio.wait_for(ws.receive_text(), timeout=8)
                require(len(data) < 64000)
            except asyncio.TimeoutError:
                data = ""
            await run_in_threadpool(permitted, ws, id)
            if data and other in peers:
                msg = json.loads(data)
                require(
                    isinstance(msg, dict)
                    and msg.get("type") in ("offer", "answer", "ice", "quality")
                )
                await peers[other].send_json(msg)
    except HTTPException:
        try:
            await ws.close(code=4001)
        except RuntimeError:
            pass
    except (WebSocketDisconnect, ValueError, RuntimeError):
        pass
    finally:
        if me and peers.get((id, me)) == ws:
            peers.pop((id, me))
            if other in peers:
                try:
                    await peers[other].send_json({"type": "left"})
                except RuntimeError:
                    pass
        try:
            await ws.close()
        except RuntimeError:
            pass
