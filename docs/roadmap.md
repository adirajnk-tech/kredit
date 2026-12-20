# Roadmap

## Release 0.1: backend (this release)

Auth and sessions, profiles and worker profiles, consent and contacts, categories, tasks with offers and job codes, chat, UPI payment records, blind ratings, Karma ledger and Work Passport, public worker card, disputes, flags, admin actions with audit, health checks, scheduled offer expiry, CI, Docker and free deployment.

## Next: apps

- Expo (React Native, TypeScript) app for Android and web from one codebase; iOS later.
- Admin panel as web routes in the same app.
- Shared API types package generated from `/docs/json`.

## Pilot hardening

| Item | Why |
|---|---|
| Push notifications for offers (Expo push, `devices.push_token`) | Workers respond in minutes, not hours |
| Photo uploads for tasks and profiles (Supabase Storage free tier) | Trust and clarity |
| Realtime chat | Replace polling |
| Nightly ring detection job | Catch groups that only rate each other |
| Customer reputation in matching | Workers deserve safe, fair customers |
| Hindi, Konkani and Marathi copy in the app | Workers' own languages |
| Error tracking (Sentry free) and product analytics (PostHog free) | See problems and drop-offs |
| Shared rate-limit store | When running more than one instance |

## Later

| Item | Prerequisite |
|---|---|
| Razorpay Route gateway payments | Registered business and KYC ([ADR 0004](adr/0004-pilot-payments-upi-reference.md)) |
| Community events with QR check-in and capped event Karma | Pilot traction |
| Trust API for housing societies | A partner society |
| Consented sharing with a licensed credit partner | Partner agreement ([ADR 0005](adr/0005-karma-is-reputation-not-credit.md)) |
| Subscriptions and brand collaborations | Users |
