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
| `DATA_ENCRYPTION_KEY` | ✔ in production | | ≥ 32 characters; encrypts admin 2FA secrets (AES-256-GCM). Keep it in the password manager. Losing it means every admin must be re-invited. |
| `ADMIN_PORTAL_URL` | | `http://localhost:5174` | Where the admin portal runs; used in invite links and allowed by CORS |
| `ADMIN_BOOTSTRAP_EMAIL` | | | Only for first set-up: while the portal has no owner, each start writes a one-time owner invite link to the server log. Remove it after you sign in. |
| `STAFF_SESSION_HOURS` | | `8` | How long an admin sign-in lasts |
| `RATE_LIMIT_PER_MINUTE` | | `120` | Per-IP request limit |
| `AUTH_RATE_LIMIT_PER_MINUTE` | | `10` | Per-IP limit on sign-in and refresh |
| `PUSH_ENABLED` | | `false` | `true` sends push notifications through Expo; otherwise they are only logged |
| `EXPO_ACCESS_TOKEN` | | | Optional Expo push access token (free) |
| `SUPABASE_URL` | for uploads | | Supabase project URL; enables task photo uploads |
| `SUPABASE_SERVICE_ROLE_KEY` | for uploads | | Server-only key used to sign upload URLs. Never ship it in the app. |
| `STORAGE_BUCKET` | | `kredit-public` | Supabase Storage bucket for task photos |
| `WHATSAPP_TOKEN` | for WhatsApp | | WhatsApp Cloud API access token. With `WHATSAPP_PHONE_NUMBER_ID` set, alerts also go by WhatsApp to people who opted in. Meta charges per template message in India. |
| `WHATSAPP_PHONE_NUMBER_ID` | for WhatsApp | | The sending number's id in Meta's WhatsApp Manager |
| `WHATSAPP_TEMPLATE` | | `kredit_alert` | Approved utility template with two body parameters (title, text) |
| `WHATSAPP_TEMPLATE_LANGUAGE` | | `en` | Template language code |

Website build (GitHub repository **variables**, not secrets): `KREDIT_API_URL` points the web app at the live API; `DONATION_UPI_ID` and optional `DONATION_NAME` show the "Support KREDIT" UPI QR on the landing page.

### Plug in later

Everything below works without these keys, so the pilot can start at ₹0 and add them one by one:

| Feature | Without the key | To turn on |
|---|---|---|
| Phone OTP and Google sign-in | Dev sign-in (`dev:<phone>`) outside production | Create a free Firebase project, set `FIREBASE_PROJECT_ID` |
| Push notifications | Logged only | Set `PUSH_ENABLED=true` (optionally `EXPO_ACCESS_TOKEN`) |
| WhatsApp alerts | Push and in-app only; people can still share via free `wa.me` links | Set `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` (paid per message) |
| Website contribution QR | "Opening soon" | Set repository variable `DONATION_UPI_ID` |
| Task photos | `POST /v1/uploads` answers `uploads_disabled` | Create a public bucket in Supabase Storage, set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` |
| Scheduled jobs | Offers expire only when read | Add repo secrets `KREDIT_API_URL`, `KREDIT_CRON_SECRET` |
| Payment gateway (Razorpay) | Customer pays UPI directly and records the UTR | See [ADR 0004](../adr/0004-pilot-payments-upi-reference.md) and the roadmap |

Generate secrets with `openssl rand -base64 48`.

## App and website build variables

Set these as GitHub repository **variables** (Settings → Secrets and variables → Actions → Variables). The website and APK workflows pass them to the build. None of them is a secret.

| Variable | Used for |
|---|---|
| `KREDIT_API_URL` | The live API address. Without it the app runs in demo mode. Also used by the scheduled jobs. |
| `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_APP_ID` | Real phone and Google sign-in (Firebase console → Project settings → Your apps → Web app). Without them the app uses test sign-in, which the production API refuses. |
| `DONATION_UPI_ID`, `DONATION_NAME` | Optional "Support KREDIT" QR on the website |
