# Runbook

## Health

| Check | Expect |
|---|---|
| `GET /health/live` | `200 {"status":"ok","version":"0.1.0"}` |
| `GET /health/ready` | `200 {"status":"ok"}`; `503` means the database is unreachable |

## Common incidents

| Symptom | Likely cause | Action |
|---|---|---|
| All requests fail with 503 or time out after a quiet week | Supabase paused the project | Restore it in the Supabase dashboard; check the cron workflow is running |
| First request takes about a minute | Render free instance was asleep | Expected on the free plan |
| Sign-in fails for everyone with 401 | Wrong `FIREBASE_PROJECT_ID`, or Google keys unreachable | Check the variable and logs for `Could not verify sign-in` |
| Phone OTP not arriving | Firebase SMS quota reached | Use Google sign-in or wait for the daily reset; consider the paid plan |
| Offers never expire | Cron secrets missing or wrong | Run the "Scheduled jobs" workflow manually and read its log |
| A worker reports wrong Karma | Look at `GET /v1/me/karma` events or `karma_events` rows for the user | Correct with `POST /v1/admin/users/:id/karma-adjustments` (audited) |
| Suspected fake jobs | Flags queue `GET /v1/admin/flags` | Freeze Karma, review, suspend if needed |

## Logs

Structured JSON from Pino in the Render log stream. Every line has `reqId`; errors returned to clients carry the same `requestId`. Authorization and cron headers are redacted.

## Secrets rotation

| Secret | How | Side effect |
|---|---|---|
| `JWT_SECRET` | Change in Render, redeploy | Access tokens invalid; apps refresh silently |
| `CRON_SECRET` | Change in Render and in GitHub secrets | None |
| `HASH_PEPPER` | **Do not rotate** without a migration plan | Breaks trust links and live job codes |
| Database password | Rotate in Supabase, update `DATABASE_URL` | Brief downtime during redeploy |
