"""Local-only concurrent save smoke. No existing databases, external URLs or media."""

import asyncio
import json
import os
import secrets
import statistics
import sys
import tempfile
import time
from pathlib import Path

import httpx

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))


async def run():
    from backend.db import (
        Assignment,
        Attempt,
        Exam,
        Login,
        Member,
        Org,
        Version,
        digest,
        engine,
        migrate,
        now,
        session,
    )
    from backend.exams import Item, Paper
    from backend.main import app

    migrate()
    data = []
    with session() as s:
        org = s.put(Org, name="QA", slug="bench")
        s.bind_org(org.id)
        q = Item(kind="Essay", points=5, prompt="Test").model_dump() | {
            "id": "question"
        }
        p = Paper(
            title="Test", passing=50, minutes=30, questions=["question"]
        ).model_dump()
        exam = s.put(Exam, data=p, status="published")
        v = s.put(Version, data=p | {"questions": [q]}, exam=exam.id, number=1)
        for i in range(12):
            u = s.put(
                Member,
                name="QA",
                role="candidate",
                email=f"test{i}@example.org",
                verified=True,
            )
            a = s.put(Assignment, candidate=u.id, version=v.id, extra=0)
            t = s.put(
                Attempt,
                assignment=a.id,
                number=1,
                deadline=now() + 600,
                consent={},
                order=["question"],
            )
            raw = secrets.token_urlsafe()
            s.put(
                Login,
                id=digest(raw),
                user=u.id,
                org=org.id,
                expires=now() + 600,
                device="synthetic",
            )
            data.append((t.id, raw))
    samples = []

    async def client(id, key):
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://localhost",
            cookies={"sentinel": key},
            headers={"X-CSRF": digest("csrf/" + key)},
        ) as api:
            path = f"/api/v1/attempts/{id}"
            for i in range(8):
                before = time.monotonic()
                r = await api.post(
                    path + "/answers",
                    json=dict(
                        q="question",
                        value=str(i),
                        version=i,
                        request_id=secrets.token_hex(16),
                    ),
                )
                samples.append(1000 * (time.monotonic() - before))
                r.raise_for_status()
                assert r.json()["version"] == i + 1
            saved = (await api.get(path)).json()["answers"]["question"]
            assert saved["value"] == "7" and saved["version"] == 8

    before = time.monotonic()
    await asyncio.gather(*(client(*b) for b in data))
    print(
        json.dumps(
            dict(
                profile="Windows / SQLite / in-process ASGI / no media",
                clients=len(data),
                writes=len(samples),
                seconds=round(time.monotonic() - before, 2),
                p50_ms=round(statistics.median(samples), 1),
                p95_ms=round(statistics.quantiles(samples, n=20)[-1], 1),
                verified_final_revisions=len(data),
            ),
            indent=2,
        )
    )
    engine.dispose()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        os.environ.update(APP_ENV="test", DATA_DIR=tmp, DATABASE_URL="", SMTP_HOST="")
        asyncio.run(run())
