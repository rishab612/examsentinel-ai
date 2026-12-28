import hmac
import logging
import os
import re
import secrets
import smtplib
import ssl
from dataclasses import dataclass
from email.message import EmailMessage
from typing import Annotated, Literal

import pyotp
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    Request,
    Response,
)
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints
from sqlalchemy import delete

from .db import (
    DESKTOP_REQUIRED,
    HOME,
    ORIGIN,
    PROD,
    Challenge,
    Lead,
    Login,
    Member,
    Notice,
    Org,
    Passkey,
    TenantSession,
    cipher,
    digest,
    now,
    session,
)

router = APIRouter()
ph = PasswordHasher()
dummy = ph.hash(secrets.token_urlsafe())
COOKIE = "__Host-sentinel" if PROD else "sentinel"
Name = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]
Password = Annotated[str, StringConstraints(min_length=12, max_length=200)]
Message = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)
]
Slug = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, to_lower=True, pattern=r"^[a-z0-9-]{3,48}$"
    ),
]


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Register(Body):
    name: Name
    email: EmailStr
    password: Password
    organization: Name
    slug: Slug


class Credentials(Body):
    email: EmailStr
    slug: Slug


class Signin(Credentials):
    password: str = Field(max_length=200)
    otp: str = ""


class Verify(Body):
    token: str = Field(min_length=20, max_length=160)
    password: Password | None = None


class Invite(Body):
    name: Name
    email: EmailStr
    department: str = Field(default="", max_length=100)
    role: Literal["admin", "examiner", "candidate", "proctor", "auditor"]


class Contact(Body):
    name: Name
    email: EmailStr
    purpose: Literal["Demo", "Sales", "Accommodation", "Support"]
    message: Message


class Settings(Body):
    name: Name
    color: str = Field(pattern="^#[A-Fa-f0-9]{6}$")
    retention: int = Field(ge=1, le=180)


def require(condition, detail="Access denied", status=403):
    if not condition:
        raise HTTPException(status, detail)


def get(s, model, id):
    obj = s.get(model, id)
    require(obj is not None, "Record unavailable", 404)
    return obj


def pick(obj, fields):
    return {k: getattr(obj, k) for k in fields.split()}


def database(request: Request):
    with session(request.method != "GET") as s:
        yield s


DB = Annotated[TenantSession, Depends(database, scope="function")]


@dataclass
class Context:
    s: TenantSession
    u: Member
    o: Org
    login: Login
    csrf: str

    def allow(self, *roles):
        require(self.u.role in roles)

    def log(self, action, target):
        self.s.audit(self.u.id, action, target)

    def notify(self, user, message):
        self.s.put(Notice, owner=user, message=message)


def identify(s, raw, write):
    login = s.get(Login, digest(raw))
    require(login and login.expires > now(), "Please sign in again", 401)
    s.bind_org(login.org, write)
    u = get(s, Member, login.user)
    o = get(s, Org, login.org)
    require(u.verified and u.enabled and o.enabled, "Account disabled", 401)
    return Context(s, u, o, login, digest("csrf/" + raw))


def current(request: Request, s: DB):
    write = request.method != "GET"
    c = identify(s, request.cookies.get(COOKIE, ""), write)
    if write:
        require(
            hmac.compare_digest(c.csrf, request.headers.get("x-csrf", "")),
            "Reload and retry",
        )
    return c


Ctx = Annotated[Context, Depends(current, scope="function")]


def info(c):
    return dict(
        user=pick(c.u, "id name role email department") | {"mfa": bool(c.u.otp)},
        org=pick(c.o, "name slug retention color plan")
        | {"desktop_required": DESKTOP_REQUIRED},
        csrf=c.csrf,
    )


def check(stored, password):
    try:
        return ph.verify(stored or dummy, password)
    except VerificationError:
        return False


def deliver(email, subject, body):
    msg = EmailMessage()
    msg["From"] = os.environ["MAIL_FROM"]
    msg["To"] = email
    msg["Subject"] = subject
    msg.set_content(body)
    try:
        with smtplib.SMTP(
            os.environ["SMTP_HOST"], int(os.getenv("SMTP_PORT", "587")), timeout=12
        ) as connection:
            connection.starttls(context=ssl.create_default_context())
            if os.getenv("SMTP_USER"):
                connection.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
            connection.send_message(msg)
    except Exception:
        logging.exception("Email delivery failed")


def issue(s, u, purpose, tasks):
    token = secrets.token_urlsafe(32)
    s.execute(
        delete(Challenge).where(Challenge.user == u.id, Challenge.purpose == purpose)
    )
    s.put(
        Challenge,
        id=digest(token),
        org=u.org,
        user=u.id,
        purpose=purpose,
        expires=now() + (604800 if purpose == "invite" else 1800),
    )
    url = ORIGIN + "/#/" + purpose + "/" + token
    if os.getenv("SMTP_HOST"):
        tasks.add_task(
            deliver,
            u.email,
            "ExamSentinel AI • " + purpose,
            "Open this one-time link for " + s.get(Org, u.org).slug + "\n" + url,
        )
        return {}
    if not PROD:
        return {"local_link": url}
    return {}


@router.post("/contact")
def contact(b: Contact, s: DB):
    return {"reference": s.put(Lead, **b.model_dump()).id}


@router.post("/auth/register")
def register(b: Register, s: DB, tasks: BackgroundTasks):
    require(
        b.slug != "platform-ops" and not s.find(Org, Org.slug == b.slug),
        "Choose a different organization ID",
        409,
    )
    o = s.put(Org, name=b.organization, slug=b.slug)
    s.bind_org(o.id)
    u = s.put(
        Member,
        name=b.name,
        email=b.email.lower(),
        role="admin",
        password=ph.hash(b.password),
    )
    s.audit(u.id, "organization created", o.id)
    return issue(s, u, "verify", tasks)


@router.post("/auth/forgot")
def forgot(b: Credentials, s: DB, tasks: BackgroundTasks):
    o = s.find(Org, Org.slug == b.slug)
    if o:
        s.bind_org(o.id)
        u = s.find(Member, Member.email == b.email.lower(), Member.enabled.is_(True))
        if (
            u
            and u.password
            and not os.getenv("SMTP_HOST")
            and not PROD
            and os.getenv("TEST_MAIL") != "1"
        ):
            local = issue(s, u, "reset" if u.verified else "verify", tasks)
            folder = HOME / "outbox"
            folder.mkdir(exist_ok=True)
            (folder / (u.id + ".txt")).write_text(local["local_link"])
            return {}
        if (
            u
            and (os.getenv("SMTP_HOST") or os.getenv("TEST_MAIL") == "1")
            and u.password
        ):
            return issue(s, u, "reset" if u.verified else "verify", tasks)
    return {}


def enter(s, u, request, response):
    raw = secrets.token_urlsafe(36)
    login = s.put(
        Login,
        id=digest(raw),
        org=u.org,
        user=u.id,
        expires=now() + 43200,
        device=request.headers.get("user-agent", "")[:240],
    )
    response.set_cookie(
        COOKIE, raw, max_age=43200, secure=PROD, httponly=True, samesite="lax", path="/"
    )
    s.audit(u.id, "signed in", u.id)
    return info(Context(s, u, s.get(Org, u.org), login, digest("csrf/" + raw)))


@router.post("/auth/verify")
def verify(b: Verify, s: DB, request: Request, response: Response):
    ch = s.get(Challenge, digest(b.token), with_for_update=True)
    require(
        ch and ch.expires > now() and ch.purpose in {"verify", "invite", "reset"},
        "This link has expired or has already been used",
        409,
    )
    s.bind_org(ch.org)
    u = get(s, Member, ch.user)
    require(u.enabled and s.get(Org, ch.org).enabled)
    if ch.purpose == "reset":
        s.execute(delete(Passkey).where(Passkey.user == u.id))
    if ch.purpose != "verify":
        require(b.password, "Choose a password", 422)
        u.password = ph.hash(b.password)
    u.verified = True
    u.locked = u.failures = 0
    s.delete(ch)
    s.execute(delete(Login).where(Login.user == u.id))
    s.audit(u.id, ch.purpose, u.id)
    if u.otp:
        return {"login": True}
    return enter(s, u, request, response)


@router.post("/auth/login")
def login(
    b: Signin, s: DB, request: Request, response: Response, tasks: BackgroundTasks
):
    o = s.find(Org, Org.slug == b.slug)
    u = None
    if o and o.enabled:
        s.bind_org(o.id)
        u = s.find(Member, Member.email == b.email.lower())
    good = check(u.password if u else dummy, b.password)
    if not u or not u.verified or not u.enabled or u.locked > now():
        good = False
    if good and u.otp:
        step = int(now() / 30)
        good = (
            step > u.last_otp
            and b.otp.isdigit()
            and len(b.otp) == 6
            and pyotp.TOTP(cipher.decrypt(u.otp.encode()).decode()).verify(b.otp)
        )
        if good:
            u.last_otp = step
    if not good:
        if u and u.locked <= now():
            u.failures += 1
            if u.failures >= 6:
                u.locked = now() + 900
                u.failures = 0
                s.audit(u.id, "login temporarily locked", u.id)
                if os.getenv("SMTP_HOST"):
                    tasks.add_task(
                        deliver,
                        u.email,
                        "Account locked",
                        "Repeated sign-in failures. Login locked for 15 minutes.",
                    )
        return JSONResponse(
            {
                "detail": "Check your organization ID, verified email, password and authentication code. Repeated failures lock sign-in for 15 minutes."
            },
            401,
        )
    u.failures = 0
    return enter(s, u, request, response)


@router.get("/me")
def me(c: Ctx):
    return info(c)


@router.post("/auth/logout")
def logout(c: Ctx, response: Response):
    c.log("signed out", c.u.id)
    c.s.delete(c.login)
    response.delete_cookie(COOKIE, path="/", secure=PROD)
    return {}


@router.get("/sessions")
def devices(c: Ctx):
    return [
        {"current": x.id == c.login.id, **pick(x, "created device expires")}
        for x in c.s.rows(Login, Login.user == c.u.id, Login.expires > now())
    ]


@router.post("/sessions/revoke")
def revoke(c: Ctx):
    c.s.execute(delete(Login).where(Login.user == c.u.id, Login.id != c.login.id))
    c.log("revoked other sessions", c.u.id)
    return {}


class Factor(Body):
    password: str
    secret: str = ""
    code: str = ""


@router.post("/auth/factor")
def factor(b: Factor, c: Ctx):
    require(check(c.u.password, b.password), "Incorrect password")
    if not b.code and not c.u.otp:
        return {"secret": pyotp.random_base32()}
    secret = cipher.decrypt(c.u.otp.encode()).decode() if c.u.otp else b.secret
    require(
        re.fullmatch("[A-Z2-7]{32}", secret)
        and re.fullmatch("[0-9]{6}", b.code)
        and pyotp.TOTP(secret).verify(b.code),
        "Incorrect code",
        422,
    )
    c.u.otp = "" if c.u.otp else cipher.encrypt(secret.encode()).decode()
    c.u.last_otp = 0
    revoke(c)
    c.log("two-factor changed", c.u.id)
    return info(c)


@router.get("/members")
def members(c: Ctx):
    c.allow("admin", "examiner")
    return [
        pick(u, "id name department role email enabled verified")
        for u in c.s.rows(Member)
        if c.u.role == "admin" or u.role in ("candidate", "proctor")
    ]


@router.post("/invitations")
def invite(b: Invite, c: Ctx, tasks: BackgroundTasks):
    c.allow("admin")
    u = c.s.find(Member, Member.email == b.email.lower())
    require(
        not u or (not u.verified and u.role == b.role), "Member already exists", 409
    )
    if not u:
        if c.o.plan == "trial" and b.role == "candidate":
            require(
                len(c.s.rows(Member, Member.role == "candidate")) < 25,
                "Trial candidate limit reached",
                409,
            )
        u = c.s.put(Member, **(b.model_dump() | {"email": b.email.lower()}))
    c.log("issued invitation", u.id)
    return issue(c.s, u, "invite", tasks)


@router.post("/members/{id}/toggle")
def toggle(id: str, c: Ctx):
    c.allow("admin")
    u = get(c.s, Member, id)
    require(u.id != c.u.id and u.role != "platform")
    u.enabled = not u.enabled
    c.s.execute(delete(Login).where(Login.user == id))
    c.log("enabled" if u.enabled else "disabled", id)
    return {}


@router.post("/settings")
def settings(b: Settings, c: Ctx):
    c.allow("admin")
    for k, v in b.model_dump().items():
        setattr(c.o, k, v)
    c.log("updated organization", c.o.id)
    return info(c)


@router.get("/platform")
def platform(c: Ctx):
    c.allow("platform")
    return {
        "organizations": [
            pick(o, "id name slug created enabled plan") for o in c.s.rows(Org)
        ],
        "requests": [
            pick(o, "id name email purpose message closed created")
            for o in c.s.rows(Lead)
        ],
    }


@router.post("/platform/{kind}/{id}")
def manage(kind: Literal["organizations", "requests"], id: str, c: Ctx):
    c.allow("platform")
    if kind == "organizations":
        require(id != c.o.id)
        row = get(c.s, Org, id)
        row.enabled = not row.enabled
        c.s.execute(delete(Login).where(Login.org == id))
    else:
        row = get(c.s, Lead, id)
        row.closed = not row.closed
    c.log("toggled " + kind, id)
    return {}
