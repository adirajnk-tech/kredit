# Configuration

All settings are environment variables, validated at startup by [`config/env.ts`](../../apps/api/src/config/env.ts). The server refuses to start with a clear list of problems if anything is missing or unsafe. A template is in [`apps/api/.env.example`](../../apps/api/.env.example).

| Variable | Required | Default | Description |
|---|---|---|---|
| `NODE_ENV` | | `development` | `development`, `test` or `production` |
| `HOST` | | `0.0.0.0` | Listen address |
| `PORT` | | `3000` | Listen port (Render sets this) |
| `LOG_LEVEL` | | `info` | `fatal` … `trace` |
| `PUBLIC_BASE_URL` | | `http://localhost:3000` | Public URL of the API, used in share links |
| `CORS_ORIGINS` | | Expo dev URLs | Comma-separated list of allowed browser origins |
| `DATABASE_URL` | ✔ | | Postgres connection string |
| `DATABASE_SSL` | | `false` | `true` for hosted databases |
| `DATABASE_POOL_MAX` | | `5` | Max pool connections (keep low on free tiers) |
| `JWT_SECRET` | ✔ | | ≥ 32 characters; signs access tokens. Rotating it signs everyone out of access tokens (refresh still works). |
| `JWT_ISSUER` | | `kredit-api` | JWT `iss` claim |
| `ACCESS_TOKEN_TTL_SECONDS` | | `900` | Access token lifetime |
| `REFRESH_TOKEN_TTL_DAYS` | | `30` | Refresh token lifetime |
| `HASH_PEPPER` | ✔ | | ≥ 32 characters; keys phone and contact hashes and job codes. **Never change it after launch**: trust links and in-flight job codes would break. Back it up. |
| `FIREBASE_PROJECT_ID` | ✔ in production | | Firebase project whose ID tokens are accepted |
| `AUTH_DEV_LOGIN` | | `false` | `true` accepts `dev:<phone>` tokens. Refused when `NODE_ENV=production`. |
| `CRON_SECRET` | for cron | | ≥ 16 characters; required header value for `/internal/*` |
| `RATE_LIMIT_PER_MINUTE` | | `120` | Per-IP request limit |
| `AUTH_RATE_LIMIT_PER_MINUTE` | | `10` | Per-IP limit on sign-in and refresh |

Generate secrets with `openssl rand -base64 48`.
