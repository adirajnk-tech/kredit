# API guide

A running server documents itself: **Swagger UI at `/docs`**, OpenAPI 3 JSON at **`/docs/json`**. Both are generated from the same Zod schemas that validate requests, so they cannot drift from the code. This page covers the conventions and gives a map.

## Conventions

| Topic | Rule |
|---|---|
| Base path | `/v1`. Breaking changes go to `/v2`; additive changes (new fields, new endpoints) stay in `/v1`. Clients must ignore unknown fields. |
| Format | JSON in and out, UTF-8. Field names are `camelCase`. |
| Auth | `Authorization: Bearer <accessToken>`. Get tokens from `POST /v1/auth/sign-in`; renew with `POST /v1/auth/refresh` before `accessTokenExpiresIn` seconds pass. |
| Money | Integer **paise**. ₹800 is `80000`. |
| Time | ISO 8601 strings in UTC (`2026-12-21T06:00:00.000Z`). Display in India time on the client. |
| Location | `{ "lat": 15.49, "lng": 73.82 }`, limited to India's bounding box. |
| IDs | UUID strings. |
| Lists | `{ "items": [...] }`. Task lists add `nextCursor`: pass it as `before` for the next page. |
| Errors | RFC 9457 problem documents, see below. |
| Request id | Send `x-request-id` to correlate logs; every error echoes `requestId`. |
| Rate limits | 120 requests/minute per IP by default; sign-in and refresh 10/minute. `429` when exceeded. |

### Errors

```json
{
  "type": "https://kredit.app/problems/business-rule-violation",
  "title": "BUSINESS_RULE_VIOLATION",
  "status": 422,
  "code": "BUSINESS_RULE_VIOLATION",
  "detail": "That code is not right",
  "details": { "rule": "wrong_code" },
  "requestId": "0b7c…"
}
```

| Status | `code` | Meaning for the app |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Fix the input; `details.issues` lists fields |
| 401 | `UNAUTHENTICATED` | Refresh the token or sign in again |
| 403 | `FORBIDDEN` | The user may not do this |
| 404 | `NOT_FOUND` | Missing, or not visible to this user |
| 409 | `CONFLICT` | Duplicate (UPI ID taken, UTR reused, already rated) |
| 422 | `BUSINESS_RULE_VIOLATION` | A rule blocked it; `details.rule` is a stable machine name for translated messages |
| 429 | `RATE_LIMITED` | Wait and retry |
| 500 | `INTERNAL_ERROR` | Retry later; report `requestId` |

Stable `details.rule` values: `task_state`, `offer_closed`, `offer_limit`, `worker_not_eligible`, `wrong_code`, `too_early`, `payment_state`, `no_upi`, `profile_incomplete`, `not_a_worker`, `worker_profile_incomplete`, `consent_required`, `dispute_window`, `payment_missing`, `account_inactive`, `chat_closed`, `uploads_disabled`, `event_full`, `event_closed`, `leader_cannot_join`, `not_joined`, `outside_event_time`, `too_far`, `not_checked_in`, `already_checked_in`.

### Device location

`PUT /v1/me/availability`, `POST /v1/me/location`, task start/complete and event check-in accept an optional `deviceLocation`: `{ "lat", "lng", "accuracyM", "mocked" }`. The app sends what the phone reports; the server never blocks on it alone but feeds it to the [risk engine](../product/fraud-and-risk.md) (impossible travel, mock location, starting far from the task).

## Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health/live` | no | Process is up |
| GET | `/health/ready` | no | Database is reachable |
| POST | `/v1/auth/sign-in` | no | Exchange a Firebase ID token for KREDIT tokens |
| POST | `/v1/auth/refresh` | no | Rotate a refresh token |
| POST | `/v1/auth/sign-out` | yes | Revoke this session, or all with `everywhere: true` |
| GET | `/v1/categories` | no | Service categories (4 languages) |
| GET | `/v1/me` | yes | My account, worker profile and consents |
| PATCH | `/v1/me` | yes | Update my profile |
| DELETE | `/v1/me` | yes | Delete my account and personal data |
| PUT | `/v1/me/worker-profile` | yes | Create or update my worker profile |
| PUT | `/v1/me/availability` | yes | Go available or unavailable |
| POST | `/v1/me/location` | yes | Update my location while available (worker) |
| POST | `/v1/me/consents` | yes | Grant or withdraw a consent |
| PUT | `/v1/me/contacts` | yes | Replace my contacts for trust links |
| GET | `/v1/me/karma` | yes | My 30-day Karma with events |
| GET | `/v1/me/passport` | yes | My Work Passport |
| POST | `/v1/tasks` | yes | Post a task |
| GET | `/v1/tasks?as=customer\|worker&status=a,b&limit=&before=` | yes | My tasks |
| GET | `/v1/tasks/:id` | yes | Task, offers visible to me, payment |
| GET | `/v1/tasks/:id/suggested-workers` | yes | Ranked workers (customer) |
| POST | `/v1/tasks/:id/offers` | yes | Offer to 1–3 workers (customer) |
| POST | `/v1/tasks/:id/cancel` | yes | Cancel before work starts (customer) |
| GET | `/v1/tasks/:id/codes` | yes | Start and finish codes (customer) |
| POST | `/v1/tasks/:id/start` | yes | Start with code and GPS (worker) |
| POST | `/v1/tasks/:id/complete` | yes | Finish with code (worker) |
| POST | `/v1/tasks/:id/no-show` | yes | Report no-show (customer) |
| GET | `/v1/tasks/:id/messages?after=` | yes | Chat messages |
| POST | `/v1/tasks/:id/messages` | yes | Send a chat message |
| GET | `/v1/offers` | yes | My open offers (worker) |
| POST | `/v1/offers/:id/accept` | yes | Accept an offer |
| POST | `/v1/offers/:id/decline` | yes | Decline an offer |
| GET | `/v1/tasks/:id/payment-instructions` | yes | Worker UPI ID and `upi://pay` link (customer) |
| POST | `/v1/tasks/:id/payment` | yes | Record amount and UTR (customer) |
| POST | `/v1/tasks/:id/payment/confirm` | yes | Confirm received or not (worker) |
| POST | `/v1/tasks/:id/ratings` | yes | Rate the other side |
| GET | `/v1/tasks/:id/ratings` | yes | Ratings on my task (blind until revealed) |
| POST | `/v1/tasks/:id/disputes` | yes | Raise a dispute |
| GET | `/v1/public/workers/:id` | no | Public Karma card |
| POST | `/v1/events` | leader/admin | Create a community event (clean-up, drive) |
| GET | `/v1/events?near=lat,lng` | yes | Upcoming events |
| GET | `/v1/events/mine` | yes | Events I lead or joined |
| GET | `/v1/events/:id` | yes | Event detail and my attendance |
| POST | `/v1/events/:id/join` | yes | Join (capacity limited) |
| POST | `/v1/events/:id/leave` | yes | Leave before it starts |
| GET | `/v1/events/:id/codes` | leader | Rotating check-in and check-out QR codes (60 s) |
| POST | `/v1/events/:id/check-in` | yes | Scan a code with GPS (`direction: in\|out`) |
| POST | `/v1/events/:id/complete` | leader | Close the event and award Karma |
| POST | `/v1/events/:id/cancel` | leader | Cancel the event |
| POST | `/v1/uploads` | yes | Get a signed URL to upload a task photo (needs storage configured) |
| GET | `/v1/admin/flags` | admin | Flags queue |
| POST | `/v1/admin/flags/:id/review` | admin | Dismiss or action a flag |
| GET | `/v1/admin/disputes` | admin | Disputes queue |
| POST | `/v1/admin/disputes/:id/resolve` | admin | Resolve a dispute |
| POST | `/v1/admin/users/:id/karma-freeze` | admin | Freeze or unfreeze Karma |
| POST | `/v1/admin/users/:id/status` | admin | Suspend or reactivate |
| POST | `/v1/admin/users/:id/roles` | admin | Grant a role |
| POST | `/v1/admin/users/:id/karma-adjustments` | admin | Manual Karma correction |
| GET | `/v1/admin/users/:id/risk` | admin | Risk tier, open flags and recent location trail |
| POST | `/internal/jobs/expire-offers` | cron secret | Expire stale offers (every 10 min) |
| POST | `/internal/jobs/detect-collusion` | cron secret | Find collusion rings and reciprocal hiring (nightly) |
| POST | `/internal/jobs/detect-volume-anomalies` | cron secret | Flag unusual job volume spikes (nightly) |

## A full job with curl

See [local-development.md](../operations/local-development.md#walk-through-a-full-job).
