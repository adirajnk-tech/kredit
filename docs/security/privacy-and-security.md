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
| Birth year and 18+ confirmation | Age gate (minors may not use KREDIT) | `users.birth_year`, `users.adult_declared_at` | Year only, never the date; never shown to others |
| Emergency contact | SOS | `users.emergency_contact_name`, `users.emergency_contact_enc` | Number encrypted with AES-256-GCM (`DATA_ENCRYPTION_KEY`); returned only to the owner |
| Verification photos | Selfie and police checks | `verifications.evidence_url` (file in storage) | Seen only by staff with `verification.review`; no ID numbers accepted (server rejects Aadhaar, PAN and voter ID patterns) |
| Vouches | Community trust | `vouches` | Shown as a count and a badge |
| SOS location | Safety response | `location_pings` (source `sos`) and a safety request | Staff only; deleted with the account |

**Not collected:** Aadhaar or any government ID number (staff record only that an ID was *seen*), bank account numbers, card data, precise background location.

## DPDP alignment

| Principle | Implementation |
|---|---|
| Consent with purpose | `POST /v1/me/consents` records purpose, version, grant or withdrawal as new rows |
| Purpose limitation | Contacts used only for trust links; device hashes only for fraud checks |
| Data minimisation | See "not collected" above |
| Notice before consent | Short notice in English, Hindi, Konkani and Marathi on the sign-up screen (`apps/mobile/src/lib/privacy-notice.ts`), full text in Me → Privacy and data |
| Children | Sign-up needs a birth year and an 18+ confirmation; posting or taking jobs is refused without it (`age_confirmation_required`, `under_18`) |
| Right to access | `GET /v1/me/export` returns a JSON copy of everything held; "Download my data" in the app |
| Right to correction and grievance | Support requests (`/v1/support/tickets`) with kinds `data_correction`, `data_erasure`, `consent_withdrawal`, `grievance`; due dates (30 days, 7 for withdrawals) tracked in the admin portal |
| Right to erasure | `DELETE /v1/me` erases personal data immediately |
| Storage limitation | Accounts unused for 3 years get a notice, then are erased 30 days later unless the person returns (`/internal/jobs/sweep-inactive-accounts`, daily) |
| Withdrawal as easy as consent | Same endpoint with `granted: false`; one tap in Privacy and data; contacts are deleted at once |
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
- Chat is checked for scam language (advance fees, OTP requests) and the reader sees a warning; there is no general content moderation yet.
- Verification photos sit in the same storage bucket as task photos; move them to a private bucket with short-lived signed read URLs before scale.
- Rate limits are per instance (in memory); a shared store is needed when running more than one instance.
