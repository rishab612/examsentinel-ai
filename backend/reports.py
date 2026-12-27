import base64
import datetime as dt
import hmac
import zipfile
from io import BytesIO

from fastapi import APIRouter, HTTPException, Response
from openpyxl import Workbook, load_workbook
from pydantic import Field

from .auth import DB, Body, Ctx, get, require
from .db import ORIGIN, Assignment, Attempt, Org, sign
from .exams import Item, bank, bulk, detail, results, spec, summary

router = APIRouter()
bank_keys = "kind prompt options correct points tolerance difficulty topic section explanation".split()


def workbook(records, headers, title):
    book = Workbook()
    sheet = book.active
    sheet.title = title
    for i, key in enumerate(headers):
        cell = sheet.cell(1, i + 1, key)
        sheet.column_dimensions[cell.column_letter].width = 28
    for i, row in enumerate(records):
        for j, k in enumerate(headers):
            x = row.get(k)
            if isinstance(x, list):
                x = "|".join(x)
            if k in ("created", "ended") and x:
                x = dt.datetime.fromtimestamp(x, dt.timezone.utc).isoformat()
            cell = sheet.cell(i + 2, j + 1, x)
            if isinstance(x, str):
                cell.data_type = "s"
    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions
    buf = BytesIO()
    book.save(buf)
    return Response(
        buf.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{title}.xlsx"'},
    )


@router.get("/reports/results.xlsx")
def results_xlsx(c: Ctx):
    return workbook(
        results(c),
        "id candidate department title created ended score total percent passed reason released signed_off feedback".split(),
        "Results",
    )


@router.get("/reports/questions.xlsx")
def questions_xlsx(c: Ctx):
    return workbook(bank(c), bank_keys, "Questions")


class Sheet(Body):
    content: str = Field(max_length=1500000)


@router.post("/questions/xlsx")
def upload_questions(c: Ctx, b: Sheet):
    c.allow("admin", "examiner")
    try:
        data = BytesIO(base64.b64decode(b.content, validate=True))
        with zipfile.ZipFile(data) as archive:
            parts = archive.infolist()
            require(
                len(parts) < 100
                and sum(x.file_size for x in parts) < 5000000
                and not any(
                    x.filename.endswith(".bin") or "externalLinks" in x.filename
                    for x in parts
                ),
                "Invalid workbook",
                422,
            )
        data.seek(0)
        book = load_workbook(data, read_only=True, keep_links=False)
        sheet = book.active
        require(
            (sheet.max_row or 0) <= 201 and (sheet.max_column or 0) <= len(bank_keys),
            "Workbook exceeds limits",
            422,
        )
        rows = sheet.iter_rows(max_row=202, max_col=len(bank_keys))
        require(
            [x.value for x in next(rows)] == bank_keys,
            "Use exported question headers",
            422,
        )
        items = []
        for row in rows:
            require(
                all(x.data_type != "f" for x in row), "Formulas are not accepted", 422
            )
            d = {k: str(v.value) for k, v in zip(bank_keys, row) if v.value is not None}
            if not d:
                continue
            for k in ("correct", "options"):
                d[k] = d[k].split("|") if k in d else []
            items.append(Item(**d))
        book.close()
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(422, "Use a valid .xlsx question workbook")
    return bulk(c, items)


def credential(o, t, r):
    return {
        "organization": o.name,
        "candidate": r["candidate"],
        "exam": r["title"],
        "issued": t.ended,
        "reference": t.id,
    }


@router.get("/results/{id}/certificate")
def issue(id: str, c: Ctx):
    r = detail(id, c)
    require(r["released"] and r["passed"], "Certificate unavailable", 404)
    token = sign("certificate", c.o.id, id)
    return credential(c.o, get(c.s, Attempt, id), r) | {
        "link": f"{ORIGIN}/#/certificate/{c.o.id}.{id}.{token}"
    }


@router.get("/certificates/{code}")
def verify(code: str, s: DB):
    parts = code.split(".")
    require(
        len(parts) == 3
        and code.isascii()
        and hmac.compare_digest(sign("certificate", *parts[:2]), parts[2]),
        "Invalid certificate",
        404,
    )
    oid, id, _ = parts
    s.bind_org(oid, False)
    o = get(s, Org, oid)
    t = get(s, Attempt, id)
    a = get(s, Assignment, t.assignment)

    class Reader:
        pass

    c = Reader()
    c.s = s
    r = summary(c, t, a, spec(s, a))
    require(o.enabled and r["released"] and r["passed"], "Certificate unavailable", 404)
    return credential(o, t, r)
