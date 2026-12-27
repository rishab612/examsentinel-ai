"""Self-contained staging smoke. Uses an existing examsentinel:local image and disposable resources."""

import datetime as dt
import os
import secrets
import socket
import subprocess
import tempfile
import time
from pathlib import Path

import requests
from cryptography import x509
from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec


def cert(folder):
    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, "localhost")])
    now = dt.datetime.now(dt.timezone.utc)
    value = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .serial_number(x509.random_serial_number())
        .public_key(key.public_key())
        .not_valid_before(now - dt.timedelta(hours=1))
        .not_valid_after(now + dt.timedelta(days=1))
        .add_extension(x509.SubjectAlternativeName([x509.DNSName("localhost")]), False)
        .sign(key, hashes.SHA256())
    )
    (folder / "fullchain.pem").write_bytes(
        value.public_bytes(serialization.Encoding.PEM)
    )
    (folder / "privkey.pem").write_bytes(
        key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
    )


def check(folder):
    root = Path(__file__).resolve().parents[1]
    project = "sentinel-smoke-" + secrets.token_hex(6)
    tls = folder / "tls"
    snapshots = folder / "backup"
    tls.mkdir()
    snapshots.mkdir()
    cert(tls)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    origin = f"https://localhost:{port}"
    env = os.environ.copy()
    env.update(
        DB_OWNER_PASSWORD=secrets.token_hex(24),
        DB_APP_PASSWORD=secrets.token_hex(24),
        EVIDENCE_KEY=Fernet.generate_key().decode(),
        TLS_DIR=tls.as_posix(),
        BACKUP_DIR=snapshots.as_posix(),
        PUBLIC_ORIGIN=origin,
        SMTP_HOST="127.0.0.1",
        MAIL_FROM="smoke@example.org",
    )
    for k in list(env):
        if k.startswith(("STRIPE_", "RAZORPAY_", "RUNNER_", "TURN_", "STUN_")):
            env[k] = ""
    override = folder / "compose.qa.yaml"
    override.write_text(f"""services:
  db:
    image: postgres:17-alpine
  backup:
    image: postgres:17-alpine
  app:
    image: examsentinel:local
  migrate:
    image: examsentinel:local
  edge:
    ports: !override
      - "127.0.0.1:{port}:443"
""")

    def compose(*args, **kwargs):
        return subprocess.run(
            [
                "docker",
                "compose",
                "--project-name",
                project,
                "-f",
                "compose.yaml",
                "-f",
                str(override),
                *args,
            ],
            cwd=root,
            env=env,
            check=True,
            timeout=240,
            **kwargs,
        )

    compose("config", "--quiet")
    try:
        compose("up", "-d", "--no-build")
        for _ in range(30):
            try:
                health = requests.get(
                    origin + "/api/v1/health",
                    verify=str(tls / "fullchain.pem"),
                    timeout=3,
                )
                if health.ok:
                    break
            except requests.ConnectionError:
                pass
            time.sleep(1)
        assert health.json()["database"] == "available" and not health.json()["local"]
        page = requests.get(origin, verify=str(tls / "fullchain.pem"), timeout=10)
        assert (
            "ExamSentinel" in page.text and "Strict-Transport-Security" in page.headers
        )
        compose(
            "exec",
            "-T",
            "app",
            "python",
            "-c",
            "from backend.db import session, Org; s=session(); db=s.__enter__(); o=db.put(Org,name='Smoke',slug='smoke'); db.bind_org(o.id); db.audit('system','test',o.id); s.__exit__(None,None,None)",
        )
        compose("exec", "-T", "app", "python", "-m", "backend.admin", "verify-audit")
        for _ in range(30):
            if list(snapshots.glob("*.dump")):
                break
            time.sleep(1)
        assert list(snapshots.glob("*.dump"))
        compose(
            "exec",
            "-T",
            "backup",
            "sh",
            "-ec",
            'createdb sentinel_restore && pg_restore --exit-on-error --no-owner --no-acl -d sentinel_restore /backups/*.dump && psql -d sentinel_restore -c "select max(version) from schema_revision"',
        )
        print(
            "PASS • Linux API, TLS, PostgreSQL, audit, daily backup and fresh-database restore"
        )
    except Exception:
        compose("logs", "--tail", "16", "app", "migrate", "backup", "edge")
        raise
    finally:
        # Project and volume names contain a unique random suffix generated for this test.
        compose("down", "--volumes")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="es-qa-") as directory:
        check(Path(directory))
