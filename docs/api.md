# API contract • v1

The version prefix is /api/v1. Same-origin HTTPS in deployment. All times represent UTC. JSON objects use snake_case. IDs are opaque strings. Clients use an HttpOnly session cookie and X-CSRF token obtained with the current session. Origin and JSON checks protect unauthenticated writes. A 401 requires sign-in, 403 denies capability, 404 conceals unrelated objects, 409 indicates a stale or invalid transition, 422 rejects malformed input, 429 requires backoff. Errors have a detail field. Never retry irreversible operations blindly. The generated OpenAPI document describes the installed surface.

|Route family|Method and payload|Response and authorization|
|---|---|---|
|health|GET|Storage probe, no personal data|
|contact|POST name, email, purpose, message|Persist sales or demo request|
|auth/register, auth/accept|POST tenant, name, email, password or invitation and password|Pending verification or membership|
|auth/login, auth/verify, auth/reset, auth/logout, me|POST credentials, challenge, reset or logout. GET me|Current identity, tenant, CSRF, session controls|
|members, invitations, settings|GET lists, POST name, role, email, branding or retention|Organization administrators|
|questions, exams|GET directory, POST validated content and scoring|Authors only, preserve immutable published snapshot|
|exams/{id}/publish, duplicate, archive, assign|POST transition or candidate, proctor and extra minutes|Snapshot or assignment ID|
|assignments|GET|Candidate's safe schedule and latest receipt|
|assignments/{id}/start|POST consent and readiness|Revalidate window, role, identity and attempt limit. Return active attempt or resume|
|attempts/{id}|GET|Owner gets safe questions, answer revisions, state, server clock and deadline. Staff views are separately projected|
|attempts/{id}/answers|POST question, value, revision, request ID, review mark|Return committed revision, replay ID is idempotent|
|attempts/{id}/submit|POST empty|One receipt, repeated submission returns same sealed record|
|attempts/{id}/events, messages, action|POST bounded typed event, chat text or intervention with reason|Owner or assigned supervisor according to operation|
|attempts/{id}/media|POST capped authenticated segment, GET scoped bytes|Consent, assignment and expiry checks|
|monitor, events/{id}/review|GET active sessions, POST disposition and comment|Authorized staff only|
|attempts/{id}/grade, release|POST bounded scores and feedback, POST release|Examiner or administrator grades, administrator releases|
|results, reports, analytics|GET structured rows or CSV|Tenant staff or owner after publication|
|tickets, notifications, audit|GET scoped collections, POST request or resolution|Personal, administrator or read-only audit capabilities|
|platform, billing, webhooks|GET usage, POST hosted checkout or signed delivery|Platform control plane or authorized customer. Provider event ID uniquely consumed|
|live/{id}|WebSocket with cookie, checked origin and scoped subscription|Relay only authorized session data. Recheck role and terminal state|

For integrations use separately provisioned tenant-scoped credentials with rotation, minimal scopes, pagination and signed delivery with timestamp and unique delivery ID. Retry transient delivery failures with bounded exponential backoff. Future routes remain absent until backed by a real service.
