# Threat model and privacy operations

Assets are identity, questions and keys, answer revisions, evidence, service availability, financial ledgers and decision history. Trust boundaries separate public clients, staff, tenant data, browser capture, external providers, execution workers, operators and backups. Assume hostile clients, compromised memberships, connectivity loss and insider misuse. This is a control specification and release checklist.

|Threat|Required controls and negative test|
|---|---|
|Account takeover and enumeration|Adaptive password hashing, verified email, rate limits, second factor, generic challenge responses, short-lived one-use secrets and revocable sessions. Replay an expired invitation in tests.|
|Cross-site writes and script injection|SameSite HttpOnly Secure cookies, explicit origin, CSRF token, CSP, escaped text, safe CSV and no arbitrary HTML. Test omitted token and disallowed origin.|
|Confused tenant or proctor|Bind every query and stream to authenticated tenant and ownership. PostgreSQL runtime must lack superuser and BYPASSRLS rights. Force policies and test as the runtime role. Never trust a supplied tenant header.|
|Early disclosure|Server-only scoring and candidate projections. Inspect every payload including errors, exports and nested versions.|
|Timer or revision race|Database serialization, unique keys, revision checks, authoritative deadline, replay-safe receipt. Test concurrent devices and reordered saves.|
|Media misuse or forged signals|Purpose-bound consent, encrypted private storage, short access, deletion, reviewer audit. Treat client telemetry as untrusted. Restrict kinds, rates and sizes.|
|Malicious attachments, SSRF and execution|Quarantine and scan uploads, no arbitrary server fetch, deny egress by default, isolated ephemeral runner, bounded resources. Keep unverified ingress and execution disabled.|
|Payment replay or fake provider|Provider signatures over exact body, unique delivery, hosted checkout, amount/currency matching and reconciliation.|
|Loss and repudiation|Append-only chained log with external checkpoints, encrypted backups, restore rehearsals, redundancy and alerting. Test expiry during restart.|
|Unfair flagging|No punitive automation. Preserve human comments and overrides, separate technical events, offer appeal and accessibility adjustments. Evaluate error rates on representative consented cohorts.|

References for implementation review include [OWASP sessions](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [PostgreSQL row policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) and [screen sharing permissions](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia).

## Proposed retention schedule

Institutional owners must approve the notice, legal basis, vendor arrangements, transfers, age restrictions, retention and rights handling before enrollment. Obtain jurisdiction-specific review for India and EU deployments. These design defaults make no legal compliance assertion.

|Data and purpose|Proposed window|Access and disposal|
|---|---|---|
|Active authentication|12 hours or logout, one-use challenges up to 30 minutes|Expire and invalidate server session. Keep only digests of secrets|
|Invitation|7 days|Recipient and issuing admin, redeem once|
|Local buffered answers|Through acknowledgement or terminal reconciliation|Session-specific browser storage, clear on completion|
|Camera, screen, audio and verification media|30 days by default, configurable|Assigned reviewers only. Purge encrypted segments, thumbnails and derived material on expiry|
|Exam responses and outcomes|365 days after closure pending institutional policy|Candidate and evaluators. Export then delete or anonymize|
|Integrity metadata, review and audit|365 days subject to dispute holds|Restricted staff. Minimize content and pseudonymize actor references|
|Support and contact|90 days after closure|Assigned support or sales. Erase closed records|
|Backups|35-day rolling target|Encrypted, restricted, reapply deletions after restore|

Record notice version, exact capture channels, retention, timestamp and candidate. Before capture explain screen scope, advise closing private content and provide a human alternative. Never collect keystrokes, clipboard contents, background app inventories or protected-trait predictions. Stop hardware on withdrawal or completion. Route access, correction, deletion, accommodation and appeals to a tracked ticket. Verify requester, scope tenant records, record decision, propagate deletion to stores and notify requester. Escalate disputes and possible breaches to the responsible institution. Document exceptions, review holds and release promptly. Production requires verified enforcement of each lifecycle, external key management and restore testing.
