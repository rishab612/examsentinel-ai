"""One-shot migration command. Never give the API the owner secret."""

import os

from psycopg import connect, sql

# Cloud release commands can use an owner URL for migrations while the running
# API receives a separate restricted URL through DATABASE_URL.
owner_url = os.environ.get("MIGRATION_DATABASE_URL") or os.environ.get("DB_OWNER_URL")
if owner_url:
    os.environ["DATABASE_URL"] = owner_url

from backend.db import migrate


migrate()


def grant_runtime_role(db, role, password):
    if not db.execute("SELECT 1 FROM pg_roles WHERE rolname=%s", (role,)).fetchone():
        db.execute(
            sql.SQL("CREATE ROLE {} LOGIN NOSUPERUSER NOBYPASSRLS").format(
                sql.Identifier(role)
            )
        )
    db.execute(
        sql.SQL("ALTER ROLE {} PASSWORD {}").format(
            sql.Identifier(role), sql.Literal(password)
        )
    )
    db.execute(
        sql.SQL("GRANT CONNECT ON DATABASE {} TO {}").format(
            sql.Identifier(db.info.dbname), sql.Identifier(role)
        )
    )
    db.execute(sql.SQL("GRANT USAGE ON SCHEMA public TO {}").format(sql.Identifier(role)))
    db.execute(
        sql.SQL("GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO {}")
        .format(sql.Identifier(role))
    )
    db.execute(
        sql.SQL("REVOKE UPDATE,DELETE ON audit,version,revision FROM {}").format(
            sql.Identifier(role)
        )
    )
    db.execute(
        sql.SQL("REVOKE INSERT,UPDATE,DELETE ON schema_revision FROM {}").format(
            sql.Identifier(role)
        )
    )


if owner_url:
    with connect(owner_url) as db:
        grant_runtime_role(
            db,
            os.getenv("DB_APP_USER", "sentinel_app"),
            os.environ["DB_APP_PASSWORD"],
        )
else:
    # Existing Docker Compose path.
    with connect(
        host="db",
        dbname="sentinel",
        user="sentinel_owner",
        password=os.environ["DB_OWNER_PASSWORD"],
    ) as db:
        grant_runtime_role(db, "sentinel_app", os.environ["DB_APP_PASSWORD"])
