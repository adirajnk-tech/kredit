# ADR 0009: A separate, invite-only admin portal

- Status: Accepted
- Date: 2026-12-20
- Supersedes: the `admin` app role from releases 0.1 and 0.2

## Context

Until 0.2, "admin" was a role on an ordinary app account. Admin screens lived inside the user app,
and admin endpoints sat under `/v1/admin` using the same tokens as workers and hosts. That has three
problems for a real launch:

1. **One stolen phone OTP is an admin takeover.** App accounts sign in with phone OTP only. SIM swap
   and OTP phishing are common in India, and the same weakness would give full access to every
   worker's data.
2. **The attack surface is public.** Anyone who installs the APK ships the admin code and can find
   the admin routes.
3. **The founders asked for it.** Admin must be a separate product on its own URL with no sign-up.

## Decision

- **Separate accounts.** Admin portal members live in `staff_accounts`, never in `users`. A person
  can be both, but the two logins are unrelated.
- **No sign-up, anywhere.** The API has no route that creates a staff account without an invite.
  The first owner invite is printed by a command (`pnpm --filter @kredit/api admin:invite-owner`)
  that needs production database credentials. After that, only owners invite people, by a one-time
  link that expires in 24 hours. Only the SHA-256 of the link token is stored.
- **Two factors on every sign-in.** Email + password (scrypt, N=2^17) + a TOTP code (RFC 6238,
  any authenticator app, ₹0). Codes cannot be replayed. Five wrong tries lock the account for 15
  minutes. TOTP secrets are encrypted with AES-256-GCM using `DATA_ENCRYPTION_KEY`, kept outside
  the database.
- **Separate tokens.** Staff tokens use a key derived separately from the app key and the audience
  `kredit-admin`, so an app token is rejected by `/admin/v1` and a staff token is rejected by `/v1`.
  Each request checks the session row, so sign-out, disabling a member and role changes take
  effect immediately. Sessions last 8 hours.
- **Least privilege.** Four roles: owner, ops, support, viewer (see `modules/staff/domain/permissions.ts`).
- **Masked by default.** Phone, email and UPI ID are masked in every admin view. Showing one in full
  is an explicit action with a reason, written to the audit log.
- **Everything audited.** Every staff action, sign-in, failed sign-in and lockout is in `audit_log`
  with `staff_id`.
- **Separate app.** `apps/admin` is a small React + Vite static site, hosted on its own unlinked URL
  (Cloudflare Pages) behind Cloudflare Access (free for up to 50 people), so the page itself does not
  load for anyone outside the allow-list. It is never published with the public website.

## Consequences

- The `admin` app role is gone. Migration 0002 removes it from existing users, and flag reviewers and
  dispute resolvers now reference staff accounts.
- Leaders (who run community events) are still an app role, granted from the portal.
- Losing `DATA_ENCRYPTION_KEY` means every staff member must be re-invited (their 2FA secrets can no
  longer be read). App users are not affected.
- If every owner loses their phone, recovery is `admin:invite-owner --force` from a machine with
  production credentials. This is deliberate: recovery needs the same access as the database.
