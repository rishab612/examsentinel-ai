import secrets
import sqlite3

from conftest import Client
from test_workflow import item, save, setup

from backend.admin import backup, bootstrap, verify
from backend.db import Attempt, Member, Org, now, session
from backend.monitor import sweep


def test_operator_and_support(admin, candidate, monkeypatch):
    password = secrets.token_urlsafe(24)
    monkeypatch.setattr("getpass.getpass", lambda _: password)
    bootstrap("operator@example.org", "Platform operator")
    admin.api("platform", status=403)
    operator = Client()
    operator.api(
        "auth/login",
        dict(password=password, email="operator@example.org", slug="platform-ops"),
    )
    Client().api(
        "contact",
        dict(
            name="Prospect",
            email="sales@example.org",
            message="Next week",
            purpose="Demo",
        ),
    )
    leads = operator.api("platform")["requests"]
    assert len(leads) == 1
    operator.api("platform/requests/" + leads[0]["id"], {})
    assert operator.api("platform")["requests"][0]["closed"]
    id = candidate.api("tickets", dict(kind="Accommodation", message="Need time"))["id"]
    assert admin.api("tickets")[0]["id"] == id
    admin.api("tickets/" + id, dict(message="Approved"))
    assert candidate.api("tickets")[0]["reply"] == "Approved"
    candidate.api("notifications/read", {})
    assert candidate.api("notifications")[0]["seen"]


def test_backup_and_audit_restore(tmp_path, admin, candidate):
    path, q = setup(admin, candidate)
    candidate.api(path + "/answers", save(q))
    verify()
    target = tmp_path / "copy.sqlite"
    backup(target)
    restored = sqlite3.connect(":memory:")
    source = sqlite3.connect(target)
    try:
        source.backup(restored)
        assert restored.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        assert restored.execute("SELECT value FROM revision").fetchone()[0] == "4"
        assert not restored.execute("PRAGMA foreign_key_check").fetchall()
    finally:
        source.close()
        restored.close()


def test_assignment_guards(admin, candidate):
    q = admin.api("questions", item)["id"]
    exam = admin.api(
        "exams", dict(title="Maths", minutes=10, questions=[q], passing=50)
    )["id"]
    path = "exams/" + exam
    admin.api(path + "/publish", {}, 409)
    admin.api("questions/" + q + "/approve", {})
    admin.api(path + "/publish", {})
    assignment = admin.api(
        path + "/assign", dict(candidate=candidate.user["id"], extra=20)
    )["id"]
    ready = dict(ready=True, consent=True, level="Basic", retention=30)
    start = "assignments/" + assignment + "/start"
    candidate.api(start, dict(ready, consent=False), 409)
    candidate.api(start, dict(ready, retention=1), 409)
    launched = candidate.api(start, ready)
    assert launched == candidate.api(start, ready)
    t = candidate.api("attempts/" + launched["id"])
    assert t["deadline"] - t["created"] == 1800
    candidate.api("attempts/" + launched["id"] + "/submit", {})
    candidate.api(start, ready, 409)


def test_assignment_specific_proctor(admin, candidate):
    first = admin.invite("proctor")
    second = admin.invite("proctor", "second@example.org")
    path, q = setup(admin, candidate, proctor=first)
    assert second.api("monitor")["items"] == []
    second.api(path + "/timeline", status=404)
    first.api(path + "/messages", dict(message="Hello"))
    assert len(candidate.api(path + "/messages", dict(message="Hi"))) == 2
    first.api(path + "/action", dict(action="terminate", reason="Requested"))
    assert candidate.api(path)["reason"] == "terminated"
    candidate.api(path + "/answers", save(q), 409)


def test_lockout_and_rate(admin):
    user = Client()
    args = dict(email="admin@example.org", slug="north")
    for i in range(6):
        user.api("auth/login", dict(args, password="wrong"), 401)
    user.api("auth/login", dict(args, password=admin.password), 401)
    with session() as s:
        s.bind_org(s.find(Org).id)
        assert s.find(Member).locked > now()
    for i in range(25):
        r = user.post(
            "/api/v1/auth/forgot", json=dict(slug="missing", email="a@example.org")
        )
    assert r.status_code == 429


def test_missing_heartbeat(admin, candidate):
    path, _ = setup(admin, candidate)
    with session() as s:
        s.bind_org(s.find(Org).id)
        s.find(Attempt).heartbeat = now() - 40
    sweep()
    sweep()
    assert admin.api("monitor")["items"][0]["technical"] == 1
    assert candidate.api(path)["state"] == "running"
