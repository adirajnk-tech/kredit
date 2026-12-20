# 0007. Karma as an append-only ledger computed on read

- Status: Accepted
- Date: 2026-12-20

## Context

Karma must be explainable to workers, auditable by admins and later by partners, resistant to tampering, and must decay over 30 days.

## Decision

- Every Karma change is a row in `karma_events` with `source`, `source_id`, `points`, `weights` and a human-readable `reason`. Rows are never updated or deleted.
- Stored points exclude age decay. The 30-day score is computed when read (`scoreFromLedger`), so decay needs no batch job.
- Idempotency: one `job` event per task per worker; reliability events are unique per source.

## Alternatives considered

- **A `karma` column updated in place:** fast, but unexplainable and easy to corrupt.
- **Nightly recomputation only:** stale scores, and needs a scheduler.

## Consequences

- Corrections are new `admin_adjustment` events, visible in the history.
- Reads scan at most 30 days of events per user, cheap at pilot scale. A snapshot cache can be added without changing the ledger.
