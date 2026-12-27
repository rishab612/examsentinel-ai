# System design

Target topology. The local profile collapses the web edge and API into one process and uses local persistence. Optional services must pass their own readiness tests.

```mermaid
flowchart LR
  C[Candidate browser] -->|HTTPS| N[Edge / static bundle]
  P[Staff browser] --> N
  N -->|REST and WSS| F[FastAPI role and ownership checks]
  F --> D[(PostgreSQL with tenant RLS)]
  F --> R[(Redis / task delivery)]
  R --> W[Evaluation, notification, retention workers]
  W --> D
  W --> E[SMTP and approved integrations]
  W -->|bounded job| J[Isolated runner network]
  C --> M[Local vision and signal extraction]
  M -->|events| N
  C -->|consented media| S[WebRTC SFU and TURN]
  S -->|subscription| P
  F -->|scoped grants| S
  F --> B[(Private encrypted evidence store)]
  W --> B
  F --> A[Redacted metrics / audit]
  G[Payment providers] -->|signed deliveries| N
```

## Logical entity model

Each dependent record belongs to one organization. Use organization-qualified references, unique version and revision ordinals and unique provider event IDs. Role-specific profiles derive from membership. Version contents are immutable value objects and may be stored as snapshots for reproducible marking.

```mermaid
erDiagram
  ORGANIZATION ||--o{ MEMBERSHIP : contains
  USER ||--o{ MEMBERSHIP : has
  MEMBERSHIP }o--|| ROLE : uses
  ROLE }o--o{ PERMISSION : grants
  MEMBERSHIP ||--o{ SESSION : opens
  ORGANIZATION ||--o{ DEPARTMENT : defines
  ORGANIZATION ||--o{ BANK : owns
  BANK ||--o{ QUESTION : contains
  QUESTION ||--|{ QUESTION_VERSION : revises
  QUESTION_VERSION ||--o{ OPTION : includes
  ORGANIZATION ||--o{ EXAM : owns
  EXAM ||--o{ VERSION : publishes
  VERSION ||--|{ SECTION : comprises
  SECTION }o--o{ QUESTION_VERSION : selects
  VERSION ||--o{ ASSIGNMENT : invites
  MEMBERSHIP ||--o{ ASSIGNMENT : receives
  ASSIGNMENT ||--o{ ATTEMPT : permits
  ATTEMPT ||--|| CONSENT : records
  ATTEMPT ||--o{ IDENTITY_CHECK : requires
  ATTEMPT ||--o{ ANSWER : saves
  ANSWER ||--|{ REVISION : tracks
  ATTEMPT ||--|| MONITOR : opens
  MONITOR ||--o{ EVENT : collects
  EVENT ||--o{ REVIEW : resolves
  MONITOR ||--o{ ACTION : logs
  MONITOR ||--o{ SEGMENT : stores
  SEGMENT }o--|| EVIDENCE : references
  ATTEMPT ||--o| RESULT : yields
  RESULT ||--o{ APPEAL : allows
  RESULT ||--o| CERTIFICATE : grants
  MEMBERSHIP ||--o{ NOTIFICATION : receives
  MEMBERSHIP ||--o{ TICKET : files
  MEMBERSHIP ||--o{ AUDIT : generates
  ORGANIZATION ||--o{ SUBSCRIPTION : buys
  SUBSCRIPTION ||--o{ INVOICE : issues
  INVOICE ||--o{ PAYMENT : records
  ORGANIZATION ||--o{ API_KEY : authorizes
  ORGANIZATION ||--o{ WEBHOOK_DELIVERY : queues
```

## State machines

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Published: validate and snapshot
  Published --> Draft: fork new revision
  Published --> Archived: stop new starts
  Published --> Assigned: invite against snapshot
  Assigned --> Running: eligible + consent + ready
  Running --> Paused: reason recorded
  Paused --> Running: reason recorded
  Paused --> Sealed: close or terminate
  Running --> Sealed: submit / expire / terminate
  Sealed --> Grading
  Grading --> Graded: every item scored
  Graded --> Released: release policy and review gate
  Released --> Appealed
  Appealed --> Resolved: human decision
```

```mermaid
stateDiagram-v2
  [*] --> Notice
  Notice --> Checks: opt in
  Notice --> Support: accommodation
  Checks --> Support: denied or unavailable
  Checks --> Monitoring: ready and start
  Monitoring --> Interrupted: stream or heartbeat lost
  Interrupted --> Monitoring: reconnect and verify
  Monitoring --> Closed: sealed or consent withdrawn
  Interrupted --> Closed: sealed
  Closed --> Review
  Review --> Review: append disposition
  Review --> Retained: human signoff
  Retained --> Purged: retention expiry
```

Code boundaries are backend/ for HTTP, domain rules and persistence, backend/migrations/ for schema changes, backend/tests/ for automated checks, web/src/ for typed application views, web/public/ for bundled assets, ops/ for deployment, qa/ for cross-service evidence, docs/ for specifications and runbooks, and .github/workflows/ for automation.
