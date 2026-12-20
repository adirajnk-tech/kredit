# Deployment (₹0 pilot)

```mermaid
flowchart LR
    GH["GitHub main branch"] -->|auto deploy| R["Render web service<br/>Docker, free"]
    R -->|"TLS, pooled connection"| S[("Supabase Postgres<br/>Mumbai, free")]
    A["GitHub Actions cron<br/>every 10 min"] -->|x-cron-secret| R
    F["Firebase Auth"] -.->|ID tokens| R
```

On every start the container applies pending migrations and refreshes categories, then serves traffic. Both steps are idempotent.

## Free-tier limits to plan around

| Service | Limit | Effect | Mitigation |
|---|---|---|---|
| Render free web service | Spins down after 15 minutes without traffic, about 1 minute to wake; 750 instance hours a month | First request after idle is slow | The 10-minute cron keeps it mostly awake during the day; upgrade to a paid instance when users notice |
| Supabase free | 500 MB database; project pauses after about a week without activity | Pause takes the API down | The cron touches the database every 10 minutes |
| Firebase phone auth | Small free daily SMS quota on the no-cost plan | Phone OTP may run out | Google sign-in for customers; test numbers for demos |
| GitHub Actions | Free for public repositories | | Private repo has a monthly free quota |

Free-tier terms change: check [Render free](https://render.com/docs/free), [Supabase pricing](https://supabase.com/pricing) and [Firebase pricing](https://firebase.google.com/pricing) before launch.

## One-time setup

### 1. Database (Supabase)

1. Create a project in region **South Asia (Mumbai)**.
2. Project Settings → Database → Connection string → **Session pooler** URI (IPv4 compatible). Use it as `DATABASE_URL`, with `DATABASE_SSL=true`.

### 2. Sign-in (Firebase)

1. Create a Firebase project; enable **Phone** and **Google** sign-in providers.
2. Note the **project ID**; it becomes `FIREBASE_PROJECT_ID`. The API needs no service account: it verifies tokens with Google's public keys.

### 3. API (Render)

1. New → **Blueprint** → select this repository. Render reads [`render.yaml`](../../render.yaml).
2. Fill the variables marked `sync: false`: `DATABASE_URL`, `PUBLIC_BASE_URL` (the `onrender.com` URL), `CORS_ORIGINS`, `FIREBASE_PROJECT_ID`, `HASH_PEPPER` (generate with `openssl rand -base64 48` and store it in a password manager).
3. Deploy. Check `https://<service>.onrender.com/health/ready` and `/docs`.

### 4. Scheduled jobs (GitHub)

Repository Settings → Secrets and variables → Actions:

- `KREDIT_API_URL` = `https://<service>.onrender.com`
- `KREDIT_CRON_SECRET` = the `CRON_SECRET` value Render generated

The [scheduled workflow](../../.github/workflows/scheduled-jobs.yml) skips quietly until both exist.

### 5. First admin

Sign in once through the app (or with a Firebase test phone number), then in the Supabase SQL editor:

```sql
update users set roles = array_append(roles, 'admin') where phone_e164 = '+91XXXXXXXXXX';
```

Further admins can be granted with `POST /v1/admin/users/:id/roles`.

## Releases

- Every merge to `main` deploys automatically after CI passes on the pull request.
- Database migrations must be backwards compatible with the previous release (add columns before using them; drop in a later release), because the old instance serves traffic until the new one is healthy.
- Roll back from the Render dashboard (redeploy the previous commit). Migrations are not rolled back automatically: write a new forward migration.

## Moving off free tiers

Everything is standard Docker and Postgres. Any container host (Fly.io, Railway, Google Cloud Run, AWS App Runner) and any Postgres (Neon, RDS, Cloud SQL) work by changing environment variables only.
