# 0003. PostgreSQL with Drizzle, portable free hosting

- Status: Accepted
- Date: 2026-12-20

## Context

Data is relational (tasks, offers, payments, ratings, a ledger) and needs transactions. The pilot must cost ₹0 and keep personal data in India where possible. Free tiers change, so we must be able to move.

## Decision

- **PostgreSQL** as the only datastore.
- **Drizzle ORM**: typed queries, schema in TypeScript, plain SQL migrations committed to the repository.
- **No PostGIS** in 0.1: latitude/longitude columns with a bounding-box prefilter and haversine distance. Works on every Postgres, including the in-memory one used in tests.
- **Hosting:** Supabase free Postgres in Mumbai; the API as a Docker image on Render's free web service; GitHub Actions for CI and the scheduler.

## Alternatives considered

- **Prisma:** popular, but heavier runtime and a separate schema language.
- **Firebase Firestore:** easy phone auth integration, but no SQL, joins or transactions across documents of the kind payments and ledgers need.
- **Neon** for Postgres: good free tier; a drop-in alternative by changing `DATABASE_URL`.
- **Render free Postgres:** expires after 30 days, unsuitable.

## Consequences

- Moving host or database means changing environment variables, not code.
- Geo search is fine for thousands of workers; switch the `CandidateFinder` adapter to PostGIS when needed.
- Free-tier behaviour (sleeping instance, pausing database) is documented in [deployment.md](../operations/deployment.md).
