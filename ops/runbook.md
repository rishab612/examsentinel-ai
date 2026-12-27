# Installation, operation and recovery

## Release boundary

Use the Windows setup in [README](../README.md) for a single-machine evaluation. The Linux configuration below is a staging starting point. Its process-local WebSocket registry, rate counters, synchronous email handoff and database-backed evidence constrain it to one API process. Keep it out of high-stakes production until [release gates](../qa/verification.md) are satisfied.

The executable design is a statically bundled React and TypeScript application built by Vite, served by FastAPI under one origin. Browser inference uses local MediaPipe WASM and TFLite assets. One maintenance thread sweeps deadlines, stale heartbeats, expired credentials and expired evidence every five seconds. Revisions, snapshots and encrypted recording segments are in the SQL database. PostgreSQL transactions serialize tenant writes using the organization row. SQLite serializes writers globally. Each worker cycle runs again after an error. The target diagram includes services still to be built.

## Linux staging deployment

1. Use a dedicated Linux host with Docker Engine and Compose v2, DNS, trusted TLS and encrypted host storage. Restrict ingress to HTTPS and an operator-managed administrative channel. Keep database and application ports off the public network. Restrict container egress to approved services. The application trusts reverse proxy headers from the private Docker network.
2. Store secrets outside Git. Supply secrets as environment variables through a secret manager, or use a mode-0600 .env for isolated staging. Start with [.env.example](../.env.example). Generate independent random alphanumeric database passwords and a persistent Fernet key. Escrow encrypted copies separately. Never reuse a QA credential. The following commands print secrets to the local terminal only. Run in a private shell.
   
   ```sh
   python -c "import secrets; print(secrets.token_hex(32))"
   python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
   ```
3. Set DB_OWNER_PASSWORD, DB_APP_PASSWORD, EVIDENCE_KEY, PUBLIC_ORIGIN (exact HTTPS origin without a path), TLS_DIR (absolute directory containing fullchain.pem and privkey.pem), BACKUP_DIR (absolute dedicated encrypted volume), MAIL_FROM, SMTP_HOST, SMTP_PORT and SMTP credentials. SMTP must support STARTTLS. Keep billing, TURN and runner variables empty until provisioned. Compose explicitly sets APP_ENV=production for the API and derives both connection URLs. The Windows profile must retain its own configuration.
4. Validate and start from the repository root.
   
   ```sh
   docker compose config --quiet
   docker compose build
   docker compose up -d
   docker compose ps --all
   docker compose logs migrate app backup
   docker compose exec app python -m backend.admin create-platform operator@example.org
   ```
   
   Substitute your address. The migration container must exit successfully. It creates the runtime role and applies forced tenant policies. The database owner password is provided to provisioning and backup containers only. Restrict access to the Docker daemon. Verify the API runtime account lacks DDL, superuser and BYPASSRLS rights. Inspect the [schema notes](../backend/migrations/README.md) before upgrades.
5. Probe /api/v1/health and /api/v1/openapi.json. Use synthetic accounts in two organizations. Repeat login, invite, draft, publish, answer, pause, expiry, release, appeal and certificate checks. Verify email and a complete networked video session. Confirm that a different tenant cannot load IDs, evidence or streams. Read server logs without enabling request bodies or query strings. Check certificate expiry and rotate proxy certificates using the approved operator workflow.
6. Before updates stop new launches, allow active sessions to finish and back up all stores. Stop API writers and run one migration. Test prior snapshots on a staging clone. A rollback requires the matching snapshot, application build and encryption key. Do not downgrade by editing schema_revision.

### Optional integrations

- **Stripe** uses hosted [Checkout subscriptions](https://docs.stripe.com/api/checkout/sessions/create). Set STRIPE_KEY and STRIPE_WEBHOOK_SECRET plus one or more STRIPE_PROFESSIONAL, STRIPE_BUSINESS and STRIPE_ENTERPRISE recurring price IDs. Set the [webhook](https://docs.stripe.com/events/manage-webhook-endpoints) endpoint to /api/v1/webhooks/stripe. Subscribe to checkout.session.completed, invoice.paid, invoice.payment_failed, customer.subscription.updated and customer.subscription.deleted. Preserve the exact body and Stripe-Signature header. Use the provider’s test environment first. Validate discounts, cancellation at period end and invoice metadata on the chosen provider API version.
- **Razorpay** uses a [subscription link](https://razorpay.com/docs/api/payments/subscriptions/create-subscription/) and [cycle-end cancellation](https://razorpay.com/docs/api/payments/subscriptions/cancel-subscription/). Set RAZORPAY_KEY, RAZORPAY_SECRET, RAZORPAY_WEBHOOK_SECRET, RAZORPAY_CYCLES and one or more RAZORPAY_PROFESSIONAL, RAZORPAY_BUSINESS and RAZORPAY_ENTERPRISE plan IDs. Route subscription events to /api/v1/webhooks/razorpay. Preserve the [signature and raw body](https://razorpay.com/docs/webhooks/validate-test/). Check the resulting payment ledger against the provider account. A redirect is never proof of payment.
- **Live video** uses direct WebRTC with same-origin WebSocket signaling. Set STUN_URL, TURN_URL and TURN_SECRET for your own STUN and time-limited credential TURN deployment. Do not embed static relay passwords in the frontend. Test relay-only networks, UDP blocks, interrupted shares and expiry with the actual relay. One supervisor at a time receives candidate streams. Screen sharing requires a separate user gesture after a reload. The two-minute mobile pairing token grants no normal login.
- **Code execution** requires a separately secured, private [Judge0-compatible service](https://ce.judge0.com/). Use a dedicated runner fleet and a private, authenticated HTTPS endpoint. Operator verification must include disabled egress at the host boundary, filesystem isolation, ephemeral clean execution roots, unprivileged sandboxes, no app credentials or mounted databases, compiler isolation, process limits, memory, wall time, output and cleanup tests. Verify SQL support independently. Only then set RUNNER_URL, RUNNER_TOKEN, RUNNER_LANGUAGES as a JSON object mapping approved language names to provider IDs and RUNNER_ISOLATION_VERIFIED=yes. Never point the platform at a public shared endpoint or a process on the app host. The client requests 2 CPU seconds, 5 wall seconds, 256 MiB, 32 processes/threads, 128 KiB files and no network. It truncates displayed streams to 10,000 characters. Runtime isolation and output limits must be independently enforced by the service. Hidden tests run for staff on sealed work. Recommendations require human grading. Slow batches can time out. Failed runs leave the saved source intact.

### Backup procedures

- **Windows** run `.\.venv\Scripts\python.exe -m backend.admin backup-local D:\SecureBackup\exam-001.sqlite` with an existing protected directory and fresh file name. This uses SQLite’s online backup API. Protect the corresponding dev.key separately. For restore, stop the service, copy the snapshot into a fresh private directory as sentinel.db, restore its matching dev.key, set DATA_DIR to that directory and run migrations and verify-audit. Never overwrite an open database.
- **Linux** the backup service runs pg_dump on startup and every 24 hours. It checks archive readability before renaming the temporary file. Store backups on encrypted media and copy encrypted archives off-site. Configure a 35-day lifecycle externally. This script does not delete backups. Alert if the latest successful file is older than 26 hours. The daily schedule may lose a day of changes. Add rehearsed continuous WAL archiving before requiring shorter recovery points.
- **Disaster recovery** stop intake, isolate affected machines and retain diagnostic evidence. Prepare an isolated empty PostgreSQL instance with the matching major version. Use an owner account and a different database name. Verify the archive list. Run `pg_restore --exit-on-error --no-owner --no-acl --dbname=sentinel_restore snapshot.dump`. Reapply migrations and restricted grants to the restored database. Restore EVIDENCE_KEY from escrow, keep external integrations disabled and run `python -m backend.admin verify-audit`. Compare the printed chain heads with independently retained checkpoints. Smoke-test cross-tenant isolation, row counts, last acknowledged revisions, authorization, sample playback and deadline processing. Reapply privacy deletions, revoke stale sessions and reconcile delayed provider events. Resolve interrupted attempts with the institution. Restore traffic only after sign-off. Preserve the old deployment for rollback. No recovery-time promise is implied.
- **Secrets** rotating EVIDENCE_KEY without migration invalidates recordings, second-factor secrets, signed certificates and audit verification. A key rotation requires a tested re-encryption and signature-transition procedure. Keep human access to the key and the data separate. The local profile is for test information only.

### Failure handling and escalation

|Condition|Observed behavior or operational response|
|---|---|
|Network lost|Session-scoped pending answers retry after reconnection. Server time continues. Acknowledged answers are in SQL. Do not close the tab.|
|Refresh or browser crash|Reload the same attempt. Reconnect hardware explicitly. Unacknowledged changes can be lost when the tab or device is destroyed.|
|Screen, microphone or camera interrupted|Technical signal and restoration path. Stop sharing if consent is withdrawn. Staff can pause or arrange an alternative.|
|API restart|Committed state survives. Maintenance reconciles elapsed deadlines on restart. WebRTC reconnects only while sessions remain valid.|
|Recording upload fails|Up to five in-memory attempts with exponential delays. Notify the operator on exhausted retries. Record gaps during review. Do not assume gaps imply misconduct.|
|Deadline or hard close|Seal the latest acknowledged revisions once. Investigate locally retained late drafts through Support. Never recalculate the deadline on the client.|
|Provider or email downtime|Check the provider dashboard and delivery logs. Reissue expired links, reconcile events and suspend new checkouts if necessary. SMTP has no durable retry queue.|
|Possible data breach|Contain access, revoke compromised grants, preserve evidence securely and notify the institution’s incident lead. Follow its jurisdiction-specific response process.|
