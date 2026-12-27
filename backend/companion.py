"""Explicit, short-lived pairing. A mobile grant only authorizes a single outbound WebRTC camera."""

import base64
import hmac
import io
import os
import secrets

import qrcode
from fastapi import APIRouter, Response
from pydantic import Field
from qrcode.image.svg import SvgPathImage
from sqlalchemy import delete

from .auth import DB, Body, Ctx, get, require
from .db import ORIGIN, PROD, Assignment, Attempt, Challenge, Member, Org, digest, now
from .exams import access, expired, spec

router = APIRouter()


def ice(user):
    # Only explicitly configured servers receive network metadata.
    items = []
    stun = os.getenv("STUN_URL")
    if stun:
        items.append({"urls": stun})
    turn = os.getenv("TURN_URL")
    secret = os.getenv("TURN_SECRET")
    if turn and secret:
        name = f"{int(now()) + 7200}:{user}"
        password = base64.b64encode(
            hmac.digest(secret.encode(), name.encode(), "sha1")
        ).decode()
        items.append({"urls": turn, "username": name, "credential": password})
    return items


@router.post("/attempts/{id}/pair")
def pair(id: str, c: Ctx):
    c.allow("candidate")
    t, a, p = access(c, id)
    require(p["level"] == "Ultra" and not t.ended and not expired(t, p))
    c.s.execute(
        delete(Challenge).where(
            Challenge.user == c.u.id,
            Challenge.purpose.in_(["pair/" + id, "camera/" + id]),
        )
    )
    value = secrets.token_urlsafe(32)
    c.s.put(
        Challenge,
        id=digest(value),
        org=c.o.id,
        user=c.u.id,
        expires=now() + 120,
        purpose="pair/" + id,
    )
    url = f"{ORIGIN}/#/companion/{id}/{value}"
    image = io.BytesIO()
    qrcode.make(url, image_factory=SvgPathImage).save(image)
    c.log("issued camera pairing", id)
    return {
        "link": url,
        "qr": "data:image/svg+xml;base64,"
        + base64.b64encode(image.getvalue()).decode(),
    }


class Consent(Body):
    token: str = Field(min_length=32, max_length=80)
    consent: bool


def check(s, id, token, purpose):
    code = s.get(Challenge, digest(token), with_for_update=True)
    require(
        code and code.expires > now() and code.purpose == purpose + "/" + id,
        "Pairing expired. Request a fresh code.",
        403,
    )
    s.bind_org(code.org, False)
    t = get(s, Attempt, id)
    a = get(s, Assignment, t.assignment)
    p = spec(s, a)
    require(
        get(s, Org, code.org).enabled
        and get(s, Member, code.user).enabled
        and code.user == a.candidate
        and p["level"] == "Ultra"
        and not t.ended
        and not expired(t, p)
    )
    return code, t


@router.post("/companion/{id}")
def redeem(id: str, b: Consent, s: DB, response: Response):
    require(b.consent)
    code, t = check(s, id, b.token, "pair")
    s.delete(code)
    token = secrets.token_urlsafe(32)
    ttl = min(129600, int(t.deadline - now()) + 600)
    s.put(
        Challenge,
        id=digest(token),
        org=code.org,
        user=code.user,
        purpose="camera/" + id,
        expires=now() + ttl,
    )
    response.set_cookie(
        "sentinel_camera",
        token,
        path="/api/v1/live/" + id,
        secure=PROD,
        httponly=True,
        samesite="strict",
        max_age=ttl,
    )
    s.audit(code.user, "paired secondary camera with consent", id)
    return {"title": spec(s, get(s, Assignment, t.assignment))["title"]}
