# Roadmap

## Release 0.1: backend (this release)

Auth and sessions, profiles and worker profiles, consent and contacts, categories, tasks with offers and job codes, chat, UPI payment records, blind ratings, Karma ledger and Work Passport, public worker card, disputes, flags, admin actions with audit, health checks, scheduled offer expiry, CI, Docker and free deployment.

## Release 0.2: fraud-proofing and smarter matching

Risk engine (impossible travel, mock location, far start, too-fast jobs, amount mismatch, new-account bursts, volume spikes) with risk tiers and automatic hold; nightly collusion-ring detection; matching v2 with confidence-aware quality, reliability and score breakdown; customer reputation shown to workers; community events with rotating QR check-in and capped Karma; push notification and photo upload plug-points.

## Next: apps

- Expo (React Native, TypeScript) app for Android and web from one codebase; iOS later.
- Admin panel as web routes in the same app.
- Shared API types package generated from `/docs/json`.

## Pilot hardening

| Item | Why |
|---|---|
| Realtime chat | Replace polling |
| Selfie check at start of a job (on-device face match) | Stops account sharing, as Uber's Real-Time ID Check does |
| Learned risk weights from reviewed flags | Fewer false alarms once there is labelled data |
| Hindi, Konkani and Marathi copy in the app | Workers' own languages |
| Error tracking (Sentry free) and product analytics (PostHog free) | See problems and drop-offs |
| Shared rate-limit store | When running more than one instance |

## Later

| Item | Prerequisite |
|---|---|
| Razorpay Route gateway payments | Registered business and KYC ([ADR 0004](adr/0004-pilot-payments-upi-reference.md)) |
| Trust API for housing societies | A partner society |
| Consented sharing with a licensed credit partner | Partner agreement ([ADR 0005](adr/0005-karma-is-reputation-not-credit.md)) |
| Subscriptions and brand collaborations | Users |
