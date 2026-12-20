# Launch readiness

What a strong team checks before real people in Goa rely on KREDIT. Each role owns its list. ✅ means done in this repository, ⬜ means still to do, 🔑 means it needs an account, key or decision from the founders.

The pilot goal is narrow: **prove that workers and customers in North Goa will use Karma, and that it cannot be gamed cheaply**, at ₹0.

## Product (product manager)

| | Item |
|---|---|
| ✅ | Problem, users, scope and non-goals written down ([SRS](srs/SRS.md)) |
| ✅ | Karma rules explainable to a worker in one sentence per rule ([karma.md](product/karma.md)) |
| ✅ | Out of scope for the pilot: gateway payments, lending, Aadhaar. Rides are in scope as fuel cost-sharing only ([community.md](product/community.md)) |
| ⬜ | Pilot success metrics agreed: weekly paid jobs per active worker, repeat hire rate, share of jobs with confirmed UTR, flags per 100 jobs, invite conversion |
| ⬜ | 20 to 30 workers and 10 villa or homestay hosts signed up before launch day (supply first) |
| 🔑 | Fee model after the pilot (SRS Q-1) |

## Design (product designer)

| | Item |
|---|---|
| ✅ | Design system: colours, type, spacing and components in `apps/mobile/src/design` (dark mode later) |
| ✅ | Every screen has empty, loading and error states (offline queueing later) |
| ⬜ | Worker screens usable by someone with low literacy: icons with words, big buttons, numbers over text |
| ⬜ | Hindi, Konkani and Marathi copy reviewed by native speakers |
| ⬜ | Five usability sessions with real workers in Panaji before launch |

## Engineering (backend, app, platform)

| | Item |
|---|---|
| ✅ | Clean architecture, strict TypeScript, one composition root ([overview](architecture/overview.md)) |
| ✅ | Every multi-step write is atomic; double assignment impossible |
| ✅ | Migrations committed and checked against the schema in CI |
| ✅ | Docker image, Render blueprint, scheduled jobs in GitHub Actions |
| ✅ | External services behind ports with safe defaults (push, storage, sign-in) |
| ✅ | Expo app for Android, iOS and web, with demo mode ([apps/mobile](../apps/mobile/README.md)) |
| ✅ | Landing page with download and open-web-app links; free website and APK builds in GitHub Actions |
| 🔑 | Render and Supabase accounts, `DATABASE_URL`, `HASH_PEPPER` stored in a password manager |
| 🔑 | Firebase project for phone OTP and Google sign-in |

## Quality (QA)

| | Item |
|---|---|
| ✅ | Unit tests for every pure rule (Karma, ranking, statistics, risk rules, collusion graph, events) |
| ✅ | Integration tests through real HTTP on real Postgres engines for every flow and every fraud rule |
| ✅ | CI blocks merges on lint, types, migrations drift, tests on two databases, build |
| ⬜ | Manual test script on three cheap Android phones (₹8–12k range) with slow 4G |
| ⬜ | Bug bash with the founders: try to cheat Karma for one hour, file every hole |

## Trust and safety (fraud analyst)

| | Item |
|---|---|
| ✅ | No payment, no Karma; value floor; repeat-pair cap; daily cap; rater weights |
| ✅ | Rules engine with severity, risk tiers and automatic hold ([fraud-and-risk.md](product/fraud-and-risk.md)) |
| ✅ | Nightly collusion-ring and volume-spike sweeps |
| ✅ | Admin can see risk, dismiss flags, freeze, suspend, correct, with an audit log |
| ✅ | Separate invite-only admin portal (no sign-up, 2FA, roles, masked data, logged unmasking) |
| ✅ | Support, grievance and DPDP data-request queue with deadlines |
| ⬜ | Admin portal hosted on Cloudflare Pages behind Cloudflare Access (needs a free Cloudflare account) |
| ⬜ | One founder owns the flag queue daily during the pilot (target: reviewed within 24 hours) |
| ⬜ | Track false positives; tune thresholds in `risk-rules.ts` after two weeks of data |

## Security and privacy (security engineer, DPO)

| | Item |
|---|---|
| ✅ | No Aadhaar; contacts stored only as keyed hashes; consent ledger; deletion endpoint |
| ✅ | Token rotation with reuse detection; rate limits; security headers; secrets never in git |
| ✅ | Location trail deleted with the account |
| ✅ | Short privacy notice in English, Hindi, Konkani and Marathi at sign-up; data download; one-tap consent withdrawal; inactive-account erasure |
| ✅ | Emergency contact stored encrypted; SOS button in jobs and on Me |
| ✅ | Worker verification levels (selfie, ID seen in person, police certificate, vouches); no ID numbers stored |
| ✅ | Scam warnings in chat for advance-fee and OTP requests |
| ⬜ | Full privacy policy and terms reviewed by a lawyer and published on the website |
| ⬜ | Grievance contact published (DPDP Rules 2025) |
| ⬜ | Dependency and secret scanning turned on in GitHub (free for public repos) |

## Legal and compliance (counsel)

| | Item |
|---|---|
| ✅ | Karma called a reputation score, never a credit score ([ADR 0005](adr/0005-karma-is-reputation-not-credit.md)) |
| ✅ | KREDIT never holds customer money ([ADR 0004](adr/0004-pilot-payments-upi-reference.md)) |
| ✅ | Sign-up limited to 18+ (birth year plus confirmation, enforced by the server) |
| ✅ | Ride sharing built as cost-sharing only: app-computed fuel share, driver pays a share, 4 trips a day, `costShareOnly` promise recorded, never called a taxi |
| ⬜ | Short opinion from a Goa lawyer on ride cost-sharing under the Motor Vehicles Act before public launch |
| ✅ | Website contribution worded as voluntary support, not a charity donation, and kept out of the worker app |
| ✅ | User pages show guidance only, no Karma or ranking formulas |
| 🔑 | Company registration before any fee or gateway |

## Operations and support

| | Item |
|---|---|
| ✅ | Runbook for common incidents ([runbook.md](operations/runbook.md)) |
| ⬜ | A WhatsApp number for support (personal number is fine for the pilot) |
| ⬜ | Weekly review of disputes and flags with the founders |
| ⬜ | Free uptime check (for example UptimeRobot) on `/health/ready` |

## Growth (growth lead)

| | Item |
|---|---|
| ✅ | Landing page explains Karma in 10 seconds (Hindi version still to do) |
| ✅ | Shareable public Karma card in the app |
| ⬜ | Seed through 2 or 3 villa managers and one housing society in Porvorim |
| ⬜ | Referral: a worker's first paid job through an invite gives both sides a visible badge (no money) |
