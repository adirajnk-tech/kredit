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
| A worker reports wrong Karma | Look at `GET /v1/me/karma` events or `karma_events` rows for the user | Correct from the admin portal: person > Correct Karma (owners, audited) |
| Suspected fake jobs | Admin portal > Risk flags | Freeze Karma, review, suspend if needed |

## SOS alert

A `safety` request with the subject **SOS alert** is due 15 minutes after it opens. The person
already has 112 and their emergency contact on screen.

1. Open it in the admin portal (Support and data requests, sorted by due time). The first message
   has a Google Maps link and the job id.
2. Call the person on WhatsApp or phone (unmask the number with the reason "SOS"). If they do not
   answer twice, call 112 with the location.
3. If a job was involved, freeze the other person's Karma and suspend if there is any sign of harm.
4. Write what happened as an internal note, then resolve.

## Community reports

Admin portal > Community. Work the queue top down: the most-reported items are first.

1. Read the details and open the poster's profile (risk flags, earlier reports in the audit log).
2. Anything unsafe or a money request: **Take down**, then on the profile freeze Karma or suspend
   if it is a pattern. A single honest mistake gets a take-down only.
3. Wrong reports: **Dismiss**. Several dismissed reports from the same reporter suggest
   harassment; look at their profile.
4. Reports about a person: act on their page (suspend, freeze), then **Mark handled**.
5. Aim to clear the queue within a day; the app tells reporters "usually within a day".

## Verification queue

Admin portal > Verification. Approve a selfie only if the face is clear and live (not a photo of
a photo) and matches the profile photo. For a police certificate check the name and that it is
from Goa Police. To send one back, write a kind, specific reason: the worker sees it.
Never type an ID number anywhere: the server refuses it.

## Logs

Structured JSON from Pino in the Render log stream. Every line has `reqId`; errors returned to clients carry the same `requestId`. Authorization and cron headers are redacted.

## Secrets rotation

| Secret | How | Side effect |
|---|---|---|
| `JWT_SECRET` | Change in Render, redeploy | Access tokens invalid; apps refresh silently |
| `CRON_SECRET` | Change in Render and in GitHub secrets | None |
| `HASH_PEPPER` | **Do not rotate** without a migration plan | Breaks trust links and live job codes |
| Database password | Rotate in Supabase, update `DATABASE_URL` | Brief downtime during redeploy |
