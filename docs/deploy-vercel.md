# Vercel deployment with Supabase

Vercel runs the FastAPI app and React bundle under one origin. Supabase provides PostgreSQL. This keeps cookies, passkeys, CSRF checks and the monitoring WebSocket on the same HTTPS origin.

## Deploy

1. Push this repository to a private GitHub repository.
2. In Vercel, choose **Add New → Project**, import the repository, and keep the root directory as `.`.
3. Before deploying, add these Production environment variables:

   - `APP_ENV=production`
   - `DESKTOP_REQUIRED=0` until the Windows/macOS installers are published; set it to `1` afterward to require the desktop client at launch
   - `DATA_DIR=/tmp/examsentinel`
   - `PUBLIC_ORIGIN=https://<your-project>.vercel.app`
   - `MIGRATION_DATABASE_URL`: the Supabase owner PostgreSQL URI
   - `DATABASE_URL`: the Supabase URI using `examsentinel_runtime.<project-ref>` for a shared Session Pooler connection, or `examsentinel_runtime` for a direct connection
   - `DB_APP_USER=examsentinel_runtime`
   - `DB_APP_PASSWORD`: the restricted role password
   - `EVIDENCE_KEY`: a generated Fernet key
   - `SMTP_HOST`, `SMTP_PORT=587`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`

   The build command runs `ops/provision.py` with the owner URL, creates the restricted role grants, migrates the schema, and then builds `web/dist`. The runtime only uses `DATABASE_URL`.

4. Deploy. If the generated production URL differs from `PUBLIC_ORIGIN`, update that variable and redeploy.
5. Verify `https://<your-project>.vercel.app/api/v1/health` returns `database: available` and `local: false`.

Supabase shared Session Pooler usernames must include the project reference after the role name and use port `5432`. Do not use transaction mode because the application sets a tenant-local session variable. Keep all connection strings and SMTP credentials in Vercel environment variables, never in Git.

Vercel’s Python runtime supports ASGI applications and WebSockets, but free/serverless instances can sleep or recycle. Treat this as a test deployment until capacity, evidence retention and email delivery are validated.
