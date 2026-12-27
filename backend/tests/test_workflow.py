from conftest import Client

from backend.db import Attempt, Org, now, session, uid
from backend.monitor import sweep

item = dict(
    kind="Single choice", prompt="2+2?", options=["3", "4"], correct=["4"], points=5
)


def setup(admin, candidate, questions=None, level="Basic", proctor=None):
    qs = []
    for q in questions or [item]:
        i = admin.api("questions", q)["id"]
        admin.api(f"questions/{i}/approve", {})
        qs.append(i)
    e = admin.api(
        "exams", dict(title="Test", minutes=5, passing=60, questions=qs, level=level)
    )["id"]
    admin.api(f"exams/{e}/publish", {})
    a = admin.api(
        f"exams/{e}/assign",
        dict(
            candidate=candidate.user["id"],
            proctor=proctor.user["id"] if proctor else None,
        ),
    )["id"]
    if level in ("Advanced", "Ultra"):
        admin.api(f"assignments/{a}/verify", dict(reason="In person"))
    t = candidate.api(
        f"assignments/{a}/start",
        dict(
            consent=True,
            ready=True,
            level=level,
            retention=30,
            camera=True,
            microphone=True,
            screen=True,
        ),
    )["id"]
    return "attempts/" + t, qs[0]


def save(q, value="4"):
    return dict(q=q, version=0, request_id=uid(), value=value)


def test_complete(admin, candidate):
    path, q = setup(admin, candidate)
    data = candidate.api(path)
    assert "correct" not in str(data)
    b = save(q)
    assert candidate.api(path + "/answers", b) == candidate.api(path + "/answers", b)
    candidate.api(path + "/answers", save(q), 409)
    assert candidate.api(path)["answers"][q]["value"] == "4"
    assert candidate.api(path + "/submit", {}) == candidate.api(path + "/submit", {})
    assert not candidate.api("results")
    assert admin.api("results")[0]["percent"] == 100
    admin.api(path + "/release", {})
    assert candidate.api("results")[0]["passed"]


def test_separation(admin, candidate):
    path, q = setup(admin, candidate)
    other = Client().register("south")
    assert other.api("questions") == []
    other.api("questions/" + q + "/approve", {}, 404)
    other.api(path + "/action", dict(action="pause", reason="Review"), 404)
    candidate.api("questions", status=403)
    admin.invite("candidate", "new@example.org").api(path, status=404)
    del admin.headers["x-csrf"]
    admin.api("auth/logout", {}, 403)


def test_pause_expire(admin, candidate):
    path, q = setup(admin, candidate)
    admin.api(path + "/action", dict(action="pause", reason="Check"))
    candidate.api(path + "/answers", save(q), 409)
    admin.api(path + "/action", dict(action="resume", reason="Fixed"))
    with session() as s:
        s.bind_org(s.find(Org).id)
        s.find(Attempt).deadline = now() - 1
    candidate.api(path + "/answers", save(q), 409)
    sweep()
    assert candidate.api(path)["reason"] == "expired"


def test_human_review(admin, candidate):
    p = admin.invite("proctor")
    path, q = setup(
        admin, candidate, [dict(kind="Essay", prompt="Explain", points=10)], "Ultra", p
    )
    candidate.api(path + "/answers", save(q, "A response"))
    event = candidate.api(path + "/events", dict(kind="tab hidden"))["id"]
    assert not candidate.api(path + "/events", dict(kind="tab hidden"))["id"]
    candidate.api(path + "/submit", {})
    admin.api(path + "/release", {}, 409)
    admin.api(path + "/grade", dict(marks={q: 7}))
    admin.api(path + "/release", {}, 409)
    p.api(path + "/action", dict(action="sign off", reason="ok"), 409)
    p.api(f"events/{event}/review", dict(status="False positive", comment="Approved"))
    p.api(path + "/action", dict(action="sign off", reason="Done"))
    admin.api(path + "/release", {})
    assert candidate.api("results")[0]["score"] == 7
