from conftest import Client
from test_workflow import save, setup


def test_metrics(admin, candidate):
    path, q = setup(admin, candidate)
    candidate.api(path + "/events", dict(kind="offline"))
    candidate.api(path + "/answers", save(q))
    candidate.api(path + "/submit", {})
    candidate.api("analytics", status=403)
    metrics = admin.api("analytics")
    assert metrics["completion"] == 100
    assert metrics["technical"] == 100
    assert metrics["confirmed"] == 0
    assert metrics["questions"][0]["mean"] == 100
    assert metrics["questions"][0]["discrimination"] is None
    assert not admin.api("analytics?department=other")["attempts"]
    other = Client().register("foreign")
    assert not other.api("analytics")["attempts"]
