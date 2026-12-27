import secrets

from test_workflow import save, setup

from backend import runner


def test_execution_policy(admin, candidate, monkeypatch):
    q = dict(
        kind="Code",
        language="Python",
        prompt="Output the input",
        points=10,
        tests=[
            dict(input="hidden", expected="hidden"),
            dict(input="other", expected="other"),
        ],
    )
    path, qid = setup(admin, candidate, [q])
    assert "hidden" not in str(candidate.api(path))
    route = path + "/code/" + qid
    monkeypatch.delenv("RUNNER_URL", raising=False)
    candidate.api(route, dict(source="example"), 409)
    monkeypatch.setenv("RUNNER_URL", "https://runner.invalid")
    monkeypatch.setenv("RUNNER_TOKEN", secrets.token_urlsafe())
    monkeypatch.setenv("RUNNER_ISOLATION_VERIFIED", "yes")
    monkeypatch.setenv("RUNNER_LANGUAGES", '{"Python":71}')

    class Result:
        def raise_for_status(self):
            pass

        def json(self):
            return dict(
                token="submission-1",
                status=dict(id=3, description="Accepted"),
                stdout=runner.encode("hidden"),
            )

    def post(url, **opts):
        policy = opts["json"]
        assert policy["enable_network"] is False
        assert policy["cpu_time_limit"] == 2 and policy["max_file_size"] == 128
        return Result()

    monkeypatch.setattr(runner.requests, "post", post)
    monkeypatch.setattr(runner.requests, "get", lambda *a, **kw: Result())
    assert candidate.api(route, dict(source="example"))["ok"]
    candidate.api(path + "/answers", save(qid, "example"))
    candidate.api(path + "/submit", {})
    candidate.api(route, dict(source="example"), 409)
    assert admin.api(route, {})["suggested"] == 5
    assert admin.api("results")[0]["score"] is None
