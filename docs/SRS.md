# ExamSentinel AI • software requirements specification 1.0

This specification incorporates the [full numbered requirements](requirements.md) by reference. Each section number and its ordered bullets form stable acceptance IDs, e.g. 7.1 for subject categories. Requirements describe the intended system. Release evidence lives separately in the verification record. A visible control must perform its documented operation. Unavailable capabilities stay out of the application or report an explicit prerequisite.

## Product boundary and invariants

Institutions schedule versioned assessments for verified members. Applicants may be invited across organizations, with a distinct membership and session in each. The platform operates shared infrastructure, subscriptions and support. The institution decides the purpose, permitted resources, monitoring, accommodations, pass mark and disclosure. A human reviewer decides incidents. There is no inference of character, identity from voice or probability of cheating. Unsupported hardware and connectivity failures go to support.

|IDs|Behavior and acceptance oracle|
|---|---|
|1–4, 33|Anonymous visitors can learn, check compatibility, request contact and register. Keyboard and touch users can follow the same paths. No fictional activity, endorsements or certifications. A request must persist or report failure.|
|5, 23, 27|Every protected operation checks session, membership, resource scope and capability. Verify by repeating calls after logout, privilege withdrawal, changing identifiers and crossing two tenants. Reset challenges expire and cannot be reused.|
|6–7|Create a bank item, revise and approve it, select it in a draft, preview and publish. Revisions must never change an existing assignment. The server rejects missing keys, inconsistent point totals and invalid windows. AI suggestions require separate approval.|
|8–12|Require specific notice and explicit consent before hardware. Recheck eligibility, clock, invitation, permitted devices and readiness at launch. Check permission denial, withdrawal, unavailability and manual alternatives. No hidden monitoring. Optional client and companion are independent trust boundaries.|
|13–15, 20|An assigned supervisor can inspect authorized streams and act with a reason. Signals have a category, timestamp and provenance. Preserve corrections. Human review remains separate from academic grading. Reviewers must be able to replay evidence at an event.|
|16, 29|A candidate can save, revisit and submit. The server serializes writes, persists revisions, rejects stale updates and seals one receipt. Test two tabs, reload, interruption, outage and expiry without relying on a browser clock.|
|17–19|Compare each supported objective type to hand-calculated vectors. Examiner scores must lie within rubric bounds. Execute code only on a separate isolated runner with limits and no egress. Disable execution without a verified runner.|
|21–22|Published results are visible only as authorized. Exports must reconcile with underlying attempts across dates, departments and time zones. Suppress unreleased grades and all hidden tests.|
|24–26, 30|Use provider checkout and verified, replay-resistant webhooks. Reconcile invoices against provider records. Deliver scoped, revocable integration credentials and retry by delivery ID. Persist in-app messages before external delivery.|
|28, 31–32, 34–37|Release only after privacy, recovery, security, accessibility, model and measured capacity gates. Require signed builds, a successful clean install and restore rehearsal. Record environments, failures and outstanding evidence.|

## Decisions and data semantics

- Use UTC instants, half-open availability windows and server elapsed time. The earlier of the individual deadline and closing time wins. Pauses freeze remaining duration within the hard close. Extra time is additive. The first committed launch establishes the timer. Disconnection alone never changes a grade.
- A question's points multiply its fractional credit. For multiple answers with partial credit use max(0, correct selected minus wrong selected) divided by correct count. Entirely wrong attempted responses incur the configured penalty. Empty earns zero. Numeric tolerance is inclusive. Sum unrounded, clamp the overall score at zero, compare against percentage cutoff. Pending manual items block publication.
- A missing denominator yields no rate. Define completion as sealed attempts divided by started attempts. Pass rate uses graded attempts. Technical interruptions count distinct affected attempts. Confirmed incidents count only the latest human dispositions.
- The candidate-facing schema is an allowlist. Hidden answers, rubrics, unreleased scores, proctor-only notes, secrets and private evidence links never flow through the public question serializer.
- Use distinct request, attempt, revision and event identifiers. Authorization is re-evaluated on reads, writes, subscriptions, evidence fetch and export. Standard clients may be modified by candidates. Browser telemetry is advisory.
- Responsive at 360 CSS px and above with keyboard traversal, visible focus, programmatic names, live status and reduced motion. Target [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/). Verify manually with assistive technology before release.
- Capacity gates are 100, 1,000 and 10,000 simultaneous candidates in succession. Proposed service objectives at each gate are p95 answer acknowledgement under one second, under 0.1% failed saves and zero lost acknowledged revisions. Simulate launches, media, autosave and a submission burst together. No achieved throughput is assumed.

## Permission matrix

A dash denies access. Each grant is additionally limited to the active organization and applicable assignment. Deny unspecified actions. The platform administrator is provisioned out of band.

|Resource|Platform|Org admin|Examiner|Proctor|Candidate|Auditor|
|---|---|---|---|---|---|---|
|Plans, feature policy, tenants, health|manage|own plan|—|—|—|—|
|Branding, departments, membership|—|manage|—|—|—|—|
|Bank, draft, version keys|—|manage|manage|—|—|—|
|Schedule, assign, archive|—|manage|author exams|—|—|—|
|Consent, answers|—|—|—|—|own|—|
|Sealed responses, grade|—|manage|grade|—|—|—|
|Release, reports|—|publish and read|read|—|own released|read authorized|
|Live, chat, intervene|—|manage|—|assigned|own chat|—|
|Signals, recordings|—|review|—|assigned review|own disclosure request|read authorized|
|Audit|platform|read|—|—|—|read|
|Support and appeals|platform tickets|resolve|own|own|own|own|

## Delivery order and exit gates

1. Provision organizations, identity, sessions, membership and isolation. Exit on two-tenant tests.
2. Build bank, publication, invitations, timed runner and recovery. Exit on two-browser end-to-end test.
3. Add consent, calibration, browser events and heartbeat. Exit on permission revocation test.
4. Add local inference and deduplication. Exit on stratified model validation and human review tests.
5. Add live media, interventions, evidence and retention. Exit on network disruption, access and deletion tests.
6. Add marking, review, runner and exports. Exit on reference scoring, sandbox isolation and disclosure tests.
7. Add commercial, analytics and integration flows. Exit on provider sandbox reconciliation and retries.
8. Add optional companion and signed clients. Exit on device and recovery matrix.
9. Harden, benchmark, restore, validate accessibility and obtain business acceptance before production.

See [architecture](architecture.md), [API contract](api.md) and [risk register](risk.md).
