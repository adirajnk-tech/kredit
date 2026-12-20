# Privacy and security

This is engineering documentation, not legal advice. Have a lawyer review the privacy notice and terms before a public launch.

## Personal data inventory

| Data | Why | Where | Protection |
|---|---|---|---|
| Phone number | Sign-in identity, trust links | `users.phone_e164`, `users.phone_hash` | Never shown to other users or on public pages |
| Email | Google sign-in identity | `users.email` | Never shown to others |
| Name, photo URL, area | Profile shown to the other party | `users` | User controlled |
| Home and worker location | Matching | `users`, `worker_profiles` | Workers see only approximate task location before accepting; public card has none |
| UPI ID | Payment instructions | `worker_profiles.upi_vpa` | Shown only to the customer of a completed task |
| Contacts | Trust links | `contact_hashes` | Only keyed hashes; consent required; deleted on withdrawal |
| Device fingerprint | Fraud prevention | `devices.fingerprint_hash` | SHA-256 hashed |
| Ratings, jobs, payments, Karma | Core service | respective tables | Visible only to parties, admins, or in aggregate on public cards |

**Not collected:** Aadhaar or any government ID number, bank account numbers, card data, precise background location.

## DPDP alignment

| Principle | Implementation |
|---|---|
| Consent with purpose | `POST /v1/me/consents` records purpose, version, grant or withdrawal as new rows |
| Purpose limitation | Contacts used only for trust links; device hashes only for fraud checks |
| Data minimisation | See "not collected" above |
| Right to erasure | `DELETE /v1/me` erases personal data immediately |
| Withdrawal as easy as consent | Same endpoint with `granted: false`; contacts are deleted at once |
| Data location | Database in Supabase Mumbai region |
| Breach readiness | Audit log, structured logs, secrets outside the repository; write the breach-notification procedure before launch |

## Security controls

| Area | Control |
|---|---|
| Authentication | Firebase ID tokens verified (RS256, issuer, audience, expiry) against Google keys; KREDIT access JWT (HS256, 15 min, issuer and audience checked) |
| Sessions | Refresh tokens: 256-bit random, stored as SHA-256, rotated on each use; reuse revokes the family; sign out one or all; suspension revokes all |
| Authorisation | Role checks at the route (`admin`); object-level checks in every use case (customer, assigned worker, offered worker); objects a user has no link to return 404 so their existence is not revealed |
| Input | Zod validation on every route; India coordinate bounds; size limits; body limit 1 MB on contact upload |
| Abuse | Global per-IP rate limit; stricter on sign-in and refresh; job code attempt lockout; offer limits |
| Output | Presenters strip internal fields; problem documents never include stack traces |
| Transport and headers | TLS at the host; Helmet security headers; CORS allow-list |
| Secrets | Environment only; `.env` ignored by git; production refuses dev login |
| Data integrity | Transactions and row locks; unique constraints (UPI ID, UTR, one rating per side, one payment per task) |
| Audit | `audit_log` for every admin action; Karma ledger is append-only |
| Supply chain | Lockfile, frozen installs in CI and Docker; non-root container user |

## Threat model (STRIDE summary)

| Threat | Example | Mitigation |
|---|---|---|
| Spoofing | Fake sign-in token | Signature and audience verification; dev login impossible in production |
| Spoofing | Worker claims to be on site | Customer-held start code plus GPS distance; far-start, mock-location and impossible-travel rules ([fraud-and-risk.md](../product/fraud-and-risk.md)) |
| Spoofing | Event attendance by a friend | Rotating 60-second QR codes plus GPS within 200 m |
| Tampering | Inflating own Karma | Server-only ledger writes, anti-gaming weights, risk tiers with automatic hold, nightly collusion-ring detection, freeze |
| Tampering | Fake payment claim | Worker must confirm; unique UTR; dispute path |
| Repudiation | Admin abuses power | Audit log |
| Information disclosure | Scraping phone numbers | Not exposed in any public or cross-user response |
| Information disclosure | Location trail leak | Stored only for fraud checks, visible only to admins, deleted with the account |
| Information disclosure | Upload abuse | Signed upload URLs that expire; only KREDIT storage URLs accepted on tasks; service key stays on the server |
| Information disclosure | Contact list leak | Only keyed hashes stored; pepper kept outside the database |
| Denial of service | Credential stuffing, spam | Rate limits; free-tier host limits |
| Elevation of privilege | Calling admin routes | Role in signed token; role re-checked on refresh |

## Known gaps (tracked in the roadmap)

- Access tokens keep their roles until expiry (up to 15 minutes) after a role is removed.
- No moderation of chat text yet.
- Rate limits are per instance (in memory); a shared store is needed when running more than one instance.
