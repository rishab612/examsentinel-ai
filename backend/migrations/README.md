# Schema revisions

Run `python -m backend.db` under the schema owner with the target DATABASE_URL. Migration logic lives in [db.py](../db.py) under migrate. The initial install creates all current tables and records the current revision atomically. Existing installations use additive tables and policies only.

|Revision|Tables introduced|
|---|---|
|1|Organizations, identities, challenges, login sessions, audit, leads, questions, exam versions, assignments, attempts, revisions, events, media, tickets and notices|
|2|Hosted subscriptions and delivery ledger|
|3|WebAuthn credentials|

PostgreSQL applies forced row-level policies to Scoped tables. The control-plane tables org, login, challenge and lead are global. Each tenant transaction sets app.org through a transaction-local setting. Keep control-plane access behind application authorization. Do not grant clients SQL access. Schema owners and runtime accounts must differ. A future change to existing columns requires a new migration with explicit DDL. Before migration snapshot the database, rehearse on a clone, stop application writers and use one migration process. Restore the snapshot and previous code for rollback.
