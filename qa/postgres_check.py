"""Spin up a disposable loopback cluster and verify RLS as a non-owner role."""

import os
import secrets
import socket
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
bin_path = Path(sys.argv[1]).resolve()


def main():
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        cluster = root / "db"
        password = secrets.token_hex(22)
        runtime = secrets.token_hex(22)
        pw = root / "pw"
        pw.write_text(password)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]

        def run(name, *args):
            subprocess.run(
                [
                    str(bin_path / (name + (".exe" if os.name == "nt" else ""))),
                    "-D",
                    str(cluster),
                    *args,
                ],
                check=True,
                timeout=45,
            )

        run(
            "initdb",
            "-U",
            "owner",
            "-A",
            "scram-sha-256",
            "--pwfile=" + str(pw),
            "-E",
            "UTF8",
            "--locale=C",
        )
        run(
            "pg_ctl",
            "-l",
            str(root / "server.log"),
            "-o",
            f"-p {port} -h 127.0.0.1",
            "-w",
            "start",
        )
        try:
            os.environ.update(
                APP_ENV="test",
                SMTP_HOST="",
                DATA_DIR=tmp,
                DATABASE_URL=f"postgresql+psycopg://worker:{runtime}@127.0.0.1:{port}/postgres",
            )
            from sqlalchemy import create_engine

            from backend import db

            owner = f"postgresql+psycopg://owner:{password}@127.0.0.1:{port}/postgres"
            restricted = db.engine
            db.engine = create_engine(owner)
            db.migrate()
            with db.engine.begin() as conn:
                conn.exec_driver_sql(
                    "CREATE ROLE worker LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '"
                    + runtime
                    + "'"
                )
                conn.exec_driver_sql("GRANT USAGE ON SCHEMA public TO worker")
                conn.exec_driver_sql(
                    "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO worker"
                )
            db.engine.dispose()
            db.engine = restricted
            from fastapi.testclient import TestClient

            from backend.main import app

            actors = []
            for slug in ("north", "south"):
                client = TestClient(app)
                info = client.post(
                    "/api/v1/auth/register",
                    json=dict(
                        organization=slug,
                        name="Owner",
                        email="owner@example.org",
                        password=secrets.token_urlsafe(),
                        slug=slug,
                    ),
                ).json()
                identity = client.post(
                    "/api/v1/auth/verify",
                    json={"token": info["local_link"].split("/")[-1]},
                ).json()
                client.headers["x-csrf"] = identity["csrf"]
                assert (
                    client.post(
                        "/api/v1/questions",
                        json={"kind": "Essay", "prompt": slug, "points": 5},
                    ).status_code
                    == 200
                )
                actors.append(client)
            assert [c.get("/api/v1/questions").json()[0]["prompt"] for c in actors] == [
                "north",
                "south",
            ]
            with restricted.begin() as conn:
                conn.execute(db.text("SELECT set_config('app.org','',true)"))
                assert (
                    conn.exec_driver_sql("SELECT count(*) FROM question").scalar() == 0
                )
                ids = conn.exec_driver_sql("SELECT id FROM org").scalars().all()
                conn.execute(
                    db.text("SELECT set_config('app.org',:id,true)"), {"id": ids[0]}
                )
                assert (
                    conn.exec_driver_sql("SELECT count(*) FROM question").scalar() == 1
                )
                assert (
                    conn.execute(
                        db.text("DELETE FROM question WHERE org=:id"), {"id": ids[1]}
                    ).rowcount
                    == 0
                )
            restricted.dispose()
            print(
                "PASS • PostgreSQL tenant read and delete isolation under runtime role"
            )
        finally:
            run("pg_ctl", "-m", "fast", "-w", "stop")


if __name__ == "__main__":
    main()
