"""Tenant-level exam activity. No answer keys or media are included."""

from collections import Counter, defaultdict
from statistics import StatisticsError, correlation

from fastapi import APIRouter
from sqlalchemy import func, select

from .auth import Ctx
from .db import Assignment, Attempt, Event, Exam, Media, Member, Version, now

router = APIRouter()


def percent(n, total):
    return round(100 * n / total, 2) if total else None


@router.get("/analytics")
def stats(c: Ctx, start: float = 0, end: float = 0, department: str = ""):
    c.allow("admin", "examiner", "auditor")
    s = c.s
    query = (
        select(Attempt, Assignment.proctor, Version.data)
        .join(Assignment, Attempt.assignment == Assignment.id)
        .join(Version, Assignment.version == Version.id)
        .join(Member, Assignment.candidate == Member.id)
        .where(Attempt.created >= start, Attempt.created <= (end or now()))
    )
    if department:
        query = query.where(Member.department == department)
    attempts = s.execute(query).all()
    ids = {t.id for t, _, _ in attempts}
    workloads = Counter()
    grouped = defaultdict(lambda: [0, 0])
    items = defaultdict(list)
    sealed = 0
    for t, proctor, p in attempts:
        workloads[proctor] += 1
        if not t.ended:
            continue
        sealed += 1
        if None in t.marks.values():
            continue
        total = sum(t.marks.values())
        for q in p["questions"]:
            if q["id"] not in t.marks:
                continue
            mark = t.marks[q["id"]]
            for dimension in ("topic", "difficulty"):
                bucket = grouped[(dimension, q[dimension])]
                bucket[0] += mark
                bucket[1] += q["points"]
            items[(q["id"], q["prompt"])].append((mark / q["points"], total - mark))
    technical, confirmed = set(), set()
    flags = false_positive = reviewed = 0
    if ids:
        for event in s.scalars(select(Event).where(Event.attempt.in_(ids))):
            resolution = event.reviews[-1]["status"] if event.reviews else ""
            if event.category == "technical" or resolution == "Technical issue":
                technical.add(event.attempt)
            if event.category in ("context", "review"):
                flags += 1
                reviewed += int(bool(resolution))
                false_positive += int(resolution == "False positive")
                if resolution == "Confirmed violation":
                    confirmed.add(event.attempt)
    questions = []
    for (id, title), values in items.items():
        scores, rest = zip(*values)
        try:
            discrimination = (
                round(correlation(scores, rest), 3) if len(values) >= 5 else None
            )
        except StatisticsError:
            discrimination = None
        questions.append(
            dict(
                id=id,
                title=title,
                count=len(scores),
                mean=percent(sum(scores), len(scores)),
                discrimination=discrimination,
            )
        )
    workload = [
        dict(proctor=s.get(Member, id).name if id else "Unassigned", sessions=count)
        for id, count in workloads.items()
    ]

    def count(model, *conditions):
        return s.scalar(select(func.count(model.id)).where(*conditions))

    return dict(
        exams=count(Exam),
        published=count(Exam, Exam.status == "published"),
        candidates=count(Member, Member.role == "candidate"),
        storage=s.scalar(select(func.sum(Media.size)).where(Media.expires > now()))
        or 0,
        attempts=len(ids),
        completed=sealed,
        completion=percent(sealed, len(ids)),
        technical=percent(len(technical), len(ids)),
        confirmed=percent(len(confirmed), len(ids)),
        false_positive=percent(false_positive, reviewed),
        alerts=flags,
        workload=workload,
        questions=questions,
        groups=[
            dict(group=k, title=v, mean=percent(n, d))
            for (k, v), (n, d) in grouped.items()
        ],
    )
