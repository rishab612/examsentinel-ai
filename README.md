# ExamSentinel AI

ExamSentinel runs real, versioned examinations in separate organization workspaces. It includes a public website, membership and identity flows, a question bank, a timed exam runner, optional camera and screen monitoring, reviewer tools, results, analytics and support.

**Release status • local evaluation.** Use synthetic data. This build has outstanding business acceptance, privacy, capacity and operational security work. Read the [release evidence and gaps](qa/verification.md) before deciding whether to pilot it. No real billing, live candidates or public deployment were used for verification.

## Run on Windows 11

Install Python 3.12 with the Windows py launcher, Node.js 24 and npm. Use Chrome for the tested browser path. From this folder in PowerShell run

```powershell
.\Start-ExamSentinel.ps1 -Rebuild
```

Open [http://localhost:8000](http://localhost:8000). Stop with Ctrl+C. Subsequent runs can omit -Rebuild. If a system policy blocks scripts, use the equivalent commands directly.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/lock.txt
Push-Location web
npm.cmd ci
npm.cmd run build
Pop-Location
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

The app serves the React bundle and FastAPI from the same origin. Use localhost consistently for cookies, CSRF, WebAuthn and WebSocket checks. On first launch the local profile creates a private SQLite database and development evidence key under **%USERPROFILE%\.examsentinel** outside the source tree. Keep that folder private. Do not put the database on a synchronized or network drive.

[Desktop preview](docs/homepage.png) · [Mobile preview](docs/mobile.png) · [Candidate workspace](docs/attempt.png)

## Take the first exam

1. Select **Start free trial**, choose a unique organization ID and enter a 12-character or longer password. With SMTP disabled, follow **Open verification link** and verify. Keep this administrator window open.
2. Use **People → Invite member** to invite a candidate. Copy the single-use link into a separate Chrome profile or private window. Activate the account there. Each browser profile has one active session cookie.
3. In the administrator window use **Question bank → Add question**. Enter the prompt, options and correct answer. Save, review and approve.
4. In **Exams**, create a Basic exam, select the approved question, save the draft, publish and assign it to that candidate.
5. Refresh **My exams** in the candidate window, read the notice, complete readiness, start, answer and confirm submission. Keep the receipt.
6. Open **Results** as the administrator. Grade written items, close any remaining retakes and publish. Refresh the candidate results, open the report, print to PDF or open the passing certificate.

New installations contain no seeded users, assessments or metrics. The demo and sales forms record requests for an operator. They do not reserve calendar slots. Without SMTP, password recovery links go to the local operator’s private outbox under the data folder.

## Project map

|Path|Purpose|
|---|---|
|[Specifications](docs/SRS.md) · [requirements](docs/requirements.md)|Scope, roles, acceptance oracles, delivery phases|
|[Architecture](docs/architecture.md) · [risk register](docs/risk.md)|Target topology, ER and state diagrams, threat model and retention policy|
|[API contract](docs/api.md) · [OpenAPI snapshot](docs/openapi.json)|Intended contract and generated routes for this build|
|[Backend](backend/main.py) · [migrations](backend/migrations/README.md)|FastAPI, SQLAlchemy, WebSocket signaling, evidence and workers|
|[Frontend](web/src/main.tsx) · [artwork](docs/artwork.md)|React, TypeScript, Vite, MediaPipe, Monaco and local assets|
|[User guide](docs/guide.md)|Administrators, examiners, candidates, proctors and auditors|
|[Operations](ops/runbook.md) · [optional desktop design](ops/secure-client.md)|Linux, external integrations, backup and recovery|
|[QA](qa/verification.md) · [backend tests](backend/tests) · [browser tests](web/tests)|Traceability, results, defects and unverified requirements|
|[Free online deployment](docs/deploy-free.md) · [Render blueprint](render.yaml)|Supabase PostgreSQL plus Render test deployment|
|[Vercel deployment](docs/deploy-vercel.md) · [Vercel entrypoint](app.py)|Single-origin Vercel FastAPI + React deployment with Supabase|

## Development and verification

Use `.\Start-ExamSentinel.ps1 -Check` after building. This runs Pytest and Playwright. Run `npm.cmd test` in web for Vitest. The Playwright suite starts a separate ephemeral-profile API on port 8195. It uses isolated browser contexts, synthetic media and a virtual authenticator. Use only test credentials. The integration tests set their own data directories. See the QA record for database and performance checks.

For frontend development, run the API with PUBLIC_ORIGIN set to http://localhost:5173, then use `npm.cmd run dev` in web. Rebuild web/dist and restart the API to return to the single-origin evaluation build. Configuration lives in [.env.example](.env.example). Never commit a populated .env, generated keys, local outboxes, screenshots of real candidates or recordings.
