# ExamSentinel AI • verification and release decision

**Decision • suitable for local evaluation using synthetic data. Production acceptance remains open.** The requested scope includes legal, human, provider, device and scale validation that has no supporting evidence yet. This record distinguishes observed behavior from target architecture and configurable integrations.

## Test execution

The run used Windows, Python 3.12, Node 24, local Chrome, an isolated test directory and the actual compiled application served by FastAPI. The browser suite used independent sessions. Virtual devices supplied only test data. No customer environment, payment account or real candidate was accessed.

|Check|Observed result|
|---|---|
|Python API, domain, security, database, operations|34 Pytest cases passed|
|Browser workflows|4 Playwright tests passed in Chrome. Public surface, Basic lifecycle with offline recovery, WebAuthn and Ultra with three contexts|
|Display utilities|4 Vitest cases passed|
|Accessibility spot check|No violations returned for the homepage in the selected Axe WCAG A/AA rules at the desktop viewport. Mobile and desktop were checked for horizontal overflow. No full audit.|
|Type checking and production bundle|TypeScript and Vite passed. Lazy Monaco editor produced a bundle-size warning, about 2.8 MB minified and 714 KB gzip.|
|PostgreSQL|A fresh local PostgreSQL 17 cluster, runtime non-owner with NOSUPERUSER and NOBYPASSRLS, two organizations. API reads separated, SQL empty scope returned zero rows, scoped reads returned one, cross-scope deletion affected zero. Cluster stopped.|
|Security checks|pip check, pip-audit on the pinned dependency set, npm audit and Ruff import/undefined-name checks passed on the tested revisions. This is not a penetration test or certification.|
|Restore|SQLite online backup restored into an isolated database. Integrity, foreign keys, saved revision and audit verification checked. No full production recovery drill.|
|Availability|Windows launcher served the homepage and OpenAPI document with HTTP 200. The health route reported the database available and SMTP disabled.|
|Staging configuration|Docker image built. A [disposable Compose test](compose_smoke.py) with PostgreSQL 17 Alpine reached Nginx over locally trusted test TLS, verified HSTS and production-mode API health, wrote and checked an audit record under the runtime role and restored a scheduled dump to a fresh database with schema revision 3. The test stack and volume were removed. External TLS, SMTP, cloud deployment and failover remain unverified.|

## Requirements traceability and open work

The exact requested capabilities are in the [numbered requirements](../docs/requirements.md). The table identifies the exercised portion. Capabilities outside it should be treated as unverified or absent.

|Sections|Evidence and tested paths|Release gaps|
|---|---|---|
|1–4, 33|[Public and exam journey](../web/tests/journey.spec.ts), [operator test](../backend/tests/test_operations.py). Account registration, sales inbox, desktop and mobile landing, system check, working role navigation.|No public hosting, scheduling provider, legal approval, custom domains, full theming or localization. Demo is a request. Some claims and policies require operator review.|
|3, 5, 23, 26–27|[Security](../backend/tests/test_security.py), [challenge separation](../backend/tests/test_tokens.py), [passkeys](../web/tests/passkeys.spec.ts), [PostgreSQL](postgres_check.py). Password, MFA reset, replay, CSRF, auditor denial, lockout and role isolation.|No SAML, OIDC, Google or Microsoft federation. Departments are labels. User accounts are per tenant. Immutable definitions use JSON snapshots. Control-plane tables rely on application authorization. Additional concurrent isolation and role revocation testing required.|
|6–7|[Workflow](../backend/tests/test_workflow.py) and [security](../backend/tests/test_security.py). Approval gates, question versioning, import and Excel round trip, immutable published exam, selection and scheduling.|No AI question generation, AI question review, true two-person approval, drag and drop, matching, rich media or file-answer questions. No per-item or section clocks, grace policies, weighted sections, restricted navigation or fixed individual question lists.|
|8–13, 15, 20|[Ultra browser test](../web/tests/supervision.spec.ts), [pairing tests](../backend/tests/test_companion.py), [model record](../docs/models.md). Explicit consent, face calibration, screen, microphone, local models, three synthetic streams, controls, retrieval and expiry. Manual identity approval.|No photographic or document verification, biometric matching, signed native browser, calibrated pose estimation, voice-activity classifier or real-device/fairness study. Camera pairing is live only. No all-candidate video wall, SFU, adaptive quality controller or continuous synchronized multi-track player. Browser telemetry is advisory. Model failures, hardware, denied permissions and real networks need more testing.|
|13–16, 28–29|[Workflow](../backend/tests/test_workflow.py), [operations](../backend/tests/test_operations.py), [browser journey](../web/tests/journey.spec.ts). Reasoned actions, human review gate, timers, extra time, idempotency, conflicts, offline buffering, refresh, receipt, support and notifications.|No guaranteed recovery of unacknowledged drafts after tab destruction. Only five in-memory recording retries. No durable offline evidence spool. No institutional privacy workflow automation beyond evidence expiry, account session cleanup and request tracking. No production consent review.|
|17–19|[Marking boundaries](../backend/tests/test_security.py), [runner contract](../backend/tests/test_coding.py), [Monaco loading](../web/tests/supervision.spec.ts). Objective scores, manual grading, hidden-case redaction, test suggestions and disabled execution without configuration.|No external sandbox was available. Runner requests and responses used fixtures. Isolation, compilation and supported language versions require deployment tests. No controlled defective training app, automated browser-testing lab, attachment scanning or AI grading.|
|21–22|[Security and reports](../backend/tests/test_security.py), [analytics](../backend/tests/test_analytics.py). Excel, publication, certificate rejection and verification, per-topic statistics and technical incident separation.|PDF uses browser printing. No official certificate authority, bulk PDF pipeline or revocable report links. Publishing is final. No automatic appeal correction, complete dropout analytics or independent psychometric validation.|
|24–25, 30|[Billing](../backend/tests/test_billing.py). Both providers tested with simulated hosted checkout and signed event fixtures. Alteration rejected, duplicate event ignored, cancellation applied. REST OpenAPI generated.|No signed live-provider events or checkout reconciliation, GST invoicing, tax compliance, usage pricing, robust dunning or complete entitlement control. Trial limits are five exam records and 25 candidates. SMTP delivery untested. No SMS, WhatsApp, reminder scheduling, independent integration credentials, LTI, LMS, HR or ATS adapters.|
|31–37|[Local save smoke](performance.py), [CI definition](../.github/workflows/verify.yml), runbooks and test artifacts.|No verified horizontal deployment, Redis, Celery, S3/MinIO, high availability, CDN, distributed queues, Prometheus/Grafana, ZAP run, independent security review, production DR, legal acceptance, screen-reader validation, UAT or capacity claims.|

## Performance report

A local in-process ASGI test on SQLite wrote eight revisions for each of 12 simultaneous synthetic candidates. The observed run wrote 96 answers in 1.23 seconds, including final verification reads. Write latency measured p50 16.0 ms and p95 705.4 ms. All 12 final revisions matched. This excludes TCP, TLS, media, remote storage, network latency and a submission burst. Results can vary with host load. No extrapolation to 100, 1,000 or 10,000 users is valid.

Performance reporting filters use sealed time for grades and start time for attempt activity. Item discrimination is the correlation of fractional item credit with the sum of other marks across graded responses. Fewer than five rows or constant inputs suppress it. Technical incidence counts affected attempts separately. Blank denominators display a dash.

## Defect record

|Observed defect|Correction and verification|
|---|---|
|Event creation failed when the AI model field collided with a persistence argument|Made the table argument positional. Pause, signal and review tests passed.|
|Font package lacked a shorthand Latin stylesheet|Switched to the packaged index. Build and visual checks passed.|
|WebAuthn registration rejected a numerical loopback origin|Switched to localhost, gated unsupported hosts and tested creation and login with a virtual authenticator.|
|Same-tick audit records could sort out of chain order|Advanced each timestamp past its predecessor within the write transaction. Recomputed audit history in tests.|
|General account verification accepted other challenge purposes|Limited it to verification, activation and reset. Added the passkey-challenge regression case.|
|Dependency scans flagged DOMPurify, cryptography and Pillow|Pinned a patched sanitizer, updated cryptography and removed the image-library dependency. SVG pairing codes use the QR library. Both dependency checks passed on rerun.|

## Reproduce and extend

From the workspace root in a configured environment run

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests -q
.\.venv\Scripts\python.exe qa/performance.py
.\.venv\Scripts\python.exe qa/postgres_check.py "C:\path\to\postgresql\bin"
docker build -t examsentinel:local .
.\.venv\Scripts\python.exe qa/compose_smoke.py
Push-Location web
npm.cmd run build
npm.cmd test
npm.cmd run e2e
npm.cmd audit
Pop-Location
```

postgres_check creates a temporary loopback cluster with random credentials, requires initdb and pg_ctl and must run as a normal local account. The [Postman collection](ExamSentinel.postman_collection.json) lists read probes and expects an authenticated cookie for protected endpoints. [k6](load.js) is a local health-only profile and was not run. The browser suite writes synthetic screenshots under .local and stores a trace on failure. Tests never require real cameras or microphones.

### Remaining acceptance plan

1. Rehearse full journeys with a staff representative from each role. Verify department and organization isolation across concurrent edits and long-lived sessions. Approve applicant notices, accessible alternatives and deletion workflows.
2. Test real Chrome, Firefox, Safari, mobile browsers, keyboard-only navigation, screen readers, zoom, dark mode and contrast. Check recovery in every device permission transition. Repeat on multiple NATs with a TURN service.
3. Validate signed payment flows on each configured account, delivery retries, replay, refunds, out-of-order updates and financial reconciliation. Validate SMTP bounces, identity-provider callbacks and scoped integrations before enabling them.
4. Commission an independent authorized security assessment on a segregated staging environment. Verify image and dependency provenance, backup encryption, file security, audit integrity and disaster recovery. Rehearse runner isolation without exposing the application host.
5. Run the [model protocol](../docs/models.md) and record per-group results before operational use. Establish false-positive review and appeal procedures.
6. Benchmark 100, then 1,000, then 10,000 users on approved infrastructure. Include video traffic, launch and submission bursts, storage slowdown, worker loss and recovery. Stop escalation on lost acknowledged saves, errors above 0.1% or p95 save latency above one second. Require documented acceptance before each tier.
