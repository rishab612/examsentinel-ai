import json
import math
import os
import random
from decimal import Decimal, InvalidOperation
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request
from pydantic import Field
from sqlalchemy import select

from .auth import Body, Ctx, Message, Name, deliver, get, pick, require
from .db import (
    DESKTOP_REQUIRED,
    ORIGIN,
    Assignment,
    Attempt,
    Exam,
    Member,
    Notice,
    Question,
    Revision,
    Version,
    now,
    uid,
)
from .runner import LANGUAGES

router = APIRouter()
manual = {
    "Short answer",
    "Essay",
    "Code",
    "SQL",
    "Defect report",
    "Case study",
    "Scenario",
    "Test case",
}
choice = {"Single choice", "Multiple choice", "True / false"}
types = choice | manual | {"Numeric", "Fill blank"}


class Case(Body):
    input: str = Field(max_length=4000)
    expected: str = Field(max_length=4000)


class Item(Body):
    language: str = "Python"
    tests: list[Case] = Field(default_factory=list, max_length=8)
    kind: Name
    prompt: Message
    options: list[Name] = Field(default_factory=list, max_length=20)
    correct: list[Name] = Field(default_factory=list, max_length=20)
    points: float = Field(gt=0, le=10000)
    tolerance: float = Field(default=0, ge=0, le=1e9)
    difficulty: Literal["Easy", "Medium", "Hard"] = "Medium"
    topic: Name = "General"
    section: Name = "General"
    explanation: str = Field(default="", max_length=2000)

    def validate_key(self):
        if self.kind == "SQL":
            self.language = "SQL"
        require(
            self.language in LANGUAGES
            and (self.kind != "SQL" or self.language == "SQL"),
            "Select an allowed language",
            422,
        )
        require(self.kind in types, "Unsupported question type", 422)
        if self.kind in choice:
            require(
                len(set(self.options)) == len(self.options) >= 2
                and set(self.correct) <= set(self.options),
                "Provide distinct choices and a valid answer",
                422,
            )
            require(
                len(set(self.correct)) == len(self.correct) > 0
                and (self.kind == "Multiple choice" or len(self.correct) == 1),
                "Select the correct answer(s)",
                422,
            )
            if self.kind == "True / false":
                require(self.options == ["True", "False"], "Invalid options", 422)
        else:
            require(not self.options, "Remove unused options", 422)
            if self.kind in manual:
                require(
                    not self.correct,
                    "Use the grading rubric for written questions",
                    422,
                )
            else:
                require(len(self.correct) == 1, "Enter an answer key", 422)
            if self.kind == "Numeric":
                require(numeric(self.correct[0]), "Enter a finite numeric key", 422)


def numeric(x):
    try:
        return len(x) <= 120 and math.isfinite(float(x)) and Decimal(x).is_finite()
    except (ValueError, OverflowError, InvalidOperation):
        return False


class Paper(Body):
    title: Name
    description: str = Field(default="", max_length=1500)
    instructions: str = Field(default="", max_length=4000)
    minutes: int = Field(ge=1, le=1440)
    passing: float = Field(ge=0, le=100)
    penalty: float = Field(default=0, ge=0, le=1000)
    partial: bool = False
    shuffle: bool = True
    shuffle_options: bool = False
    attempts: int = Field(default=1, ge=1, le=10)
    pool: int = Field(default=0, ge=0)
    start: float = 0
    end: float = 0
    level: Literal["Basic", "Standard", "Advanced", "Ultra"] = "Basic"
    resources: str = Field(default="", max_length=500)
    objects: list[Literal["cell phone", "book", "laptop"]] = Field(
        default_factory=list, max_length=3
    )
    cooldown: int = Field(default=15, ge=5, le=300)
    threshold: float = Field(default=0.65, ge=0.4, le=0.99)
    questions: list[str] = Field(max_length=200)


class Assign(Body):
    candidate: str
    proctor: str | None = None
    extra: int = Field(ge=0, le=600, default=0)


class Ready(Body):
    consent: bool
    ready: bool
    level: str
    retention: int
    camera: bool = False
    microphone: bool = False
    screen: bool = False
    desktop: bool = False


class Save(Body):
    q: str
    request_id: str = Field(min_length=8, max_length=100)
    version: int = Field(ge=0)
    value: str = Field(max_length=30000)
    flagged: bool = False


class Grade(Body):
    marks: dict[str, float]
    feedback: str = Field(max_length=4000, default="")


def question(c, b, family=None):
    b.validate_key()
    items = c.s.rows(Question, limit=None)
    require(
        not any(
            x.family != family
            and x.data["prompt"].strip().casefold() == b.prompt.casefold()
            for x in items
        ),
        "This prompt is already in the bank",
        409,
    )
    version = max((x.version for x in items if x.family == family), default=0) + 1
    row = c.s.put(
        Question,
        data=b.model_dump(),
        author=c.u.id,
        family=family or uid(),
        version=version,
    )
    c.log("question saved", row.id)
    return row.id


@router.get("/questions")
def bank(c: Ctx):
    c.allow("admin", "examiner")
    counts = {}
    for v in c.s.rows(Version, limit=None):
        for q in v.data["questions"]:
            counts[q["id"]] = counts.get(q["id"], 0) + 1
    return [
        pick(q, "id created approved family version")
        | q.data
        | {"uses": counts.get(q.id, 0)}
        for q in c.s.rows(Question, limit=None)
    ]


@router.post("/questions")
def create_question(c: Ctx, b: Item):
    c.allow("admin", "examiner")
    return {"id": question(c, b)}


@router.post("/questions/import")
def bulk(c: Ctx, b: list[Item]):
    c.allow("admin", "examiner")
    require(0 < len(b) <= 200, "Import 1–200 rows", 422)
    return {"ids": [question(c, x) for x in b]}


@router.post("/questions/{id}/revise")
def revise(id: str, c: Ctx, b: Item):
    c.allow("admin", "examiner")
    return {"id": question(c, b, get(c.s, Question, id).family)}


@router.post("/questions/{id}/approve")
def approve(id: str, c: Ctx):
    c.allow("admin", "examiner")
    get(c.s, Question, id).approved = True
    c.log("question approved", id)
    return {}


def paper(c, b, id=None):
    c.allow("admin", "examiner")
    require(not b.end or b.end > b.start, "End must follow start", 422)
    require(
        len(set(b.questions)) == len(b.questions) and b.pool <= len(b.questions),
        "Check question selection and pool size",
        422,
    )
    for q in b.questions:
        get(c.s, Question, q)
    if id:
        row = get(c.s, Exam, id)
        row.status = "draft"
        row.data = b.model_dump()
    else:
        if c.o.plan == "trial":
            require(len(c.s.rows(Exam)) < 5, "Trial exam limit reached", 409)
        row = c.s.put(Exam, data=b.model_dump())
    c.log("exam saved", row.id)
    return {"id": row.id}


@router.post("/exams")
def new_exam(c: Ctx, b: Paper):
    return paper(c, b)


@router.post("/exams/{id}/edit")
def edit(id: str, c: Ctx, b: Paper):
    return paper(c, b, id)


@router.get("/exams")
def exams(c: Ctx):
    c.allow("admin", "examiner")
    return [pick(e, "id created number status") | e.data for e in c.s.rows(Exam)]


@router.get("/exams/{id}/versions")
def versions(id: str, c: Ctx):
    c.allow("admin", "examiner")
    return [
        pick(v, "number created data") for v in c.s.rows(Version, Version.exam == id)
    ]


@router.post("/exams/{id}/assign")
def assign(id: str, c: Ctx, b: Assign, tasks: BackgroundTasks):
    c.allow("admin", "examiner")
    e = get(c.s, Exam, id)
    require(e.status == "published", "Publish the exam first", 409)
    v = c.s.find(Version, Version.exam == id, Version.number == e.number)
    u = get(c.s, Member, b.candidate)
    require(u.enabled and u.role == "candidate", "Invalid candidate", 422)
    if b.proctor:
        p = get(c.s, Member, b.proctor)
        require(p.enabled and p.role == "proctor", "Invalid proctor", 422)
    require(
        b.proctor or e.data["level"] != "Ultra",
        "Ultra requires an assigned proctor",
        422,
    )
    require(
        not c.s.find(
            Assignment, Assignment.version == v.id, Assignment.candidate == u.id
        ),
        "Already assigned",
        409,
    )
    row = c.s.put(Assignment, version=v.id, **b.model_dump())
    message = "Assigned to you • " + e.data["title"]
    c.notify(u.id, message)
    if os.getenv("SMTP_HOST"):
        tasks.add_task(deliver, u.email, "Exam invitation", message + "\n" + ORIGIN)
    c.log("exam assigned", row.id)
    return {"id": row.id}


@router.post("/exams/{id}/{operation}")
def transition(id: str, operation: Literal["publish", "archive", "duplicate"], c: Ctx):
    c.allow("admin", "examiner")
    e = get(c.s, Exam, id)
    if operation == "duplicate":
        return paper(
            c, Paper(**(e.data | {"title": e.data["title"][:110] + " (copy)"}))
        )
    if operation == "publish":
        require(
            e.status == "draft" and e.data["questions"],
            "Select questions in a draft",
            409,
        )
        questions = []
        for qid in e.data["questions"]:
            q = get(c.s, Question, qid)
            require(q.approved, "Approve every question first", 409)
            questions.append(q.data | {"id": q.id})
        e.number += 1
        e.status = "published"
        c.s.put(
            Version, exam=id, number=e.number, data=e.data | {"questions": questions}
        )
    else:
        e.status = "archived"
    c.log("exam " + operation, id)
    return {"id": id}


def spec(s, a):
    return get(s, Version, a.version).data


def safe(p):
    return {k: v for k, v in p.items() if k != "questions"}


def for_candidate(p, t):
    lookup = {q["id"]: q for q in p["questions"]}
    result = []
    for id in t.order:
        q = lookup[id]
        opts = list(q["options"])
        if p["shuffle_options"]:
            random.Random(t.id + id).shuffle(opts)
        result.append(
            {k: q[k] for k in ("id", "kind", "prompt", "points", "section")}
            | {"options": opts, "language": q.get("language", "Python")}
        )
    return result


def attempts(s, a):
    return s.rows(Attempt, Attempt.assignment == a.id)


def access(c, id):
    t = get(c.s, Attempt, id)
    a = get(c.s, Assignment, t.assignment)
    if c.u.role == "candidate":
        require(a.candidate == c.u.id, "Record unavailable", 404)
    elif c.u.role == "proctor":
        require(a.proctor == c.u.id, "Record unavailable", 404)
    else:
        c.allow("admin", "examiner", "auditor")
    return t, a, spec(c.s, a)


def revisions(s, t):
    latest = {}
    for r in s.rows(Revision, Revision.attempt == t.id, limit=None):
        if r.q not in latest or latest[r.q].version < r.version:
            latest[r.q] = r
    return {k: pick(r, "version value flagged created") for k, r in latest.items()}


@router.get("/assignments")
def assignments(c: Ctx):
    c.allow("candidate", "admin", "proctor", "examiner")
    cond = []
    if c.u.role == "candidate":
        cond.append(Assignment.candidate == c.u.id)
    if c.u.role == "proctor":
        cond.append(Assignment.proctor == c.u.id)
    rows = []
    for a in c.s.rows(Assignment, *cond):
        v = get(c.s, Version, a.version)
        rows.append(
            safe(v.data)
            | pick(a, "id extra identity")
            | {
                "number": v.number,
                "archived": get(c.s, Exam, v.exam).status == "archived",
                "candidate": get(c.s, Member, a.candidate).name,
                "history": [
                    pick(x, "id state ended released reason") for x in attempts(c.s, a)
                ],
                "count": v.data["pool"] or len(v.data["questions"]),
            }
        )
    return rows


class Decision(Body):
    reason: Message


@router.post("/assignments/{id}/verify")
def identity(id: str, b: Decision, c: Ctx):
    c.allow("admin", "proctor")
    a = get(c.s, Assignment, id)
    require(c.u.role == "admin" or a.proctor == c.u.id)
    a.identity = "verified"
    c.log("manual identity check • " + b.reason, id)
    c.notify(a.candidate, "Manual identity check completed")
    return {}


@router.post("/assignments/{id}/start")
def start(id: str, b: Ready, c: Ctx, request: Request):
    c.allow("candidate")
    if DESKTOP_REQUIRED:
        require(
            b.desktop
            and request.headers.get("x-examsentinel-desktop") == "1",
            "Open this exam in the ExamSentinel desktop app",
            409,
        )
    a = get(c.s, Assignment, id)
    require(a.candidate == c.u.id)
    v = get(c.s, Version, a.version)
    p = v.data
    require(
        b.consent
        and b.ready
        and b.level == p["level"]
        and b.retention == c.o.retention,
        "Review the current monitoring notice",
        409,
    )
    require(
        p["level"] == "Basic" or (b.camera and b.microphone and b.screen),
        "Connect required devices",
        409,
    )
    require(
        p["level"] not in ("Advanced", "Ultra") or a.identity == "verified",
        "Manual verification required",
        409,
    )
    history = attempts(c.s, a)
    if history and not history[0].ended:
        return {"id": history[0].id}
    require(
        get(c.s, Exam, v.exam).status != "archived" and len(history) < p["attempts"],
        "No attempts available",
        409,
    )
    ts = now()
    require(
        p["start"] <= ts and (not p["end"] or ts < p["end"]),
        "Outside the exam window",
        409,
    )
    order = [q["id"] for q in p["questions"]]
    if p["shuffle"] or p["pool"]:
        random.SystemRandom().shuffle(order)
    deadline = ts + (p["minutes"] + a.extra) * 60
    t = c.s.put(
        Attempt,
        assignment=id,
        number=len(history) + 1,
        deadline=min(deadline, p["end"] or deadline),
        consent=b.model_dump() | {"notice": 1},
        order=order[: p["pool"] or None],
        created=ts,
    )
    c.log("started with consent", t.id)
    return {"id": t.id}


def score(q, x, p):
    if not x.strip():
        return 0
    if q["kind"] in manual:
        return None
    answers = q["correct"]
    if q["kind"] == "Multiple choice":
        chosen = set(json.loads(x))
        if not chosen:
            return 0
        right = set(answers)
        fraction = (
            max(0, len(chosen & right) - len(chosen - right)) / len(right)
            if p["partial"]
            else float(chosen == right)
        )
    elif q["kind"] == "Numeric":
        fraction = numeric(x) and abs(Decimal(x) - Decimal(answers[0])) <= Decimal(
            str(q["tolerance"])
        )
    elif q["kind"] == "Fill blank":
        fraction = x.strip().casefold() == answers[0].casefold()
    else:
        fraction = x in answers
    return q["points"] * fraction if fraction else -p["penalty"]


def seal(s, t, a, p, reason):
    if t.ended:
        return
    t.ended = min(now(), p["end"] or now()) if t.paused else min(now(), t.deadline)
    t.state = "submitted"
    t.reason = reason
    answers = revisions(s, t)
    t.marks = {
        q["id"]: score(q, answers.get(q["id"], {}).get("value", ""), p)
        for q in p["questions"]
        if q["id"] in t.order
    }
    s.put(
        Notice,
        owner=a.candidate,
        message="Submission receipt • " + p["title"] + " • " + t.id,
    )
    s.audit(
        "system" if reason == "expired" else a.candidate, "sealed • " + reason, t.id
    )


def expired(t, p):
    return not t.ended and (
        (not t.paused and now() >= t.deadline) or (p["end"] and now() >= p["end"])
    )


def writable(t, p):
    require(
        t.state == "running" and not expired(t, p),
        "Attempt paused or ended. Refresh to check the receipt.",
        409,
    )


@router.get("/attempts/{id}")
def read(id: str, c: Ctx):
    c.allow("candidate")
    t, a, p = access(c, id)
    return pick(t, "id state created deadline paused ended reason consent") | {
        "server": now(),
        "exam": safe(p),
        "questions": for_candidate(p, t) if not t.ended else [],
        "answers": revisions(c.s, t) if not t.ended else {},
    }


@router.post("/attempts/{id}/answers")
def save(id: str, b: Save, c: Ctx):
    c.allow("candidate")
    t, a, p = access(c, id)
    old = c.s.find(
        Revision, Revision.attempt == id, Revision.request_id == b.request_id
    )
    if old:
        require(
            (old.q, old.value, old.flagged, old.version)
            == (b.q, b.value, b.flagged, b.version + 1),
            "Request ID already used",
            409,
        )
        return {"version": old.version}
    writable(t, p)
    require(b.q in t.order, "Unknown question", 422)
    q = next(x for x in p["questions"] if x["id"] == b.q)
    if b.value and q["kind"] in choice:
        try:
            values = (
                json.loads(b.value) if q["kind"] == "Multiple choice" else [b.value]
            )
        except ValueError:
            raise HTTPException(422, "Invalid selection")
        require(
            isinstance(values, list)
            and len(values) <= 20
            and all(x in q["options"] for x in values),
            "Invalid answer",
            422,
        )
    latest = c.s.scalar(
        select(Revision)
        .where(Revision.attempt == id, Revision.q == b.q)
        .order_by(Revision.version.desc())
        .limit(1)
    )
    require(
        b.version == (latest.version if latest else 0),
        "Changed in another window. Review your draft before retrying.",
        409,
    )
    r = c.s.put(Revision, attempt=id, **(b.model_dump() | {"version": b.version + 1}))
    return {"version": r.version}


@router.post("/attempts/{id}/submit")
def submit(id: str, c: Ctx):
    c.allow("candidate")
    t, a, p = access(c, id)
    require(t.state != "paused" or expired(t, p), "Attempt paused", 409)
    seal(c.s, t, a, p, "expired" if expired(t, p) else "submitted")
    return pick(t, "id state ended reason")


def summary(c, t, a, p, details=False):
    total = sum(q["points"] for q in p["questions"] if q["id"] in t.order)
    pending = None in t.marks.values()
    earned = None if pending else max(0, sum(t.marks.values()))
    pct = 100 * earned / total if earned != None else None
    u = get(c.s, Member, a.candidate)
    result = pick(t, "id created ended reason released feedback signed_off") | dict(
        title=p["title"],
        candidate=u.name,
        department=u.department,
        total=total,
        score=earned,
        percent=pct,
        passed=pct >= p["passing"] if pct != None else None,
        level=p["level"],
    )
    if details:
        ans = revisions(c.s, t)
        result["questions"] = [
            {
                k: v
                for k, v in q.items()
                if k != "tests" or c.u.role in ("admin", "examiner")
            }
            | {
                "answer": ans.get(q["id"], {}).get("value", ""),
                "mark": t.marks[q["id"]],
            }
            for q in p["questions"]
            if q["id"] in t.order
        ]
    return result


@router.get("/results")
def results(c: Ctx):
    c.allow("admin", "candidate", "examiner", "auditor")
    return [
        summary(c, t, a, spec(c.s, a))
        for a in c.s.rows(
            Assignment,
            *([Assignment.candidate == c.u.id] if c.u.role == "candidate" else []),
            limit=None,
        )
        for t in attempts(c.s, a)
        if t.ended and (c.u.role != "candidate" or t.released)
    ]


@router.get("/results/{id}")
def detail(id: str, c: Ctx):
    c.allow("admin", "candidate", "examiner", "auditor")
    t, a, p = access(c, id)
    require(t.ended and (c.u.role != "candidate" or t.released))
    return summary(c, t, a, p, True)


@router.post("/attempts/{id}/grade")
def grade(id: str, c: Ctx, b: Grade):
    c.allow("admin", "examiner")
    t, a, p = access(c, id)
    require(t.ended and not t.released, "Cannot edit this result", 409)
    bounds = {
        q["id"]: q["points"]
        for q in p["questions"]
        if q["id"] in t.order and q["kind"] in manual
    }
    require(
        all(k in bounds and 0 <= x <= bounds[k] for k, x in b.marks.items()),
        "Invalid marks",
        422,
    )
    t.marks = t.marks | b.marks
    t.feedback = b.feedback
    c.log("graded", id)
    return {}


@router.post("/attempts/{id}/release")
def release(id: str, c: Ctx):
    c.allow("admin")
    t, a, p = access(c, id)
    require(
        t.ended
        and None not in t.marks.values()
        and (p["level"] != "Ultra" or t.signed_off),
        "Complete grading and required review first",
        409,
    )
    require(
        len(attempts(c.s, a)) >= p["attempts"]
        or (p["end"] and now() >= p["end"])
        or get(c.s, Exam, get(c.s, Version, a.version).exam).status == "archived",
        "Close remaining retakes before releasing answers",
        409,
    )
    require(all(x.ended for x in attempts(c.s, a)), "An attempt is still running", 409)
    if not t.released:
        t.released = True
        c.log("released", id)
        c.notify(a.candidate, "Results published • " + p["title"])
    return {}
