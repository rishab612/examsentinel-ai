# Free online deployment with Supabase

This repository is prepared for a low-cost public test deployment:

- **Render** hosts the Dockerized FastAPI and React application.
- **Supabase** provides the hosted PostgreSQL database and its free 1 GB file-storage allowance.

The free tiers are for testing. Render web services sleep when idle and Supabase free projects can pause after inactivity. The application currently stores evidence bytes in the `media` table, so a real proctoring pilot should move recordings to a Supabase Storage bucket before collecting real candidate data.

## Provider setup

1. Create a free Supabase project at [supabase.com](https://supabase.com/). In **Project Settings → Database → Connect**, copy the direct or session-pooler PostgreSQL URI as `MIGRATION_DATABASE_URL`.
2. In the Supabase SQL Editor, create the restricted runtime role. Replace the password with a generated secret and run:

   ```sql
   CREATE ROLE examsentinel_runtime LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD 'REPLACE_WITH_A_LONG_RANDOM_PASSWORD';
   GRANT CONNECT ON DATABASE postgres TO examsentinel_runtime;
   GRANT USAGE ON SCHEMA public TO examsentinel_runtime;
   ```

   The container startup command applies the tables, policies and table grants. The runtime connection string must use `examsentinel_runtime`, not the owner role.
3. Push this repository to a private GitHub repository.
4. In Render, choose **New → Blueprint**, select the repository and apply `render.yaml`.
5. Set the secret environment values in the Render dashboard:

   - `MIGRATION_DATABASE_URL`: Supabase owner URL, used only during deploy.
   - `DATABASE_URL`: a Supabase session-pooler URL using `examsentinel_runtime.<project-ref>` as the username and the role password. Supabase requires the project-ref suffix for custom roles through the shared pooler. Use port `5432` (session mode), not transaction mode, because the app sets a tenant-local session variable.
   - `DB_APP_PASSWORD`: the same runtime role password.
   - `PUBLIC_ORIGIN`: `https://<service-name>.onrender.com`.
   - `EVIDENCE_KEY`: output of `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`.
   - `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`: a STARTTLS-capable transactional email account. The application requires SMTP in production for verification and invite links.

6. Redeploy and check `https://<service-name>.onrender.com/api/v1/health`. It should return `database: available` and `local: false`.

Never commit the connection strings, SMTP password or evidence key. Keep the owner URL separate from the runtime URL.
