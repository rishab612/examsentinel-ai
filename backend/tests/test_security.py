import base64
import io
import secrets

import pyotp
import pytest
from conftest import Client
from openpyxl import load_workbook
from test_workflow import item, save, setup

from backend.db import Audit, Media, Org, cipher, now, session, sign
from backend.exams import score
from backend.main import sweep


def test_certificate_release(admin, candidate):
    path, q = setup(admin, candidate)
    candidate.api(path + "/answers", save(q))
    candidate.api(path + "/submit", {})
    route = path.replace("attempts", "results") + "/certificate"
    candidate.api(route, status=403)
    admin.api(path + "/release", {})
    code = candidate.api(route)["link"].split("/")[-1]
    assert Client().api("certificates/" + code)["candidate"] == "candidate"
    Client().api("certificates/" + code + "x", status=404)


def test_excel_roundtrip(admin, candidate):
    admin.api("questions", item)
    raw = admin.get("/api/v1/reports/questions.xlsx").content
    other = Client().register("new-org")
    imported = other.api("questions/xlsx", {"content": base64.b64encode(raw).decode()})
    assert len(imported["ids"]) == 1
    assert other.api("questions")[0]["options"] == item["options"]
    candidate.api("reports/questions.xlsx", status=403)
    admin.api("questions/xlsx", {"content": "bad"}, 422)
    admin.api("questions", dict(item, prompt="=SUM(1,2)"))
    file = load_workbook(
        io.BytesIO(admin.get("/api/v1/reports/questions.xlsx").content)
    )
    assert file.active["B2"].data_type == "s"
    assert candidate.get("/api/v1/reports/results.xlsx").status_code == 200


def test_mfa_and_reset(admin):
    secret = admin.api("auth/factor", {"password": admin.password})["secret"]
    auth = pyotp.TOTP(secret)
    admin.api(
        "auth/factor", dict(password=admin.password, secret=secret, code=auth.now())
    )
    admin.api("auth/logout", {})
    form = dict(email="admin@example.org", slug="north")
    admin.api("auth/login", dict(**form, password=admin.password), 401)
    admin.api("auth/login", dict(**form, password=admin.password, otp=auth.now()))
    link = admin.api("auth/forgot", form)["local_link"]
    verify = dict(token=link.split("/")[-1], password=secrets.token_urlsafe(20))
    assert admin.api("auth/verify", verify)["login"]
    admin.api("auth/verify", verify, 409)
    admin.api("me", status=401)


def test_invite_replay_and_disabled(admin):
    link = admin.api(
        "invitations", dict(email="user@example.org", name="Name", role="auditor")
    )["local_link"]
    auditor = Client().accept(link)
    auditor.api("auth/verify", {"token": link.split("/")[-1]}, 409)
    auditor.api("questions", item, 403)
    auditor.api("audit")
    admin.api("members/" + auditor.user["id"] + "/toggle", {})
    auditor.api("me", status=401)


def test_cross_origin(admin):
    r = admin.post(
        "/api/v1/auth/logout", json={}, headers={"Origin": "https://elsewhere.invalid"}
    )
    assert r.status_code == 403
    assert (
        "frame-ancestors 'none'"
        in admin.get("/api/v1/me").headers["Content-Security-Policy"]
    )


def test_audit_chain(admin, candidate):
    with session(False) as s:
        org = s.find(Org)
        s.bind_org(org.id, False)
        prev = ""
        for a in reversed(s.rows(Audit)):
            assert a.previous == prev
            prev = sign(org.id, prev, a.created, a.actor, a.action, a.target)
            assert a.signature == prev
        assert prev == org.chain


def test_version_frozen(admin, candidate):
    path, q = setup(admin, candidate)
    e = admin.api("exams")[0]
    admin.api(
        "exams/" + e["id"] + "/edit",
        dict(title="Revision", minutes=30, passing=99, questions=[q]),
    )
    admin.api("exams/" + e["id"] + "/publish", {})
    assert len(admin.api("exams/" + e["id"] + "/versions")) == 2
    assert candidate.api(path)["exam"]["minutes"] == 5


def test_technical_event_not_violation(admin, candidate):
    path, q = setup(admin, candidate)
    e = candidate.api(path + "/events", {"kind": "offline"})["id"]
    assert admin.api("monitor")["items"][0]["priority"] == "None"
    admin.api(
        "events/" + e + "/review",
        {"status": "Confirmed violation", "comment": "Test"},
        422,
    )


def test_media_expiry(admin, candidate):
    path, q = setup(admin, candidate, level="Advanced")
    raw = b"\x1aE\xdf\xa3webm" + secrets.token_bytes(130)
    resp = candidate.post(
        "/api/v1/" + path + "/media/camera?offset=3",
        content=raw,
        headers={"content-type": "video/webm"},
    )
    assert resp.status_code == 200
    url = "/api/v1/media/" + resp.json()["id"]
    assert candidate.get(url).status_code == 403
    assert admin.get(url).content == raw
    with session() as s:
        s.bind_org(s.find(Org).id)
        media = s.find(Media)
        assert media.payload != raw and cipher.decrypt(media.payload) == raw
        media.expires = now() - 10
    sweep()
    assert admin.get(url).status_code == 404


@pytest.mark.parametrize(
    "kind,value,key,expected",
    [
        ("Numeric", "1.02", ["1"], 4),
        ("Numeric", "1.0201", ["1"], -1),
        ("Numeric", "NaN", ["1"], -1),
        ("Fill blank", " YES ", ["yes"], 4),
        ("Multiple choice", '["a"]', ["a", "b"], 2),
        ("Multiple choice", '["a","c"]', ["a", "b"], -1),
        ("Essay", "answer", [], None),
        ("Essay", "", [], 0),
    ],
)
def test_marking(kind, value, key, expected):
    assert (
        score(
            dict(kind=kind, correct=key, tolerance=0.02, points=4),
            value,
            dict(penalty=1, partial=True),
        )
        == expected
    )
