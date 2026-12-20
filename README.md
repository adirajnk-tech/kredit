# KREDIT

**Earn Karma, Get Kredit.** A trust and reputation platform for India's informal workforce.

Plumbers, cooks, cleaners, electricians and helpers do millions of jobs every day, and almost none of that work leaves a record. KREDIT turns every verified, paid job into **Karma**, a live reputation score that workers carry with them, so a good worker new to an area can prove they are good, and a customer can hire with confidence.

[![CI](https://github.com/adirajnk-tech/kredit/actions/workflows/ci.yml/badge.svg)](https://github.com/adirajnk-tech/kredit/actions/workflows/ci.yml)

| | |
|---|---|
| **Status** | Pilot build: backend v0.5 (fraud engine, smarter matching, community events, support and DPDP requests, verification levels, SOS, scam warnings, 18+ check, data download, shared rides, skill exchange, place ratings, levels and quests, WhatsApp alerts), app for Android, iOS and web with a voice assistant, landing page, and a separate invite-only admin portal |
| **Try it** | Website and web app: `https://adirajnk-tech.github.io/kredit/` (demo mode until the live API is switched on) |
| **Pilot** | All of Goa, North and South |
| **Cost to run** | ₹0 on free tiers (see [Deployment](docs/operations/deployment.md)) |
| **Stack** | TypeScript, Node.js 22, Fastify, PostgreSQL, Drizzle ORM, Zod, Vitest |

---

## Contents

1. [KREDIT in plain words](#1-kredit-in-plain-words)
2. [How a job works](#2-how-a-job-works)
3. [How Karma works](#3-how-karma-works)
4. [System architecture](#4-system-architecture)
5. [Code architecture](#5-code-architecture)
6. [Repository structure](#6-repository-structure)
7. [Data model](#7-data-model)
8. [API at a glance](#8-api-at-a-glance)
9. [Run it locally](#9-run-it-locally)
10. [Testing and quality](#10-testing-and-quality)
11. [Deployment](#11-deployment)
12. [Security and privacy](#12-security-and-privacy)
13. [Documentation map](#13-documentation-map)
14. [Roadmap](#14-roadmap)
15. [Glossary](#15-glossary)

---

## 1. KREDIT in plain words

> If you are not technical, this section and the next two are all you need.

**The problem.** A plumber who moves from Belagavi to Panaji starts from zero. Nobody knows him, so nobody calls him, even if he has ten years of good work behind him. Customers, on the other side, hire strangers based on luck or a neighbour's word.

**The idea.** Every time a worker finishes a job through KREDIT and is paid, the job is recorded and rated. That builds two things the worker owns:

- **Karma**: a score from 0 to 1,000 that shows how good the worker is *right now*, based on the last 30 days.
- **Work Passport**: a permanent record of every paid job, its category and its rating. It never expires.

Workers share their public Karma page on WhatsApp. Customers see Karma, recent paid jobs, and whether someone in their own phone contacts has hired that worker before (a **trust link**).

**Three kinds of people use one app:**

```mermaid
flowchart LR
    C["Customer<br/>posts a job, pays, rates"] -->|hires| W["Worker<br/>does the job, earns Karma"]
    W -->|rates| C
    A["Admin<br/>handles disputes and fraud"] -.->|reviews| C
    A -.->|reviews| W
```

**What makes Karma hard to fake.** Only real, paid jobs count; tiny jobs count for nothing; the same customer hiring the same worker over and over stops counting; two accounts on one phone earn nothing and get flagged. Section 3 explains each rule.

**What KREDIT is not (yet).** It is not a credit score, a lender, or a payment company. Calling Karma a credit score would need a licence from the RBI, so the product says *reputation score* until a licensed partner is involved. See [ADR 0005](docs/adr/0005-karma-is-reputation-not-credit.md).

---

## 2. How a job works

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    participant K as KREDIT
    actor W as Worker

    C->>K: Post a task (category, place, budget, time)
    K-->>C: Ranked nearby workers (Karma, distance, trust links)
    C->>K: Offer the task to up to 3 workers
    K-->>W: New offer (approximate location only)
    W->>K: Accept (first to accept wins)
    Note over C,W: In-app chat, no phone numbers exchanged
    W->>C: Arrives on site
    C-->>W: Reads out the 4-digit START code
    W->>K: Start job with the code (and GPS)
    W->>C: Finishes the work
    C-->>W: Reads out the 4-digit FINISH code
    W->>K: Complete job with the code
    C->>W: Pays by any UPI app (GPay, PhonePe, Paytm)
    C->>K: Records the 12-digit UPI reference
    W->>K: Confirms the money arrived
    C->>K: Rates the worker (1 to 5 stars)
    W->>K: Rates the customer
    K-->>W: Karma updated, job added to the Work Passport
```

The **start and finish codes** prove the worker was really there. The **UPI reference plus the worker's confirmation** prove money changed hands, without KREDIT ever touching the money (pilot design, [ADR 0004](docs/adr/0004-pilot-payments-upi-reference.md)). Ratings are **blind**: neither side sees the other's rating until both have rated or 48 hours pass, so nobody can trade ratings.

The task moves through these states ([details](docs/product/task-lifecycle.md)):

```mermaid
stateDiagram-v2
    [*] --> open: customer posts
    open --> offered: offers sent
    offered --> offered: more offers
    offered --> open: all declined or expired
    offered --> assigned: a worker accepts
    assigned --> in_progress: start code
    assigned --> open: no-show reported
    in_progress --> completed: finish code
    completed --> paid: worker confirms payment
    paid --> closed: both sides rated
    open --> cancelled
    offered --> cancelled
    assigned --> cancelled
    in_progress --> disputed
    completed --> disputed
    paid --> disputed
    disputed --> paid: admin resolves
    disputed --> closed: admin resolves
    disputed --> cancelled: admin resolves
    closed --> [*]
    cancelled --> [*]
```

---

## 3. How Karma works

Karma is a **ledger**, like a bank passbook: every change is a separate line with its reason, and the score is the sum of the last 30 days. Nothing is ever edited in place, so every point can be explained to the worker (`GET /v1/me/karma`) and audited.

**Points for one job** (recorded when the customer rates a paid job):

```
JobPoints = base(stars) × w_value × w_rater × w_repeat
```

| Factor | What it means | Values |
|---|---|---|
| `base` | The star rating | ★5 = 50, ★4 = 40, ★3 = 30, ★2 = −10, ★1 = −20 |
| `w_value` | Job size, so ₹10 fake jobs are useless | under ₹100: 0 · ₹100–499: 0.6 · ₹500–1,999: 1.0 · ₹2,000+: 1.2 |
| `w_rater` | How much we trust the person rating | new account (<14 days) or first paid job: 0.3 · normal: 1.0 · rater with Karma ≥ 600: 1.2 · rates everyone the same: ×0.5 |
| `w_repeat` | Same customer hiring the same worker in 30 days | 1st: 1.0 · 2nd: 0.5 · 3rd and later: 0 |

**Reliability events:** +5 for arriving on time (start code within 15 minutes of the scheduled time, GPS within 300 m), −15 for a no-show, −25 for losing a dispute.

**The 30-day score:**

```
Karma = clamp(0, 1000, Σ points × w_age)     w_age falls from 1.0 today to 0.5 at day 30, then 0
```

| Band | Score |
|---|---|
| New | 0–99 |
| Rising | 100–299 |
| Trusted | 300–599 |
| Top | 600–1,000 |

**Anti-gaming rules built in today:** no payment, no Karma · minimum job value · repeat-pair cap · new-rater discount · uniform-rater discount · at most 8 Karma-earning jobs per worker per day · one UPI ID per worker · shared device or shared UPI between customer and worker earns 0 and raises flags for admin review · admin can freeze Karma (hides the worker from matching). All numbers live in one file: [`karma-policy.ts`](apps/api/src/modules/karma/domain/karma-policy.ts). Full rationale: [docs/product/karma.md](docs/product/karma.md).

**Matching** ranks nearby available workers for a task:

```
MatchScore = 0.30 Karma + 0.20 Quality + 0.15 Reliability + 0.15 Trust link + 0.10 Paid this week + 0.10 Nearness
             (× 0.8 if the worker is on risk watch; workers on hold are not shown)
```

| Signal | How it is measured | Why this way |
|---|---|---|
| Quality | Share of 4–5★ ratings as a Beta posterior, scored at its **upper confidence bound** (mean + 1 sd) | A worker with 2 ratings is not "100 %" and not "unknown": they get a fair, optimistic chance that shrinks as evidence grows (the explore/exploit idea from multi-armed bandits) |
| Reliability | 0.4 × offer acceptance + 0.6 × job completion, Laplace-smoothed | One missed offer does not sink a newcomer |
| Trust link | You have each other's number, or share a contact | People hire through people they know |

Every suggestion comes with its **score breakdown**, so the app can say *why* a worker is first. Workers see each customer's reputation (a Bayesian average of worker ratings) before they accept. One of the top 5 slots is reserved for a new worker (fewer than 5 paid jobs) so newcomers can start. [docs/product/matching.md](docs/product/matching.md)

### How KREDIT stops fraud

Fake jobs would make Karma worthless, so fraud defence is layered the way large marketplaces do it (Uber's RADAR, for example: readable rules, anomaly detection, a human decides):

```mermaid
flowchart LR
    A[Signals<br/>GPS, device, UPI,<br/>timing, amounts] --> B[Rules<br/>impossible travel, mock GPS,<br/>far start, too-fast job,<br/>amount mismatch, new-account burst]
    A --> C[Nightly sweeps<br/>collusion rings graph,<br/>volume spikes z-score]
    B --> D{Risk tier}
    C --> D
    D -->|clear| E[Normal]
    D -->|watch: score ≥ 3| F[Ranked lower]
    D -->|hold: score ≥ 6| G[Karma frozen,<br/>hidden from matching]
    F --> H[Admin review]
    G --> H
    H -->|dismiss| E
    H -->|action| I[Suspend or<br/>correct Karma]
```

Each flag has a severity (low 1, medium 3, high 6). A collusion ring is a closed group of 3 to 8 accounts that mostly hire each other and swap roles; it is found with a union-find over the hiring graph. Nothing is decided by a black box: every flag names its rule and the record that caused it. [docs/product/fraud-and-risk.md](docs/product/fraud-and-risk.md) · [ADR 0008](docs/adr/0008-layered-fraud-defence.md)

### Verification and safety

New workers start straight away and can take 3 jobs; after that they need one check: a **live selfie**, an **ID seen in person** (we record that it was seen, never the number), a **police certificate**, or **3 vouches** from experienced workers who lose Karma if the person they vouched for is suspended. Badges show on the Karma card. Every active job has an **SOS** button (112, 108, 1091, a one-tap message to the person's emergency contact, and an urgent request to the safety team). Chat messages that ask for an advance fee or an OTP reach the reader with a warning and flag the sender. [docs/product/verification-and-safety.md](docs/product/verification-and-safety.md)

### Community events

Community leaders run clean-ups and drives. People join, then check in and out by scanning a QR code on the leader's phone that **changes every 60 seconds** (a screenshot sent to a friend is useless a minute later) while their GPS is within 200 m. Only people who checked in and out earn Karma, capped at 50 event Karma per 30 days so events add to, but never replace, paid work. [docs/product/community-events.md](docs/product/community-events.md)

### Community: rides, skills, places

- **Shared rides:** a verified driver offers empty seats on a trip they are making anyway. The app computes the fuel cost (distance × 1.3 road factor ÷ mileage × petrol price, both clamped) and splits it between riders and the driver. Each rider chooses to pay their share by UPI or ride free so the driver earns a little capped Karma. Max 4 trips a day; cost-share only, never a fare.
- **Skill exchange:** teach or learn for money or for Karma; Karma only when the learner confirms, capped, once a week per pair.
- **Place ratings:** hotels, homestays and villas get two scores, from guests and from the people who work there; reviews written at the place count more.
- **Levels, badges and quests:** Naya to Goa Star, weekly streaks and quests. The app never shows formulas or point values, only plain guidance.
- **Voice and WhatsApp:** an "Ask KREDIT" voice screen (English and Hindi, spoken answers, free on-device speech) and optional WhatsApp alerts.

Phone numbers are shared only after a seat or session is accepted. Details and every limit: [docs/product/community.md](docs/product/community.md).

---

## 4. System architecture

```mermaid
flowchart TB
    subgraph Clients
        APP["Mobile app<br/>Android / iOS<br/>(next phase)"]
        WEB["Web app and admin panel<br/>(next phase)"]
        PUB["Public Karma page<br/>shared on WhatsApp"]
    end

    subgraph Identity["Firebase Auth (free)"]
        FB["Phone OTP and Google sign-in"]
    end

    subgraph Render["Render web service (free, Docker)"]
        API["KREDIT API<br/>Node.js 22 + Fastify<br/>/v1 REST + OpenAPI at /docs"]
    end

    subgraph Supabase["Supabase Postgres (free, Mumbai)"]
        DB[("PostgreSQL 16<br/>19 tables")]
    end

    GHA["GitHub Actions<br/>CI on every PR<br/>cron every 10 min<br/>nightly fraud sweeps"]
    UPI["Any UPI app<br/>customer pays worker directly"]

    APP -- "1. sign in" --> FB
    FB -- "ID token" --> APP
    APP -- "2. exchange ID token, then Bearer JWT" --> API
    WEB --> API
    PUB --> API
    API -- "verify token signature<br/>(Google public keys)" --> FB
    API -- "SQL over TLS" --> DB
    GHA -- "expire offers,<br/>collusion and spike sweeps" --> API
    APP -. "upi:// deep link" .-> UPI
```

| Concern | Choice | Why | Decision record |
|---|---|---|---|
| Language and runtime | TypeScript on Node.js 22 | One language for backend and the upcoming React Native app; strong typing end to end | [ADR 0002](docs/adr/0002-technology-stack.md) |
| HTTP framework | Fastify 5 | Fast, schema-first, first-class TypeScript, built-in logging | [ADR 0002](docs/adr/0002-technology-stack.md) |
| Validation and API docs | Zod 4 + OpenAPI | One schema validates input and generates `/docs` | [ADR 0002](docs/adr/0002-technology-stack.md) |
| Database | PostgreSQL + Drizzle ORM | Relational data suits a ledger and payments; Drizzle is typed SQL with plain SQL migrations | [ADR 0003](docs/adr/0003-postgres-drizzle-portable-hosting.md) |
| Hosting | Render (API) + Supabase (DB) | Free tiers, Docker, Mumbai data residency; any Postgres and any container host work | [ADR 0003](docs/adr/0003-postgres-drizzle-portable-hosting.md) |
| Sign-in | Firebase Auth, verified by the API | Free phone OTP and Google sign-in; KREDIT issues its own short-lived tokens | [ADR 0006](docs/adr/0006-authentication.md) |
| Payments (pilot) | Direct UPI + reference + worker confirmation | ₹0, no licence, no KYC wait; a gateway can plug in later | [ADR 0004](docs/adr/0004-pilot-payments-upi-reference.md) |

---

## 5. Code architecture

The backend is a **modular monolith** built with **clean architecture** ([ADR 0001](docs/adr/0001-modular-monolith-clean-architecture.md)). One deployable service, split into business modules, each split into four layers. Dependencies only point inwards.

```mermaid
flowchart LR
    subgraph HTTP["http/ (adapters in)"]
        R["Fastify routes<br/>Zod schemas<br/>presenters"]
    end
    subgraph APPL["application/ (use cases)"]
        U["signIn, postTask,<br/>confirmPayment, submitRating...<br/>+ ports (interfaces)"]
    end
    subgraph DOM["domain/ (pure rules)"]
        D["Karma engine, ranking,<br/>task state machine,<br/>job codes"]
    end
    subgraph INFRA["infrastructure/ (adapters out)"]
        I["Drizzle repositories<br/>Firebase verifier<br/>JWT service"]
    end
    R --> U
    U --> D
    I -. implements ports .-> U
    I --> D
```

| Layer | Knows about | Never imports | Example |
|---|---|---|---|
| `domain/` | Nothing but itself | Fastify, Drizzle, `process.env` | [`karma-engine.ts`](apps/api/src/modules/karma/domain/karma-engine.ts) |
| `application/` | Domain + port interfaces | Fastify, Drizzle | [`payments.ts`](apps/api/src/modules/payments/application/payments.ts) |
| `infrastructure/` | Ports, domain, Drizzle, external SDKs | HTTP | [`drizzle-jobs.ts`](apps/api/src/modules/jobs/infrastructure/drizzle-jobs.ts) |
| `http/` | Use cases, Zod, Fastify | Drizzle | [`routes.ts`](apps/api/src/modules/jobs/http/routes.ts) |

**Lifecycle of one request** (`POST /v1/tasks/:id/payment/confirm`):

```mermaid
sequenceDiagram
    participant Client
    participant Route as http/routes.ts
    participant Auth as auth plugin
    participant UC as application/payments.ts
    participant UoW as Unit of Work
    participant Repo as Drizzle repositories
    participant PG as Postgres

    Client->>Route: POST with Bearer token and JSON
    Route->>Auth: verify JWT, set request.actor
    Route->>Route: Zod validates params and body
    Route->>UC: confirmPayment(ctx, actor, taskId, input)
    UC->>UoW: run(transaction)
    UoW->>Repo: tasks.findByIdForUpdate (row lock)
    Repo->>PG: SELECT ... FOR UPDATE
    UC->>UC: domain rules (state machine, on-time check)
    UoW->>Repo: payments.setStatus, tasks.update, karma.append
    UoW->>PG: COMMIT (all or nothing)
    UC-->>Route: result
    Route-->>Client: 200 JSON (or RFC 9457 problem on error)
```

**Key patterns:**

- **Ports and adapters.** Use cases depend on interfaces such as `TaskRepository` and `IdentityVerifier`. The single composition root, [`container.ts`](apps/api/src/container.ts), picks the implementations. Swapping Firebase or Postgres touches one file.
- **Unit of Work.** Multi-step writes (accept an offer, confirm a payment, award Karma) run in one transaction with row locks, so two workers can never both win the same task.
- **Injected clock.** Time comes from a `Clock` port, so tests can jump 31 days and watch Karma decay.
- **Typed errors.** Use cases throw domain errors (`BusinessRuleError`, `NotFoundError`...). One handler turns them into [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) problem documents.
- **Presenters.** Internal fields (auth ids, phone hashes, exact worker location) only leave through explicit output functions.

More: [docs/architecture/overview.md](docs/architecture/overview.md).

---

## 6. Repository structure

```text
kredit/
├── README.md                     ← you are here
├── CONTRIBUTING.md               how to work on the code
├── docs/                         all written documentation (index: docs/README.md)
│   ├── srs/SRS.md                Software Requirements Specification
│   ├── architecture/             system and code architecture, data model
│   ├── product/                  Karma, matching, fraud and risk, events, task lifecycle
│   ├── api/                      API conventions and endpoint reference
│   ├── operations/               configuration, local setup, deployment, runbook
│   ├── security/                 privacy (DPDP), threat model
│   ├── adr/                      Architecture Decision Records
│   ├── launch-readiness.md       checklist by role, from code to a user-ready product
│   └── roadmap.md
├── apps/
│   ├── landing/                  public landing page (what Karma is, download and open-app buttons)
│   ├── mobile/                   the app for Android, iOS and web (Expo); see apps/mobile/README.md
│   ├── admin/                    the invite-only admin portal (React + Vite), own URL; see apps/admin/README.md
│   └── api/                      the backend service
│       ├── src/
│       │   ├── main.ts           process entry: config → database → server
│       │   ├── app.ts            builds the Fastify app (plugins, routes); no I/O
│       │   ├── container.ts      composition root: wires adapters to ports
│       │   ├── config/env.ts     validated environment variables
│       │   ├── application/      AppContext, Repositories, UnitOfWork interfaces
│       │   ├── shared/           cross-module code: errors, clock, geo, phone, crypto, HTTP plumbing
│       │   ├── infrastructure/
│       │   │   └── database/     Drizzle schema (one file per module), client, migrate, seed
│       │   └── modules/          one folder per business capability
│       │       ├── identity/     sign-in, sessions, token rotation
│       │       ├── users/        profiles, worker profiles, consent, contacts, deletion
│       │       ├── catalog/      skill categories (EN, HI, Konkani, Marathi)
│       │       ├── jobs/         tasks, offers, start/finish codes, chat, no-shows
│       │       ├── matching/     worker ranking v2, statistics, candidate search
│       │       ├── payments/     UPI payment records and confirmation
│       │       ├── ratings/      blind two-sided ratings
│       │       ├── karma/        Karma engine, ledger, Work Passport, public card
│       │       ├── trust-safety/ disputes, flags, risk engine, collusion graph, admin, audit
│       │       ├── events/       community events, rotating QR check-in
│       │       ├── notifications/ push notifications (log or Expo push)
│       │       ├── uploads/      signed photo uploads (disabled or Supabase Storage)
│       │       └── system/       health checks, scheduled jobs
│       │           (each module: domain/ application/ infrastructure/ http/)
│       ├── drizzle/              generated SQL migrations (committed)
│       ├── test/                 integration tests and test helpers
│       ├── Dockerfile            production image
│       └── .env.example          every setting, documented
├── docker-compose.yml            local Postgres
├── render.yaml                   free hosting blueprint
└── .github/workflows/            CI and scheduled jobs
```

`packages/` is reserved for shared code such as generated API types.

---

## 7. Data model

```mermaid
erDiagram
    users ||--o| worker_profiles : "may be a worker"
    users ||--o{ devices : "signs in from"
    users ||--o{ sessions : "has"
    users ||--o{ consents : "grants"
    users ||--o{ contact_hashes : "uploads"
    users ||--o{ tasks : "posts as customer"
    users ||--o{ tasks : "is assigned as worker"
    categories ||--o{ tasks : "classifies"
    tasks ||--o{ task_offers : "offered via"
    tasks ||--o{ task_messages : "chat"
    tasks ||--o| payments : "paid by"
    tasks ||--o{ ratings : "rated in"
    tasks ||--o{ disputes : "disputed in"
    users ||--o{ karma_events : "earns"
    users ||--o{ flags : "flagged in"
    users ||--o{ audit_log : "acts in"
```

Money is stored as **integer paise** (₹1 = 100 paise). Locations are latitude and longitude columns (no PostGIS needed on free hosts). Full column reference: [docs/architecture/data-model.md](docs/architecture/data-model.md).

---

## 8. API at a glance

Interactive docs run at **`/docs`** (Swagger UI) and the raw OpenAPI document at **`/docs/json`**. All business endpoints are under `/v1`.

| Area | Endpoints |
|---|---|
| Auth | `POST /v1/auth/sign-in` · `POST /v1/auth/refresh` · `POST /v1/auth/sign-out` |
| My account | `GET/PATCH/DELETE /v1/me` · `PUT /v1/me/worker-profile` · `PUT /v1/me/availability` · `POST /v1/me/location` · `POST /v1/me/consents` · `PUT /v1/me/contacts` |
| Karma | `GET /v1/me/karma` · `GET /v1/me/passport` · `GET /v1/public/workers/:id` (no login) |
| Tasks | `POST/GET /v1/tasks` · `GET /v1/tasks/:id` · `GET …/suggested-workers` · `POST …/offers` · `POST …/cancel` · `GET …/codes` · `POST …/start` · `POST …/complete` · `POST …/no-show` · `GET/POST …/messages` |
| Offers (worker) | `GET /v1/offers` · `POST /v1/offers/:id/accept` · `POST /v1/offers/:id/decline` |
| Payments | `GET …/payment-instructions` · `POST …/payment` · `POST …/payment/confirm` |
| Ratings and disputes | `POST/GET /v1/tasks/:id/ratings` · `POST /v1/tasks/:id/disputes` |
| Events | `POST/GET /v1/events` · `GET /v1/events/mine` · `GET /v1/events/:id` · `POST …/join` · `POST …/leave` · `GET …/codes` · `POST …/check-in` · `POST …/complete` · `POST …/cancel` |
| Rides | `POST/GET /v1/rides` · `GET /v1/rides/mine` · `GET /v1/rides/:id` · `POST …/book` · `POST …/bookings/:bookingId/accept\|decline\|cancel` · `POST …/cancel` · `POST …/arrived` |
| Skills | `POST/GET /v1/skills` · `PATCH /v1/skills/:id` · `GET /v1/skills/mine` · `POST …/request` · `POST /v1/skill-sessions/:id/accept\|decline\|cancel\|complete` |
| Places | `GET/POST /v1/places` · `GET /v1/places/:id` · `POST /v1/places/:id/reviews` |
| Progress | `GET /v1/me/progress` (level, streak, badges, quests) |
| Uploads | `POST /v1/uploads` (signed URL for task photos) |
| Support | `POST/GET /v1/support/tickets` · help, grievances and DPDP data requests |
| Admin portal | separate API under `/admin/v1`: invite-only staff accounts with 2FA, dashboard, people (masked), flags, disputes, support queue, team, audit log ([ADR 0009](docs/adr/0009-separate-admin-portal.md)) |
| System | `GET /health/live` · `GET /health/ready` · cron-only `/internal/jobs/*` |

Conventions (auth, errors, money, pagination, versioning) and the full table: [docs/api/README.md](docs/api/README.md).

---

## 9. Run it locally

You need **Node.js 22**, **pnpm 10** (`corepack enable`), and **Docker** (or any local Postgres 16).

```bash
git clone https://github.com/adirajnk-tech/kredit.git && cd kredit
pnpm install
docker compose up -d                       # Postgres on localhost:5432
cp apps/api/.env.example apps/api/.env     # dev login is on by default
pnpm db:migrate && pnpm db:seed            # create tables, load 25 categories
pnpm dev                                   # API on http://localhost:3000, docs at /docs
```

Try it without a phone, using the development sign-in (never enabled in production):

```bash
curl -s -X POST localhost:3000/v1/auth/sign-in \
  -H 'content-type: application/json' \
  -d '{"idToken":"dev:+919876543210"}'
# → { "accessToken": "...", "refreshToken": "...", "user": {...}, "isNewUser": true }
```

More, including a full walkthrough of a job with `curl`: [docs/operations/local-development.md](docs/operations/local-development.md).

**The app** (no database or API needed, it starts in demo mode):

```bash
pnpm install
pnpm --filter @kredit/mobile web           # app on http://localhost:8081
scripts/build-site.sh / && npx serve site  # landing page + app as they are published
```

Point it at your local API with `EXPO_PUBLIC_API_URL=http://localhost:3000`. Details: [apps/mobile/README.md](apps/mobile/README.md).

**The admin portal** (no Docker, no accounts; the API runs on an embedded database):

```bash
pnpm --filter @kredit/api dev:local        # API on http://localhost:3000, prints a one-time owner invite link
pnpm --filter @kredit/admin dev            # portal on http://localhost:5174
```

Open the invite link, scan the QR with an authenticator app, choose a password. Details: [apps/admin/README.md](apps/admin/README.md).

---

## 10. Testing and quality

```bash
pnpm test          # unit + integration tests (in-memory Postgres, no Docker needed)
pnpm typecheck     # strict TypeScript
pnpm lint          # Biome lint and format check
```

- **Unit tests** sit next to the code they test (`*.test.ts`) and cover the pure domain: Karma formula, decay, bands, ranking, state machine, job codes.
- **Integration tests** in `apps/api/test/` drive the real HTTP API on a real Postgres engine ([PGlite](https://pglite.dev) in memory, or a real server when `TEST_DATABASE_URL` is set). They cover a full job from posting to Karma, auth token rotation and reuse detection, trust links, collusion flags, repeat-pair caps, disputes, admin actions, data deletion, every fraud rule (GPS jumps, mock location, far start, too-fast jobs, collusion rings), events with rotating QR check-in, and uploads.
- **CI** ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs lint, typecheck, a check that migrations match the schema, the tests on both databases, the build, and a Docker build on every pull request.

Strategy and conventions: [docs/architecture/testing.md](docs/architecture/testing.md).

---

## 11. Deployment

Everything runs on free tiers:

| Piece | Service | Free limit to know |
|---|---|---|
| API | [Render](https://render.com/docs/free) web service (Docker) | Sleeps after 15 minutes idle, about 1 minute to wake; 750 hours a month |
| Database | [Supabase](https://supabase.com/pricing) Postgres, Mumbai | 500 MB; pauses after a week with no activity (the cron below keeps it active) |
| Sign-in | Firebase Auth | Phone OTP has a small free daily SMS quota; Google sign-in is free |
| Scheduled jobs and CI | GitHub Actions | Free for public repositories |

**Founder's checklist to go live (no coding):** [docs/operations/go-live.md](docs/operations/go-live.md). Engineering detail, including secrets and the first admin account: [docs/operations/deployment.md](docs/operations/deployment.md). Every environment variable: [docs/operations/configuration.md](docs/operations/configuration.md).

---

## 12. Security and privacy

- **No Aadhaar, ever.** No identity numbers are collected; the server refuses Aadhaar, PAN and voter ID patterns even in staff notes.
- **18+ only.** Birth year (year only) and a confirmation are required before posting or taking jobs.
- **Your data, your copy.** Download everything as JSON, withdraw any consent in one tap, raise correction or erasure requests with a due date; accounts unused for 3 years are erased after a 30-day notice.
- **Emergency contact encrypted** with AES-256-GCM; only its owner ever sees it.
- **Contacts are never stored.** Uploaded numbers are normalised and turned into keyed hashes (HMAC-SHA-256 with a server secret); raw numbers are discarded. Withdrawing consent deletes the hashes immediately.
- **Consent ledger** for terms, privacy, contacts, location and WhatsApp alerts, with a short notice in English, Hindi, Konkani and Marathi, as the DPDP Act 2023 and DPDP Rules 2025 expect.
- **Account deletion** erases personal data and keeps only a pseudonymous id on ledgers so other people's histories stay correct (also required by Google Play and the App Store).
- **Tokens.** 15-minute access tokens; refresh tokens are stored hashed, rotate on every use, and a reused token revokes the whole session family.
- **Abuse limits.** Global and stricter sign-in rate limits, 5 wrong job codes lock the task, helmet security headers, logs redact tokens.
- **Least exposure.** Workers see only an approximate task location until they accept; public Karma pages show no phone, UPI ID or earnings.

Details and threat model: [docs/security/privacy-and-security.md](docs/security/privacy-and-security.md).

---

## 13. Documentation map

| If you want to… | Read |
|---|---|
| Understand what we are building and why | [SRS](docs/srs/SRS.md) |
| Understand the code design | [Architecture overview](docs/architecture/overview.md) |
| Know why a technical choice was made | [Decision records](docs/adr/README.md) |
| Change Karma or matching | [Karma](docs/product/karma.md) · [Matching](docs/product/matching.md) |
| Understand fraud defence or events | [Fraud and risk](docs/product/fraud-and-risk.md) · [Community events](docs/product/community-events.md) |
| Understand rides, skills, place ratings, levels, voice | [Community features](docs/product/community.md) |
| Know what is needed before launch | [Launch readiness](docs/launch-readiness.md) |
| Build the app against the API | [API guide](docs/api/README.md) and `/docs` on a running server |
| Run, deploy or operate it | [Local development](docs/operations/local-development.md) · [Go live](docs/operations/go-live.md) · [Deployment](docs/operations/deployment.md) · [Runbook](docs/operations/runbook.md) |
| Contribute | [CONTRIBUTING.md](CONTRIBUTING.md) |

---

## 14. Roadmap

| Phase | What |
|---|---|
| **Done: backend v0.1** | Jobs, payments records, ratings, Karma ledger, Work Passport, admin |
| **Done: backend v0.2** | Fraud engine and nightly sweeps, matching v2, community events, push and photo plug-points |
| **Now: apps** | Expo app for Android, iOS and web with every screen and demo mode; landing page; free APK and website builds |
| **Done: v0.4–v0.5** | Admin portal, verification and safety, DPDP rights, shared rides, skill exchange, place ratings, levels and quests, voice assistant, WhatsApp alerts, website contribution QR |
| **Pilot hardening** | Realtime chat, Hindi and Konkani copy everywhere, admin pages for rides, skills and places, error tracking |
| **Later** | Gateway payments (Razorpay Route), partner Trust API, consented sharing with a licensed credit partner |

Full list: [docs/roadmap.md](docs/roadmap.md).

---

## 15. Glossary

| Term | Meaning |
|---|---|
| **Karma** | 0–1,000 reputation score over the last 30 days, built only from paid jobs |
| **Work Passport** | Permanent history of a worker's paid jobs; never decays |
| **Trust link** | Someone in your phone contacts paid this worker and rated them 4★ or more |
| **Task** | A job a customer posts |
| **Offer** | A task sent to a specific worker; expires after 15 minutes |
| **Start / finish code** | 4-digit codes the customer reads out to prove the worker was there |
| **UTR** | The 12-digit UPI transaction reference shown in every UPI app |
| **Paise** | 1/100 of a rupee; all money in the API is in paise |
| **Flag** | An automatic or manual signal of possible fraud, reviewed by an admin |
| **ADR** | Architecture Decision Record: a short note on one technical decision and why |
| **DPDP** | India's Digital Personal Data Protection Act, 2023 |

