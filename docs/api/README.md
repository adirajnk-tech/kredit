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
| POST | `/v1/auth/handoff` | no | Website step of app sign-in: Firebase ID token + PKCE `codeChallenge` → one-time `code` (2 minutes) |
| POST | `/v1/auth/handoff/redeem` | no | App step: `code` + `codeVerifier` → KREDIT tokens |
| POST | `/v1/auth/sign-out` | yes | Revoke this session, or all with `everywhere: true` |
| GET | `/v1/categories` | no | Service categories (4 languages) |
| GET | `/v1/me` | yes | My account, worker profile and consents |
| PATCH | `/v1/me` | yes | Update my profile; send `birthYear` with `confirmAdult: true` once (18+ check) |
| GET | `/v1/me/export` | yes | Download a JSON copy of all my data |
| PUT | `/v1/me/emergency-contact` | yes | Set or clear my emergency contact (encrypted) |
| POST | `/v1/me/sos` | yes | SOS: location to the safety team, emergency numbers back |
| GET | `/v1/me/verification` | yes | My trust level, badges, checks, vouches |
| POST | `/v1/me/verification/selfie` | yes | Send a live selfie (photo uploaded with purpose `verification`) |
| POST | `/v1/me/verification/police` | yes | Send a police certificate photo |
| POST/DELETE | `/v1/workers/:id/vouch` | yes | Vouch for a worker, or withdraw it |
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
| GET | `/v1/me/progress` | yes | Level, streak, badges and weekly quests (no point values) |
| POST | `/v1/rides` | verified adult | Offer seats on a trip (`costShareOnly: true` required); the server computes the fuel cost |
| GET | `/v1/rides?fromLat&fromLng&toLat&toLng[&date]` | yes | Rides whose pickup and drop are each within 2.5 km |
| GET | `/v1/rides/mine` | yes | Rides I drive and rides I joined |
| GET | `/v1/rides/:id` | yes | Ride, my seat, riders (driver only), numbers after acceptance, UPI pay link after arrival |
| POST | `/v1/rides/:id/book` | adult | Ask for a seat (`settle: upi\|karma`) |
| POST | `/v1/rides/:id/bookings/:bookingId/accept\|decline` | driver | Answer a seat request |
| POST | `/v1/rides/:id/bookings/:bookingId/cancel` | rider or driver | Cancel a seat |
| POST | `/v1/rides/:id/cancel` | driver | Cancel the ride |
| POST | `/v1/rides/:id/arrived` | rider | Confirm arrival; fixes the share or gives the driver Karma |
| POST | `/v1/skills` | adult | List a skill (money, Karma or either) |
| PATCH | `/v1/skills/:id` | owner | Edit, pause or resume |
| GET | `/v1/skills?lat&lng[&q&exchange]` | yes | Skills within 15 km, plus online ones |
| GET | `/v1/skills/mine` | yes | My listings and sessions (numbers after acceptance) |
| POST | `/v1/skills/:id/request` | adult | Ask to learn (`exchange`, `message`) |
| POST | `/v1/skill-sessions/:id/accept\|decline\|cancel` | yes | Answer or cancel a session |
| POST | `/v1/skill-sessions/:id/complete` | learner | Confirm and rate (`stars`) |
| GET | `/v1/places?lat&lng[&q&kind]` | yes | Places within 15 km with guest and worker scores |
| POST | `/v1/places` | yes | Add a place (returns the existing one if it is a duplicate) |
| GET | `/v1/places/:id` | yes | Place, tag options and recent reviews |
| POST | `/v1/places/:id/reviews` | yes | Rate as `guest` or `worker`; within 300 m counts as a verified visit |
| POST | `/v1/reports` | yes | Report a ride, skill, place, place review or person (`targetType`, `targetId`, `reason`, `details`); 201 new, 200 duplicate |
| POST | `/v1/uploads` | yes | Get a signed URL to upload a task photo (needs storage configured) |
| POST | `/v1/support/tickets` | yes | Ask for help, raise a grievance, or make a data request (access, correction, erasure, consent withdrawal) |
| GET | `/v1/support/tickets` | yes | My requests |
| GET | `/v1/support/tickets/:id` | yes | One request with KREDIT's replies |
| POST | `/v1/support/tickets/:id/messages` | yes | Reply on my request |
| POST | `/internal/jobs/expire-offers` | cron secret | Expire stale offers (every 10 min) |
| POST | `/internal/jobs/detect-collusion` | cron secret | Find collusion rings and reciprocal hiring (nightly) |
| POST | `/internal/jobs/detect-volume-anomalies` | cron secret | Flag unusual job volume spikes (nightly) |

## Admin portal API (`/admin/v1`)

Separate accounts, separate tokens (`staffAuth`), no sign-up. App tokens are always rejected here.
Design: [ADR 0009](../adr/0009-separate-admin-portal.md). Every mutation is audited.

| Method | Path | Permission | Purpose |
|---|---|---|---|
| POST | `/admin/v1/auth/login` | none (rate limited) | Email + password + authenticator code |
| GET | `/admin/v1/invites/:token` | none (rate limited) | Open an invite link (shows the 2FA secret to enrol) |
| POST | `/admin/v1/invites/:token/accept` | none (rate limited) | Set name and password, confirm the code |
| GET | `/admin/v1/me` · POST `/admin/v1/auth/logout` | signed in | Who am I, sign out |
| GET | `/admin/v1/dashboard` | dashboard.read | Pilot numbers |
| GET | `/admin/v1/users?q=` · `/admin/v1/users/:id` | users.read | Search and profile, masked |
| POST | `/admin/v1/users/:id/unmask` | users.unmask | Show phone, email or UPI ID, with a reason |
| GET | `/admin/v1/users/:id/risk` · `/admin/v1/flags` | users.read | Risk and flags |
| POST | `/admin/v1/flags/:id/review` | flags.review | Dismiss or action a flag |
| POST | `/admin/v1/users/:id/karma-freeze` · `/status` | users.moderate | Freeze Karma, suspend |
| POST | `/admin/v1/users/:id/leader` | users.grant_leader | Make or remove a community leader |
| POST | `/admin/v1/users/:id/karma-adjustments` | karma.adjust | Manual Karma correction (owners) |
| GET | `/admin/v1/verifications` | verification.review | Selfie and police checks waiting |
| POST | `/admin/v1/verifications/:id/review` | verification.review | Approve, or send back with a note |
| GET/POST | `/admin/v1/users/:id/verifications` | users.read / verification.review | Level and checks; record an ID seen or a property visited in person |
| GET | `/admin/v1/disputes` | disputes.read | Disputes queue |
| POST | `/admin/v1/disputes/:id/resolve` | disputes.resolve | Resolve a dispute |
| POST | `/admin/v1/events/:id/cancel` | users.moderate | Cancel a community event |
| GET/POST | `/admin/v1/tickets` | tickets.read / tickets.reply | Queue (soonest due first); log a WhatsApp, phone or email request |
| GET | `/admin/v1/tickets/:id` | tickets.read | Ticket with messages and internal notes |
| POST | `/admin/v1/tickets/:id/messages` | tickets.reply (resolve needs tickets.resolve) | Reply, internal note, change status |
| GET | `/admin/v1/team` · POST `/team/invites` · DELETE `/team/invites/:id` | team.manage | Members and invites |
| POST | `/admin/v1/team/:id/role` · `/team/:id/status` | team.manage | Change role, disable |
| POST | `/admin/v1/places/:id/hide` | users.moderate | Hide a place (reason audited) |
| POST | `/admin/v1/skills/:id/hide` | users.moderate | Hide a skill listing (reason audited) |
| GET | `/admin/v1/community` | users.read | 7-day numbers, open reports count, newest rides, skills and places |
| GET | `/admin/v1/reports` | users.moderate | Open reports grouped by target, most reporters first |
| POST | `/admin/v1/reports/resolve` | users.moderate | `remove`, `dismiss` or `actioned` every open report on one target (`note` audited) |
| GET | `/admin/v1/audit` | audit.read | Audit log (owners) |

## A full job with curl

See [local-development.md](../operations/local-development.md#walk-through-a-full-job).
