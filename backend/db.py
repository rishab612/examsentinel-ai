import hashlib
import hmac
import json
import os
import secrets
import time
from contextlib import contextmanager
from pathlib import Path

from cryptography.fernet import Fernet
from dotenv import load_dotenv
from sqlalchemy import (
    JSON,
    ForeignKey,
    UniqueConstraint,
    create_engine,
    event,
    select,
    text,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, with_loader_criteria
from sqlalchemy.orm import mapped_column as col
from sqlalchemy.pool import NullPool

if os.getenv("APP_ENV") != "test":
    load_dotenv()
PROD = os.getenv("APP_ENV") == "production"
DESKTOP_REQUIRED = PROD and os.getenv("DESKTOP_REQUIRED", "0").lower() not in {
    "0",
    "false",
    "no",
}
# Serverless runtimes have a read-only home directory. Their temporary folder
# is suitable only for a development fallback; production must use Postgres.
default_home = "/tmp/examsentinel" if os.getenv("VERCEL") else Path.home() / ".examsentinel"
HOME = Path(os.getenv("DATA_DIR", default_home))
HOME.mkdir(parents=True, exist_ok=True)
URL = os.getenv("DATABASE_URL") or f"sqlite:///{(HOME / 'sentinel.db').as_posix()}"
# Most managed Postgres providers expose a plain postgresql:// URL. This
# project uses psycopg 3 explicitly, so normalize it before SQLAlchemy creates
# the engine.
if URL.startswith("postgres://"):
    URL = "postgresql+psycopg://" + URL.removeprefix("postgres://")
elif URL.startswith("postgresql://"):
    URL = "postgresql+psycopg://" + URL.removeprefix("postgresql://")
ORIGIN = os.getenv("PUBLIC_ORIGIN", "http://localhost:8000").rstrip("/")
key = os.getenv("EVIDENCE_KEY")
if PROD and (
    not URL.startswith("postgresql")
    or not key
    or not ORIGIN.startswith("https://")
    or not os.getenv("SMTP_HOST")
):
    missing = []
    if not URL.startswith("postgresql"):
        missing.append("DATABASE_URL")
    if not key:
        missing.append("EVIDENCE_KEY")
    if not ORIGIN.startswith("https://"):
        missing.append("PUBLIC_ORIGIN")
    if not os.getenv("SMTP_HOST"):
        missing.append("SMTP_HOST")
    raise RuntimeError(
        "Missing or invalid production environment variables: " + ", ".join(missing)
    )
if PROD and not os.getenv("MAIL_FROM"):
    raise RuntimeError("Set a sender address")
if not key:
    path = HOME / "dev.key"
    if not path.exists():
        with path.open("xb") as out:
            out.write(Fernet.generate_key())
    key = path.read_text()
cipher = Fernet(key)


def now():
    return time.time()


def uid():
    return secrets.token_hex(16)


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


class Base(DeclarativeBase):
    pass


class Row:
    id: Mapped[str] = col(primary_key=True, default=uid)
    created: Mapped[float] = col(default=now, index=True)


class Scoped(Row):
    org: Mapped[str] = col(ForeignKey("org.id"), index=True)


class Org(Row, Base):
    __tablename__ = "org"
    slug: Mapped[str] = col(unique=True)
    name: Mapped[str]
    color: Mapped[str] = col(default="#2359e9")
    retention: Mapped[int] = col(default=30)
    plan: Mapped[str] = col(default="trial")
    enabled: Mapped[bool] = col(default=True)
    chain: Mapped[str] = col(default="")
    customer: Mapped[str] = col(default="")


class Member(Scoped, Base):
    __tablename__ = "member"
    __table_args__ = (UniqueConstraint("org", "email"),)
    name: Mapped[str]
    email: Mapped[str]
    role: Mapped[str]
    department: Mapped[str] = col(default="")
    password: Mapped[str] = col(default="")
    verified: Mapped[bool] = col(default=False)
    enabled: Mapped[bool] = col(default=True)
    failures: Mapped[int] = col(default=0)
    locked: Mapped[float] = col(default=0)
    otp: Mapped[str] = col(default="")
    last_otp: Mapped[int] = col(default=0)


class Login(Row, Base):
    __tablename__ = "login"
    org: Mapped[str] = col(ForeignKey("org.id"))
    user: Mapped[str] = col(ForeignKey("member.id"), index=True)
    device: Mapped[str]
    expires: Mapped[float]


class Challenge(Row, Base):
    __tablename__ = "challenge"
    org: Mapped[str] = col(ForeignKey("org.id"))
    user: Mapped[str] = col(ForeignKey("member.id"), index=True)
    purpose: Mapped[str]
    expires: Mapped[float]


class Lead(Row, Base):
    __tablename__ = "lead"
    name: Mapped[str]
    email: Mapped[str]
    purpose: Mapped[str]
    message: Mapped[str]
    closed: Mapped[bool] = col(default=False)


class Audit(Scoped, Base):
    __tablename__ = "audit"
    actor: Mapped[str]
    action: Mapped[str]
    target: Mapped[str]
    previous: Mapped[str]
    signature: Mapped[str]


class Question(Scoped, Base):
    __tablename__ = "question"
    data: Mapped[dict] = col(JSON)
    version: Mapped[int] = col(default=1)
    family: Mapped[str] = col(index=True)
    approved: Mapped[bool] = col(default=False)
    author: Mapped[str]


class Exam(Scoped, Base):
    __tablename__ = "exam"
    data: Mapped[dict] = col(JSON)
    status: Mapped[str] = col(default="draft")
    number: Mapped[int] = col(default=0)


class Version(Scoped, Base):
    __tablename__ = "version"
    __table_args__ = (UniqueConstraint("exam", "number"),)
    exam: Mapped[str] = col(ForeignKey("exam.id"), index=True)
    number: Mapped[int]
    data: Mapped[dict] = col(JSON)


class Assignment(Scoped, Base):
    __tablename__ = "assignment"
    __table_args__ = (UniqueConstraint("version", "candidate"),)
    version: Mapped[str] = col(ForeignKey("version.id"), index=True)
    candidate: Mapped[str] = col(ForeignKey("member.id"), index=True)
    proctor: Mapped[str | None] = col(ForeignKey("member.id"), index=True)
    extra: Mapped[int]
    identity: Mapped[str] = col(default="pending")


class Attempt(Scoped, Base):
    __tablename__ = "attempt"
    __table_args__ = (UniqueConstraint("assignment", "number"),)
    assignment: Mapped[str] = col(ForeignKey("assignment.id"), index=True)
    number: Mapped[int]
    state: Mapped[str] = col(default="running", index=True)
    consent: Mapped[dict] = col(JSON)
    order: Mapped[list] = col(JSON)
    deadline: Mapped[float] = col(index=True)
    paused: Mapped[float] = col(default=0)
    ended: Mapped[float] = col(default=0)
    reason: Mapped[str] = col(default="")
    heartbeat: Mapped[float] = col(default=now)
    devices: Mapped[dict] = col(JSON, default=dict)
    marks: Mapped[dict] = col(JSON, default=dict)
    feedback: Mapped[str] = col(default="")
    signed_off: Mapped[bool] = col(default=False)
    released: Mapped[bool] = col(default=False)


class Revision(Scoped, Base):
    __tablename__ = "revision"
    __table_args__ = (
        UniqueConstraint("attempt", "q", "version"),
        UniqueConstraint("attempt", "request_id"),
    )
    attempt: Mapped[str] = col(ForeignKey("attempt.id"), index=True)
    q: Mapped[str]
    version: Mapped[int]
    value: Mapped[str]
    flagged: Mapped[bool]
    request_id: Mapped[str]


class Event(Scoped, Base):
    __tablename__ = "event"
    attempt: Mapped[str] = col(ForeignKey("attempt.id"), index=True)
    kind: Mapped[str]
    category: Mapped[str]
    duration: Mapped[float] = col(default=0)
    confidence: Mapped[float | None]
    model: Mapped[str] = col(default="")
    author: Mapped[str]
    message: Mapped[str] = col(default="")
    reviews: Mapped[list] = col(JSON, default=list)


class Media(Scoped, Base):
    __tablename__ = "media"
    attempt: Mapped[str] = col(ForeignKey("attempt.id"), index=True)
    track: Mapped[str]
    offset: Mapped[float]
    size: Mapped[int]
    expires: Mapped[float] = col(index=True)
    payload: Mapped[bytes] = col(deferred=True)


class Ticket(Scoped, Base):
    __tablename__ = "ticket"
    owner: Mapped[str] = col(ForeignKey("member.id"), index=True)
    kind: Mapped[str]
    message: Mapped[str]
    reply: Mapped[str] = col(default="")


class Notice(Scoped, Base):
    __tablename__ = "notice"
    owner: Mapped[str] = col(ForeignKey("member.id"), index=True)
    message: Mapped[str]
    seen: Mapped[bool] = col(default=False)


class Passkey(Scoped, Base):
    __tablename__ = "passkey"
    user: Mapped[str] = col(ForeignKey("member.id"), index=True)
    public_key: Mapped[bytes]
    counter: Mapped[int]


class Subscription(Scoped, Base):
    __tablename__ = "subscription"
    provider: Mapped[str]
    plan: Mapped[str]
    price: Mapped[str]
    reference: Mapped[str] = col(default="")
    checkout: Mapped[str] = col(default="")
    link: Mapped[str] = col(default="")
    state: Mapped[str] = col(default="pending")
    updated: Mapped[float] = col(default=0)


class Delivery(Scoped, Base):
    __tablename__ = "delivery"
    provider: Mapped[str]
    event: Mapped[str]
    reference: Mapped[str]
    amount: Mapped[int | None]
    currency: Mapped[str] = col(default="")

sqlite_url = URL.startswith("sqlite:")
engine_options = {"pool_pre_ping": True}
if not sqlite_url:
    # Vercel may keep several warm function instances alive. The maintenance
    # worker is disabled there, so reuse one warm connection for fast API calls
    # and allow one temporary overflow slot for concurrent media uploads.
    if os.getenv("VERCEL"):
        engine_options.update(
            pool_size=1,
            max_overflow=1,
            pool_timeout=10,
            pool_recycle=300,
            pool_use_lifo=True,
        )
    else:
        engine_options["poolclass"] = NullPool
    # Supabase's transaction pooler (port 6543) does not support psycopg's
    # automatic prepared-statement cache across pooled connections.
    if ":6543/" in URL:
        engine_options["connect_args"] = {"prepare_threshold": None}

engine = create_engine(URL, **engine_options)
sqlite = engine.dialect.name == "sqlite"
if sqlite:

    @event.listens_for(engine, "connect")
    def pragmas(c, _):
        c.execute("PRAGMA foreign_keys=ON")
        c.execute("PRAGMA busy_timeout=15000")
        c.execute("PRAGMA journal_mode=WAL")


def migrate():
    with engine.begin() as c:
        c.execute(
            text(
                "CREATE TABLE IF NOT EXISTS schema_revision (version integer primary key)"
            )
        )
        revision = c.scalar(text("SELECT max(version) FROM schema_revision")) or 0
        if revision >= 3:
            return
        Base.metadata.create_all(c)
        if not sqlite:
            for model in Base.__subclasses__():
                if (
                    not issubclass(model, Scoped)
                    or (
                        revision == 1 and model not in (Subscription, Delivery, Passkey)
                    )
                    or (revision == 2 and model is not Passkey)
                ):
                    continue
                name = '"' + model.__tablename__ + '"'
                c.execute(text(f"ALTER TABLE {name} ENABLE ROW LEVEL SECURITY"))
                c.execute(text(f"ALTER TABLE {name} FORCE ROW LEVEL SECURITY"))
                check = "org = current_setting('app.org',true)"
                c.execute(
                    text(
                        f"CREATE POLICY tenant ON {name} USING ({check}) WITH CHECK ({check})"
                    )
                )
        c.execute(text("INSERT INTO schema_revision VALUES (3)"))


class TenantSession(Session):
    def bind_org(self, oid, write=True):
        if self.info.get("org", oid) != oid:
            raise RuntimeError("Mixed tenant context")
        self.info["org"] = oid
        if not sqlite:
            self.execute(text("SELECT set_config('app.org',:v,true)"), {"v": oid})
            if write:
                self.execute(
                    select(Org).where(Org.id == oid).with_for_update()
                ).scalar_one()

    def put(self, model, /, **fields):
        if issubclass(model, Scoped):
            fields["org"] = self.info["org"]
        obj = model(**fields)
        self.add(obj)
        self.flush()
        return obj

    def rows(self, model, *where, limit=500):
        return self.scalars(
            select(model).where(*where).order_by(model.created.desc()).limit(limit)
        ).all()

    def find(self, model, *where):
        return self.scalar(select(model).where(*where).limit(1))

    def audit(self, actor, action, target):
        org = self.get(Org, self.info["org"])
        if not sqlite:
            self.flush()
            self.refresh(org, with_for_update=True)
        prior = self.scalar(
            select(Audit.created).order_by(Audit.created.desc()).limit(1)
        )
        stamp = max(now(), (prior or 0) + 0.000001)
        signature = sign(org.id, org.chain, stamp, actor, action, target)
        self.put(
            Audit,
            actor=actor,
            action=action,
            target=target,
            previous=org.chain,
            signature=signature,
            created=stamp,
        )
        org.chain = signature
        self.flush()


def sign(*args):
    return hmac.new(key.encode(), json.dumps(args).encode(), "sha256").hexdigest()


@event.listens_for(TenantSession, "do_orm_execute")
def restrict(ctx):
    if ctx.is_select or ctx.is_update or ctx.is_delete:
        org = ctx.session.info.get("org", "")
        ctx.statement = ctx.statement.options(
            with_loader_criteria(
                Scoped, lambda cls: cls.org == org, include_aliases=True
            )
        )


@event.listens_for(TenantSession, "before_flush")
def enforce(s, *_):
    for obj in s.new | s.dirty | s.deleted:
        if isinstance(obj, Scoped) and obj.org != s.info.get("org"):
            raise ValueError("Tenant mismatch")
        if isinstance(obj, (Audit, Version, Revision)) and obj not in s.new:
            raise ValueError("Immutable row")


@contextmanager
def session(write=True):
    with TenantSession(engine, expire_on_commit=False) as s:
        with s.begin():
            if sqlite and write:
                s.connection().exec_driver_sql("BEGIN IMMEDIATE")
            yield s


if __name__ == "__main__":
    migrate()
