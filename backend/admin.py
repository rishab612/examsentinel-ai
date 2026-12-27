"""Local operator tools. Keep access restricted to trusted server operators."""

import argparse
import getpass
from pathlib import Path

from email_validator import validate_email
from sqlalchemy import select

from .auth import ph
from .db import Audit, Member, Org, engine, migrate, session, sign, sqlite


def bootstrap(email, name):
    email = validate_email(email, check_deliverability=False).normalized.lower()
    password = getpass.getpass("Platform administrator password (12+ characters) ")
    if len(password) < 12 or password != getpass.getpass("Confirm password "):
        raise SystemExit("Passwords differ or are too short")
    with session() as s:
        o = s.find(Org, Org.slug == "platform-ops")
        if not o:
            o = s.put(
                Org, name="Platform operations", slug="platform-ops", plan="internal"
            )
        s.bind_org(o.id)
        if s.find(Member, Member.email == email):
            raise SystemExit("Account already exists")
        user = s.put(
            Member,
            name=name,
            email=email,
            role="platform",
            password=ph.hash(password),
            verified=True,
        )
        s.audit(user.id, "platform administrator created", user.id)
    print("Created operator. Use organization ID platform-ops.")


def verify():
    with session(False) as s:
        ids = s.scalars(select(Org.id)).all()
    for id in ids:
        with session(False) as s:
            s.bind_org(id, False)
            previous = ""
            for event in s.scalars(select(Audit).order_by(Audit.created)):
                mac = sign(
                    event.org,
                    previous,
                    event.created,
                    event.actor,
                    event.action,
                    event.target,
                )
                if event.previous != previous or event.signature != mac:
                    raise SystemExit("Invalid chain at " + event.id)
                previous = mac
            if previous != s.get(Org, id).chain:
                raise SystemExit("Invalid head for " + id)
            print(id, previous)


def backup(destination):
    import sqlite3

    if not sqlite:
        raise SystemExit("Use pg_dump with a privileged backup account.")
    path = Path(destination)
    with path.open("xb"):
        pass
    with engine.connect() as conn:
        target = sqlite3.connect(path)
        try:
            conn.connection.driver_connection.backup(target)
        finally:
            target.close()
    print("Database snapshot written. Back up the evidence key separately.")


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    commands = cli.add_subparsers(dest="action", required=True)
    create = commands.add_parser("create-platform")
    create.add_argument("email")
    create.add_argument("--name", default="Platform operator")
    commands.add_parser("verify-audit")
    commands.add_parser("migrate")
    copy = commands.add_parser("backup-local")
    copy.add_argument("destination")
    args = cli.parse_args()
    if args.action == "migrate":
        migrate()
    elif args.action == "create-platform":
        bootstrap(args.email, args.name)
    elif args.action == "backup-local":
        backup(args.destination)
    else:
        verify()
