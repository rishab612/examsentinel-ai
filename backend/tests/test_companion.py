from types import SimpleNamespace

import pytest
from conftest import Client
from fastapi import HTTPException
from test_workflow import setup

from backend.monitor import permitted


def test_camera_consent_single_use_and_expiry(admin, candidate):
    proctor = admin.invite("proctor")
    path, _ = setup(admin, candidate, level="Ultra", proctor=proctor)
    attempt = path.split("/")[-1]
    qr = candidate.api(path + "/pair", {})
    mobile = Client()
    body = dict(token=qr["link"].split("/")[-1], consent=True)
    route = "companion/" + attempt
    mobile.api(route, dict(body, consent=False), 403)
    mobile.api(route, body)
    mobile.api(route, body, 403)
    ws = SimpleNamespace(query_params={"secondary": "1"}, cookies=mobile.cookies)
    assert permitted(ws, attempt)[0] == "mobile"
    mobile.api(path, status=401)
    candidate.api(path + "/submit", {})
    with pytest.raises(HTTPException):
        permitted(ws, attempt)


def test_basic_rejects_pairing(admin, candidate):
    path, _ = setup(admin, candidate)
    candidate.api(path + "/pair", {}, 403)
