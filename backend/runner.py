"""Outbound client for an operator-provisioned, isolated Judge0 installation."""

import base64
import json
import os
import re
import time
from urllib.parse import urlsplit

import requests
from fastapi import HTTPException

LANGUAGES = (
    "Python",
    "Java",
    "JavaScript",
    "TypeScript",
    "C",
    "C++",
    "C#",
    "SQL",
    "Go",
    "Rust",
)


def configured():
    uri = urlsplit(os.getenv("RUNNER_URL", ""))
    if (
        uri.scheme != "https"
        or not uri.hostname
        or uri.username
        or uri.query
        or uri.fragment
        or not os.getenv("RUNNER_TOKEN")
        or os.getenv("RUNNER_ISOLATION_VERIFIED") != "yes"
    ):
        return {}
    configured = json.loads(os.getenv("RUNNER_LANGUAGES") or "{}")
    return {
        k: v
        for k, v in configured.items()
        if k in LANGUAGES and type(v) == int and v > 0
    }


def encode(s):
    return base64.b64encode(s.encode()).decode()


def decode(s):
    return base64.b64decode(s or "", validate=True).decode(errors="replace")[:10000]


def execute(language, source, stdin):
    languages = configured()
    if language not in languages:
        raise HTTPException(409, "No approved execution service for this language")
    base = os.environ["RUNNER_URL"].rstrip("/") + "/submissions"
    headers = {"X-Auth-Token": os.environ["RUNNER_TOKEN"]}
    body = dict(
        source_code=encode(source),
        stdin=encode(stdin),
        language_id=languages[language],
        enable_network=False,
        cpu_time_limit=2,
        wall_time_limit=5,
        memory_limit=262144,
        max_processes_and_or_threads=32,
        max_file_size=128,
        number_of_runs=1,
    )
    try:
        res = requests.post(
            base,
            params={"base64_encoded": "true", "wait": "false"},
            headers=headers,
            json=body,
            timeout=5,
            allow_redirects=False,
        )
        res.raise_for_status()
        token = res.json()["token"]
        if not re.fullmatch("[a-zA-Z0-9-]{8,128}", token):
            raise ValueError()
        for _ in range(24):
            time.sleep(0.35)
            result = requests.get(
                base + "/" + token,
                params={
                    "base64_encoded": "true",
                    "fields": "status,stdout,stderr,compile_output,time,memory",
                },
                headers=headers,
                timeout=4,
                allow_redirects=False,
            )
            result.raise_for_status()
            data = result.json()
            state = data["status"]["id"]
            if state in (1, 2):
                continue
            if state == 13:
                raise ValueError()
            return dict(
                ok=state == 3,
                status=data["status"]["description"],
                output=decode(data.get("stdout")),
                errors=decode(data.get("stderr") or data.get("compile_output")),
                seconds=data.get("time"),
                memory_kb=data.get("memory"),
            )
    except (KeyError, ValueError, TypeError, requests.RequestException):
        pass
    raise HTTPException(
        503, "Runner unavailable. Answers remain available for manual grading."
    )
