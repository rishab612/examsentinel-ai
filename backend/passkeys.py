"""Tenant-scoped WebAuthn using one-time challenges and user verification."""

import json
import secrets
from urllib.parse import urlsplit

from fastapi import APIRouter, Request, Response
from pydantic import Field
from webauthn import (
    base64url_to_bytes,
    generate_authentication_options,
    generate_registration_options,
    options_to_json,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers.exceptions import WebAuthnException
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria,
    PublicKeyCredentialDescriptor,
    UserVerificationRequirement,
)

from .auth import DB, Body, Credentials, Ctx, check, enter, get, require
from .db import ORIGIN, Challenge, Member, Org, Passkey, digest, now

router = APIRouter(prefix="/auth/passkeys")
rp = urlsplit(ORIGIN).hostname
uv = UserVerificationRequirement.REQUIRED


class Confirm(Body):
    password: str = Field(max_length=200)


class Proof(Body):
    challenge: str = Field(min_length=16, max_length=200)
    credential: dict


def descriptors(s, user):
    return [
        PublicKeyCredentialDescriptor(id=base64url_to_bytes(x.id))
        for x in s.rows(Passkey, Passkey.user == user)
    ]


def make(s, u, options, purpose):
    obj = json.loads(options_to_json(options))
    if u:
        s.put(
            Challenge,
            id=digest(obj["challenge"]),
            org=u.org,
            user=u.id,
            purpose=purpose,
            expires=now() + 180,
        )
    return obj


def consume(s, b, purpose):
    token = s.get(Challenge, digest(b.challenge), with_for_update=True)
    require(
        token and token.expires > now() and token.purpose == purpose,
        "Challenge unavailable",
        409,
    )
    s.delete(token)
    return token


@router.post("/enroll")
def enroll(c: Ctx, b: Confirm):
    require(check(c.u.password, b.password), "Incorrect password")
    options = generate_registration_options(
        rp_id=rp,
        rp_name="ExamSentinel AI",
        user_name=c.o.slug + " / " + c.u.email,
        user_id=c.u.id.encode(),
        user_display_name=c.u.name,
        authenticator_selection=AuthenticatorSelectionCriteria(user_verification=uv),
        exclude_credentials=descriptors(c.s, c.u.id),
    )
    return make(c.s, c.u, options, "enroll")


@router.post("/register")
def register(c: Ctx, b: Proof):
    token = consume(c.s, b, "enroll")
    require(token.user == c.u.id)
    try:
        result = verify_registration_response(
            credential=b.credential,
            expected_origin=ORIGIN,
            expected_rp_id=rp,
            expected_challenge=base64url_to_bytes(b.challenge),
            require_user_verification=True,
        )
    except (WebAuthnException, ValueError, KeyError, TypeError):
        require(False, "Passkey verification failed", 400)
    c.s.put(
        Passkey,
        id=b.credential["id"],
        user=c.u.id,
        public_key=result.credential_public_key,
        counter=result.sign_count,
    )
    c.log("added passkey", c.u.id)
    return {}


@router.post("/options")
def options(b: Credentials, s: DB):
    o = s.find(Org, Org.slug == b.slug)
    u = None
    if o and o.enabled:
        s.bind_org(o.id)
        u = s.find(
            Member,
            Member.email == b.email.lower(),
            Member.enabled.is_(True),
            Member.verified.is_(True),
        )
    ids = descriptors(s, u.id) if u else []
    if not ids:
        ids = [PublicKeyCredentialDescriptor(id=secrets.token_bytes(32))]
    return make(
        s,
        u,
        generate_authentication_options(
            rp_id=rp, user_verification=uv, allow_credentials=ids
        ),
        "webauthn",
    )


@router.post("/login")
def signin(b: Proof, s: DB, request: Request, response: Response):
    token = consume(s, b, "webauthn")
    s.bind_org(token.org)
    u = get(s, Member, token.user)
    require(u.verified and u.enabled and get(s, Org, u.org).enabled)
    key = get(s, Passkey, b.credential.get("id", ""))
    require(key.user == u.id)
    try:
        r = verify_authentication_response(
            credential=b.credential,
            expected_challenge=base64url_to_bytes(b.challenge),
            expected_rp_id=rp,
            expected_origin=ORIGIN,
            credential_public_key=key.public_key,
            credential_current_sign_count=key.counter,
            require_user_verification=True,
        )
    except (WebAuthnException, ValueError, KeyError, TypeError):
        require(False, "Invalid passkey", 400)
    key.counter = r.new_sign_count
    return enter(s, u, request, response)


@router.get("")
def keys(c: Ctx):
    return [
        {"id": p.id, "created": p.created}
        for p in c.s.rows(Passkey, Passkey.user == c.u.id)
    ]


@router.post("/remove")
def remove(c: Ctx, b: Confirm):
    require(check(c.u.password, b.password), "Incorrect password")
    for key in c.s.rows(Passkey, Passkey.user == c.u.id):
        c.s.delete(key)
    c.log("removed passkeys", c.u.id)
    return {}
