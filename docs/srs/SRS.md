# KREDIT Software Requirements Specification

| | |
|---|---|
| Document | Software Requirements Specification (SRS) |
| Product | KREDIT backend, release 0.6 (pilot) |
| Structure | Based on ISO/IEC/IEEE 29148:2018 |
| Status | Baseline for the pilot. Changes go through pull requests. |
| Last updated | 2026-12-20 |

## Contents

1. [Introduction](#1-introduction)
2. [Overall description](#2-overall-description)
3. [Functional requirements](#3-functional-requirements)
4. [Non-functional requirements](#4-non-functional-requirements)
5. [External interfaces](#5-external-interfaces)
6. [Data requirements](#6-data-requirements)
7. [Constraints and compliance](#7-constraints-and-compliance)
8. [Out of scope for release 0.2](#8-out-of-scope-for-release-02)
9. [Traceability](#9-traceability)
10. [Open questions](#10-open-questions)

---

## 1. Introduction

### 1.1 Purpose

This document states what the KREDIT backend must do and how well it must do it. It is the reference for engineers building the API and the apps, for testers writing acceptance tests, and for the founder checking that the product matches the plan. Each requirement has an ID (for example `FR-JOB-04`) used in code reviews, tests and issues.

### 1.2 Scope

KREDIT is a trust and reputation platform for India's informal workforce. Customers post local service jobs, find nearby workers ranked by reputation, and pay them directly by UPI. Every verified paid job builds the worker's **Karma** (a 30-day reputation score) and **Work Passport** (a permanent job history).

Release 0.2 is the backend API for a free pilot in North Goa, with a smaller cohort in Pune. The mobile and web apps are a later release and consume this API.

### 1.3 Definitions

| Term | Definition |
|---|---|
| Customer | A person who posts a task and pays for it |
| Worker | A person who performs tasks; has a worker profile |
| Admin | KREDIT staff who review disputes and fraud flags |
| Leader | Community leader who runs events (clean-ups, drives) and checks people in with rotating QR codes |
| Task | A job posted by a customer |
| Offer | A task sent to one worker, valid for 15 minutes |
| Karma | Score 0 to 1,000 computed from the last 30 days of ledger events |
| Karma event | One append-only ledger row that adds or removes points, with its reason |
| Work Passport | Lifetime statistics of a worker's confirmed paid jobs |
| Trust link | A worker was paid and rated 4★ or more by someone in the customer's contacts |
| Job code | 4-digit start or finish code that the customer reads to the worker |
| UTR | 12-digit UPI transaction reference |
| Paise | Integer money unit; ₹1 = 100 paise |

### 1.4 References

- Product plan: "KREDIT: One-week MVP build plan" (project document, 2026-12-20)
- Research: competitor, India rules and zero-cost hosting notes (project document, 2026-12-20)
- Digital Personal Data Protection Act, 2023, and DPDP Rules, 2025
- Credit Information Companies (Regulation) Act, 2005
- RFC 9457 (Problem Details for HTTP APIs), RFC 7519 (JSON Web Token)
- Firebase: verifying ID tokens with a third-party JWT library

---

## 2. Overall description

### 2.1 Product perspective

```mermaid
flowchart LR
    Apps["KREDIT apps<br/>(Android, web, admin)"] -->|HTTPS JSON| API["KREDIT API"]
    API --> DB[("PostgreSQL")]
    Apps --> FB["Firebase Auth"]
    API -->|verify ID tokens| FB
    Apps -.->|upi:// intent| UPI["UPI apps"]
    Cron["GitHub Actions cron"] --> API
```

The backend is a single service with a versioned REST API. It never moves money: in the pilot the customer pays the worker directly through any UPI app, and the backend records and verifies the payment socially (reference number plus worker confirmation).

### 2.2 User classes

| Class | Description | Key needs |
|---|---|---|
| Worker | Often a first-generation smartphone user; Hindi, Konkani, Marathi or English; Android | Simple onboarding, fair visibility, quick and certain payment, portable reputation |
| Customer | Households, villa and homestay owners, housing societies | Reliable workers nearby, proof of quality, safety |
| Admin | KREDIT operations team | Clear queues, explainable Karma, auditable actions |
| Public viewer | Anyone with a worker's shared link | Trustworthy summary without private data |

### 2.3 Operating environment

- Server: Node.js 22 in a Docker container on a free host (Render), PostgreSQL 16 (Supabase, Mumbai region).
- Clients: any HTTPS client. Primary client will be an Expo app on Android and web.

### 2.4 Design constraints

- **C-1** Zero running cost during the pilot (free tiers only).
- **C-2** No storage of Aadhaar or other government identity numbers.
- **C-3** Karma must not be presented as a credit score.
- **C-4** No ride or passenger transport categories.
- **C-5** Personal data stays in India-region hosting where the provider allows it.

### 2.5 Assumptions and dependencies

- **A-1** Firebase Auth issues ID tokens for phone OTP and Google sign-in.
- **A-2** Customers can pay by UPI and can read the UTR from their UPI app.
- **A-3** Pilot volume is under 1,000 users and 200 tasks a day.

---

## 3. Functional requirements

Priority: **M** = must, **S** = should, **C** = could. Status ✅ = implemented and tested (0.1 unless marked 0.2).

### 3.1 Identity and sessions (`identity` module)

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-AUTH-01 | The system shall accept a Firebase ID token, verify its signature, issuer, audience and expiry, and sign the person in. | M | ✅ |
| FR-AUTH-02 | On first sign-in the system shall create an account with the verified phone number or email, and the `customer` role. | M | ✅ |
| FR-AUTH-03 | The system shall issue a short-lived access token (default 15 minutes) and a refresh token (default 30 days). | M | ✅ |
| FR-AUTH-04 | Refresh tokens shall be stored only as hashes and rotate on every use. | M | ✅ |
| FR-AUTH-05 | Presenting an already-used refresh token shall revoke every session in its family. | M | ✅ |
| FR-AUTH-06 | A user shall be able to sign out of one session or of all sessions. | M | ✅ |
| FR-AUTH-07 | The system shall record a hashed device fingerprint at sign-in for fraud checks. | M | ✅ |
| FR-AUTH-08 | A development sign-in (`dev:<phone>`) shall exist for local use and shall be impossible to enable in production. | M | ✅ |
| FR-AUTH-09 | Suspended or deleted accounts shall not be able to sign in or refresh. | M | ✅ |
| FR-AUTH-10 | The Android and iPhone apps shall sign in through KREDIT's website: the website exchanges a Firebase ID token and the app's PKCE challenge for a one-time code valid 2 minutes, sent back only to the `kredit://` scheme; only the app holding the verifier can redeem it, once. (release 0.6, [ADR 0010](../adr/0010-app-sign-in-through-website.md)) | M | ✅ |
| FR-AUTH-11 | The web app shall offer phone (SMS code with invisible reCAPTCHA) and Google sign-in through Firebase when the Firebase build variables are set, and test sign-in otherwise. (release 0.6) | M | ✅ |

### 3.2 Profiles, consent and contacts (`users` module)

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-USR-01 | A user shall view and update name, photo URL, language (en, hi, kok, mr), area and home location. | M | ✅ |
| FR-USR-02 | A user shall create a worker profile with skills (valid categories, up to 10), service radius (1 to 50 km), location, UPI ID and experience, which adds the `worker` role. | M | ✅ |
| FR-USR-03 | A UPI ID shall belong to at most one worker. | M | ✅ |
| FR-USR-04 | A worker shall only go available once skills, location and UPI ID are set. | M | ✅ |
| FR-USR-05 | The system shall record every consent grant and withdrawal (terms, privacy, contacts, location) with a version and time. | M | ✅ |
| FR-USR-06 | With contacts consent, a user shall upload up to 5,000 phone numbers; the system shall store only keyed hashes of valid Indian mobile numbers. | M | ✅ |
| FR-USR-07 | Withdrawing contacts consent shall delete the stored hashes immediately. | M | ✅ |
| FR-USR-08 | A user shall delete their account; the system shall erase personal data, revoke sessions and keep a pseudonymous id on ledgers. | M | ✅ |
| FR-USR-09 | A user shall give a birth year and confirm they are 18 or older before posting a job, creating a worker profile or accepting an offer. | M | ✅ |
| FR-USR-10 | A user shall download a JSON copy of all data KREDIT holds about them. | M | ✅ |
| FR-USR-11 | A user shall save one emergency contact; the number shall be encrypted at rest and shown only to that user. | M | ✅ |
| FR-USR-12 | Accounts unused for three years shall be warned, then erased 30 days later unless the person signs in. | S | ✅ |
| FR-USR-13 | WhatsApp alerts shall be a separate, optional consent. | S | ✅ |

### 3.3 Catalog (`catalog` module)

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-CAT-01 | The system shall list active service categories with names in English, Hindi, Konkani and Marathi. | M | ✅ |
| FR-CAT-02 | The pilot catalog shall contain about 25 home and villa service categories and no ride categories. | M | ✅ |

### 3.4 Tasks, offers and job execution (`jobs`, `matching` modules)

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-JOB-01 | A customer shall post a task with category, title, description, location, address, budget (₹50 to ₹1,00,000) and time (up to 30 days ahead). | M | ✅ |
| FR-JOB-02 | The system shall suggest available workers within their own radius (and at most 10 km) who have the task's skill, ranked by the matching formula (v2: Karma, quality as an upper confidence bound of the 4–5★ share, reliability, trust link, freshness, nearness), and return each worker's score breakdown. | M | ✅ 0.2 |
| FR-JOB-03 | Suspended, deleted, Karma-frozen or risk-hold workers shall not be suggested; workers on risk watch shall be ranked lower. | M | ✅ 0.2 |
| FR-JOB-04 | One of the top 5 suggestions shall be reserved for a new worker (fewer than 5 paid jobs) when one is eligible. | S | ✅ |
| FR-JOB-05 | A customer shall offer the task to up to 3 eligible workers at a time; offers expire after 15 minutes. | M | ✅ |
| FR-JOB-06 | Before accepting, a worker shall see only an approximate task location (about 1 km). | M | ✅ |
| FR-JOB-07 | The first worker to accept shall be assigned; other pending offers shall close. Two workers can never both be assigned. | M | ✅ |
| FR-JOB-08 | When all offers are declined or expire, the task shall return to `open`. | M | ✅ |
| FR-JOB-09 | The customer shall cancel a task before work starts. | M | ✅ |
| FR-JOB-10 | The customer shall see a 4-digit start code after assignment and a finish code after start; the worker shall never see them. | M | ✅ |
| FR-JOB-11 | The worker shall start with the start code and optional GPS, and complete with the finish code. | M | ✅ |
| FR-JOB-12 | After 5 wrong codes the task shall refuse further attempts. | M | ✅ |
| FR-JOB-13 | The customer shall report a no-show from 30 minutes after the scheduled time; the worker loses Karma and the task reopens. | M | ✅ |
| FR-JOB-14 | Customer and assigned worker shall exchange text messages per task without sharing phone numbers. | S | ✅ (polling) |
| FR-JOB-16 | A worker shall see a customer's reputation (Bayesian average of worker ratings) on each offer. | S | ✅ 0.2 |
| FR-JOB-17 | A task may carry up to 6 photos, accepted only from KREDIT's own storage. | S | ✅ 0.2 |
| FR-JOB-15 | Task status changes shall follow the state machine in [task-lifecycle.md](../product/task-lifecycle.md). | M | ✅ |

### 3.5 Payments (`payments` module)

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-PAY-01 | After completion the customer shall get the worker's UPI ID and a standard `upi://pay` link. | M | ✅ |
| FR-PAY-02 | The customer shall record the amount and the 12-digit UTR; a UTR can be used only once. | M | ✅ |
| FR-PAY-03 | The worker shall confirm receipt, which marks the task `paid`. | M | ✅ |
| FR-PAY-04 | If the worker reports non-receipt, the system shall open a `payment_not_received` dispute. | M | ✅ |
| FR-PAY-05 | Payment code shall sit behind a provider-neutral model so a gateway can be added. | S | ✅ (`method` column) |

### 3.6 Ratings (`ratings` module)

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-RAT-01 | After payment, each side shall rate the other once with 1 to 5 stars, allowed tags and an optional comment. | M | ✅ |
| FR-RAT-02 | A rating shall stay hidden from the other side until both have rated or 48 hours pass. | M | ✅ |
| FR-RAT-03 | When both have rated, the task shall close. | M | ✅ |

### 3.7 Karma and Work Passport (`karma` module)

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-KAR-01 | Karma shall change only through append-only ledger events with a source, weights and a reason. | M | ✅ |
| FR-KAR-02 | A job shall earn points only when its payment is confirmed and the customer rates it, using the formula in [karma.md](../product/karma.md). | M | ✅ |
| FR-KAR-03 | The 30-day score shall apply linear age decay and be clamped to 0..1,000, with bands New, Rising, Trusted, Top. | M | ✅ |
| FR-KAR-04 | Jobs under ₹100 shall earn 0; the 2nd job for a pair in 30 days earns half and the 3rd onward 0. | M | ✅ |
| FR-KAR-05 | Shared device or shared UPI between customer and worker shall earn 0 and raise a flag on both accounts. | M | ✅ |
| FR-KAR-06 | A worker shall earn Karma from at most 8 jobs per day (India time). | M | ✅ |
| FR-KAR-07 | On-time arrival with presence proof shall add 5; no-show shall subtract 15; a lost dispute shall subtract 25. | M | ✅ |
| FR-KAR-08 | A user shall see their score with every contributing event. | M | ✅ |
| FR-KAR-09 | A user shall see their Work Passport: lifetime paid jobs, earnings, categories, average rating, member since. | M | ✅ |
| FR-KAR-10 | Anyone shall view a worker's public card without signing in; it shall exclude phone, UPI ID, earnings and exact location. | M | ✅ |

### 3.8 Trust and safety, administration (`trust-safety` module)

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-ADM-01 | A party shall raise a dispute within 48 hours of completion; the task becomes `disputed`. | M | ✅ |
| FR-ADM-02 | An admin shall resolve a dispute with an outcome and the next task state; the party at fault loses Karma. | M | ✅ |
| FR-ADM-03 | An admin shall list and review flags, freeze or unfreeze Karma, suspend or reactivate users, grant roles and make manual Karma adjustments. | M | ✅ |
| FR-ADM-04 | Every admin action shall be written to the audit log with actor, target and details. | M | ✅ |
| FR-ADM-05 | Admin endpoints shall accept only admin portal sessions, never app tokens (ADR 0009). | M | ✅ |
| FR-ADM-06 | There shall be no admin sign-up. Accounts are created only from a one-time invite (24 hours) from an owner, or the first owner from the command line. | M | ✅ |
| FR-ADM-07 | Every admin sign-in shall need a password and a TOTP code; codes cannot be reused; five failures lock the account for 15 minutes. | M | ✅ |
| FR-ADM-08 | Staff roles (owner, ops, support, viewer) shall limit what each member can see and do. | M | ✅ |
| FR-ADM-09 | Phone, email and UPI ID shall be masked in admin views; showing one in full needs a reason and is audited. | M | ✅ |
| FR-ADM-10 | The admin dashboard shall show active workers and hosts, paid jobs, money recorded, repeat hire rate, open flags, disputes and tickets. | S | ✅ |
| FR-SUP-01 | A user shall raise help, safety, grievance and DPDP data requests in the app; each gets a reference and a due date (safety 1 day, help 3 days, grievance and data requests 30 days). | M | ✅ |
| FR-SUP-02 | Staff shall log WhatsApp, phone and email requests in the same queue, reply, add internal notes the user never sees, and resolve. | M | ✅ |
| FR-SAF-01 | A party to an active job, or any user from Me, shall press SOS; the system shall record the location, open a safety request due in 15 minutes (repeat presses within 30 minutes join the same request) and return emergency numbers (112, 108, 1091) and a ready message for the emergency contact. | M | ✅ |
| FR-SAF-02 | Chat messages that ask for an advance fee, deposit, OTP or PIN shall be delivered with a warning for the reader, and the sender shall get a `scam_language` flag. | M | ✅ |
| FR-VER-01 | A worker without any verification shall be able to take 3 jobs; the fourth acceptance shall be refused with `verification_required`. | M | ✅ |
| FR-VER-02 | A worker shall send a live selfie or a police verification certificate photo; staff shall approve it, or send it back with a reason the worker sees. | M | ✅ |
| FR-VER-03 | Staff shall record that they saw a government ID (or visited a host property) in person; the system shall refuse notes that contain an Aadhaar, PAN or voter ID number. | M | ✅ |
| FR-VER-04 | A worker with at least 100 Karma and 3 paid jobs shall vouch for up to 5 others (not themselves, not accounts on their own phone); three vouches count as a verification; if a vouched worker is suspended each voucher loses 15 Karma. | S | ✅ |
| FR-VER-05 | Verification badges shall show on the public Karma card and in suggested workers. | S | ✅ |

### 3.8a Community: rides, skills, places, progress (release 0.5)

Design and every limit in [community.md](../product/community.md).

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-RIDE-01 | Only an adult with at least one verification badge shall offer a ride, and only after confirming `costShareOnly`; a driver shall offer at most 4 rides per IST day. | M | ✅ |
| FR-RIDE-02 | The system, not the driver, shall compute the fuel cost from route distance, clamped mileage and clamped petrol price, and split it equally between riders and driver, rounded up to a rupee. | M | ✅ |
| FR-RIDE-03 | Riders shall find rides whose pickup and drop are each within 2.5 km of theirs, and choose per seat to settle by UPI share or as a free Karma ride. | M | ✅ |
| FR-RIDE-04 | When a rider confirms arrival, the share shall be fixed; a UPI rider shall get a payment link to the driver's UPI; a Karma ride shall give the driver capped Karma unless both accounts share a device. | M | ✅ |
| FR-RIDE-05 | Phone numbers shall be visible only between the driver and riders whose seats were accepted. | M | ✅ |
| FR-SKL-01 | A person shall list up to 5 skills for money, Karma or either; listings mentioning fees or advance payments shall be refused. | M | ✅ |
| FR-SKL-02 | The learner, not the helper, shall confirm a session; a Karma session rated 3+ stars shall give the helper capped Karma, at most once per 7 days per pair. | M | ✅ |
| FR-PLC-01 | Places shall have separate guest and worker scores; only workers shall rate as workers; reviews within 300 m count fully; reviews with phone numbers shall be refused. | S | ✅ |
| FR-PRG-01 | `GET /v1/me/progress` shall return level, streak, badges and weekly quests, never point values or weights. | S | ✅ |
| FR-PRG-02 | User-facing pages (app and website) shall explain how to grow Karma in plain words and shall not show Karma or ranking formulas; suggested workers shall carry plain `reasons` instead of scores. | M | ✅ |
| FR-NTF-01 | Alerts shall also go by WhatsApp to people who gave the `whatsapp` consent when the WhatsApp Cloud API is configured. | C | ✅ |
| FR-USR-14 | Data export shall include rides, skill listings and place reviews; account deletion shall delete place reviews, hide skill listings and cancel open rides and seats. | M | ✅ |
| FR-RPT-01 | Any signed-in person shall report a ride, skill listing, place, place review or person with a reason (`unsafe`, `scam`, `fake`, `offensive`, `wrong_info`, `other`) and optional details; not their own post or themselves; one report per person per target; at most 10 reports per 24 hours. Nothing shall be hidden automatically. (release 0.6) | M | ✅ |
| FR-RPT-02 | Staff with `users.moderate` shall see open reports grouped by target, most reporters first, and take one action for all of them: take down (cancel a ride and its seats, hide a listing or place, delete a review), dismiss, or mark handled. People are suspended from their page, not from the report queue. Every action shall be audited. (release 0.6) | M | ✅ |
| FR-RPT-03 | Staff with `users.read` shall see a Community page with 7-day numbers and the newest rides, skills and places, without phone numbers. Data export shall list reports sent; account deletion shall clear their free-text details. (release 0.6) | S | ✅ |

### 3.9 Fraud and risk (`trust-safety` module, release 0.2)

Design in [fraud-and-risk.md](../product/fraud-and-risk.md) and [ADR 0008](../adr/0008-layered-fraud-defence.md).

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-RSK-01 | The system shall record device locations at availability, location updates, task start and finish, and event check-in. | M | ✅ 0.2 |
| FR-RSK-02 | It shall flag impossible travel (over 120 km/h for more than 2 km) and mock-location reports as high severity. | M | ✅ 0.2 |
| FR-RSK-03 | It shall flag a start more than 1 km from the task, a job of ₹500 or more finished in under 5 minutes, a recorded amount far from the budget, and a burst of jobs from a new account. | M | ✅ 0.2 |
| FR-RSK-04 | Each user shall have a risk tier from open flags (low 1, medium 3, high 6): clear, watch (3+) or hold (6+). Hold shall freeze Karma automatically and write to the audit log. | M | ✅ 0.2 |
| FR-RSK-05 | The same rule on the same record shall flag a user only once. | M | ✅ 0.2 |
| FR-RSK-06 | A nightly job shall find collusion rings (closed groups of 3 to 8 users who hire each other) and reciprocal hiring pairs. | M | ✅ 0.2 |
| FR-RSK-07 | A nightly job shall flag job volume spikes (z-score 3 or more against the user's own history, at least 6 jobs that day). | S | ✅ 0.2 |
| FR-RSK-08 | An admin shall see a user's risk tier, flags and recent location trail, and dismiss flags or unfreeze. | M | ✅ 0.2 |
| FR-RSK-09 | Location pings shall be deleted when the account is deleted. | M | ✅ 0.2 |

### 3.10 Community events (`events` module, release 0.2)

Design in [community-events.md](../product/community-events.md).

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-EVT-01 | A user with the `leader` or `admin` role shall create an event with place, time, capacity (1 to 500) and Karma per person (1 to 20). | M | ✅ 0.2 |
| FR-EVT-02 | Users shall join until capacity; the leader cannot join their own event. | M | ✅ 0.2 |
| FR-EVT-03 | The leader shall show rotating QR codes (new every 60 seconds; separate for check-in and check-out). | M | ✅ 0.2 |
| FR-EVT-04 | Check-in shall require a valid current code, GPS within 200 m, and a time from 30 minutes before start to 1 hour after end. | M | ✅ 0.2 |
| FR-EVT-05 | On completion, only attendees who checked in and out earn Karma, capped at 50 event Karma per 30 days. | M | ✅ 0.2 |

### 3.11 Notifications and uploads (release 0.2)

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-NTF-01 | The system shall notify workers of new offers and customers of acceptance, completion and payment, only after the change is saved. | S | ✅ 0.2 (logged until push is configured) |
| FR-UPL-01 | The system shall issue short-lived signed upload URLs for task photos when storage is configured, and refuse with `uploads_disabled` otherwise. | S | ✅ 0.2 |

### 3.12 System (`system` module)

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-SYS-01 | The service shall expose liveness and readiness (database) checks. | M | ✅ |
| FR-SYS-02 | A secret-protected endpoint shall expire stale offers, called by a scheduler. | M | ✅ |
| FR-SYS-03 | The service shall publish an OpenAPI 3 document and interactive docs. | M | ✅ |
| FR-SYS-04 | Secret-protected endpoints shall run the nightly collusion and volume sweeps. | M | ✅ 0.2 |

---

## 4. Non-functional requirements

| ID | Category | Requirement | How it is met |
|---|---|---|---|
| NFR-01 | Performance | p95 latency under 300 ms for reads at pilot load (excluding free-tier cold starts) | Indexed queries, bounding-box prefilter for geo search |
| NFR-02 | Availability | Best effort on free tier; documented cold start of about 1 minute | Health checks; upgrade path in deployment guide |
| NFR-03 | Integrity | Multi-step writes are atomic; concurrent accepts cannot double-assign | Unit of Work transactions, `SELECT … FOR UPDATE`, unique indexes |
| NFR-04 | Security | OWASP API Top 10 basics: authentication on every private route, object-level authorisation in every use case, rate limits, input validation, security headers | See [privacy-and-security.md](../security/privacy-and-security.md) |
| NFR-05 | Privacy | Data minimisation, consent records, deletion, no raw contacts | FR-USR-05..08 |
| NFR-06 | Explainability | Every Karma point traceable to an event with weights | `karma_events` ledger |
| NFR-07 | Maintainability | Clean architecture layers; one composition root; strict TypeScript; lint in CI | [Architecture overview](../architecture/overview.md) |
| NFR-08 | Testability | Domain is pure; time is injected; integration tests need no Docker | `Clock` port, PGlite |
| NFR-09 | Portability | Runs on any Postgres 14+ and any container host | No vendor-specific SQL or PostGIS |
| NFR-10 | Observability | Structured JSON logs with request ids; secrets redacted | Pino via Fastify |
| NFR-11 | Localisation | Category names in four languages; API errors in plain English for the app to map | `categories.names` |
| NFR-12 | Cost | ₹0 per month at pilot scale | Free tiers in [deployment.md](../operations/deployment.md) |

---

## 5. External interfaces

- **REST API**: JSON over HTTPS, versioned under `/v1`. Conventions in [docs/api/README.md](../api/README.md).
- **Firebase Auth**: RS256 ID tokens verified against Google's published keys. No Firebase Admin credentials are needed.
- **UPI**: outbound `upi://pay` links only; no callbacks.
- **Scheduler**: `POST /internal/jobs/{expire-offers,detect-collusion,detect-volume-anomalies}` with header `x-cron-secret`.
- **Expo Push** (optional): `https://exp.host/--/api/v2/push/send`.
- **Supabase Storage** (optional): signed upload URLs for task photos.

---

## 6. Data requirements

The logical model, all tables and retention rules are in [data-model.md](../architecture/data-model.md). Key rules:

- Money in integer paise; timestamps with time zone (UTC in storage, India time for daily caps).
- `karma_events` is append-only. Corrections are new events.
- Personal data is erased on account deletion; ledgers keep only the pseudonymous user id.

---

## 7. Constraints and compliance

| Topic | Rule | Design response |
|---|---|---|
| Credit information | Credit information business needs RBI registration (CICRA 2005) | Karma is a reputation score; no sharing with lenders in the pilot ([ADR 0005](../adr/0005-karma-is-reputation-not-credit.md)) |
| DPDP Act 2023 / Rules 2025 | Consent, purpose limitation, erasure, breach response | Consent ledger, hashed contacts, deletion endpoint, data in India region |
| Children | Verifiable parental consent for under-18s | App will restrict sign-up to 18+ (client and terms) |
| Aadhaar | Restrictions on collection and storage | Not collected |
| Payments | Holding customer money needs a payment aggregator licence | Money flows customer → worker directly ([ADR 0004](../adr/0004-pilot-payments-upi-reference.md)) |
| App stores | In-app account deletion required | `DELETE /v1/me` |

---

## 8. Out of scope for release 0.2

Gateway payments and payouts, realtime chat, automated face matching, bank or NBFC data sharing, gated-community Trust API, subscriptions, ride sharing. See [roadmap](../roadmap.md).

---

## 9. Traceability

| Requirement group | Code | Tests |
|---|---|---|
| FR-AUTH | `modules/identity` | `test/integration/auth.test.ts` |
| FR-USR | `modules/users` | `auth.test.ts`, `trust-and-safety.test.ts`, `job-lifecycle.test.ts` |
| FR-JOB | `modules/jobs`, `modules/matching` | `jobs/domain/task.test.ts`, `matching/domain/ranking.test.ts`, `job-lifecycle.test.ts` |
| FR-PAY | `modules/payments` | `job-lifecycle.test.ts`, `trust-and-safety.test.ts` |
| FR-RAT | `modules/ratings` | `job-lifecycle.test.ts` |
| FR-KAR | `modules/karma` | `karma/domain/karma-engine.test.ts`, `job-lifecycle.test.ts`, `trust-and-safety.test.ts` |
| FR-ADM | `modules/trust-safety` | `trust-and-safety.test.ts` |
| FR-RSK | `modules/trust-safety` | `trust-safety/domain/risk.test.ts`, `risk-and-events.test.ts` |
| FR-EVT | `modules/events` | `events/domain/event.test.ts`, `risk-and-events.test.ts` |
| FR-NTF, FR-UPL | `modules/notifications`, `modules/uploads` | `risk-and-events.test.ts` |
| FR-USR-09..13, FR-SAF, FR-VER | `modules/users` (privacy), `modules/trust-safety` (safety, scam detector), `modules/verification` | `privacy-verification-safety.test.ts`, `scam-detector.test.ts`, `verification.test.ts` |
| FR-SYS | `modules/system`, `app.ts` | `trust-and-safety.test.ts` (system endpoints) |

---

## 10. Open questions

| # | Question | Owner | Affects |
|---|---|---|---|
| Q-1 | KREDIT fee model for the pilot (free, or a percentage later)? | Founders | Payments |
| Q-2 | When a registered business exists, move to Razorpay Route? | Founders | FR-PAY-05 |
| Q-3 | ~~Should workers see a customer reputation?~~ Yes, done in 0.2 (FR-JOB-16). | Product | Ratings |
| Q-4 | Final weights for matching after pilot data | Product | FR-JOB-02 |
