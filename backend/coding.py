from fastapi import APIRouter, Request
from pydantic import Field

from . import runner
from .auth import Body, current, require
from .db import session
from .exams import access, revisions, writable

router = APIRouter()


class Run(Body):
    source: str = Field(default="", max_length=30000)
    stdin: str = Field(default="", max_length=4000)


@router.get("/languages")
def languages():
    return list(runner.configured())


@router.post("/attempts/{id}/code/{qid}")
def run(id: str, qid: str, b: Run, request: Request):
    # Never keep exam writes blocked while the isolated service executes.
    with session() as s:
        c = current(request, s)
        c.allow("candidate", "examiner", "admin")
        t, a, p = access(c, id)
        require(qid in t.order, "Invalid question", 404)
        q = next(x for x in p["questions"] if x["id"] == qid)
        require(q["kind"] in ("Code", "SQL"))
        language = q.get("language", "Python")
        preview = c.u.role == "candidate"
        if preview:
            writable(t, p)
            source = b.source
            cases = [{"input": b.stdin}]
        else:
            require(
                t.ended and not t.released, "Assessment is not open for grading", 409
            )
            source = revisions(s, t).get(qid, {}).get("value", "")
            cases = q.get("tests", [])
        require(source.strip() and cases, "Missing source or test cases", 422)
        c.log("code preview" if preview else "code evaluated", id)
    if preview:
        return runner.execute(language, source, b.stdin)
    rows = []
    for case in cases:
        result = runner.execute(language, source, case["input"])
        passed = result["ok"] and result["output"].rstrip() == case["expected"].rstrip()
        rows.append(
            dict(
                passed=passed,
                status=result["status"],
                seconds=result["seconds"],
                memory_kb=result["memory_kb"],
            )
        )
    return {
        "tests": rows,
        "suggested": round(q["points"] * sum(r["passed"] for r in rows) / len(rows), 4),
    }
