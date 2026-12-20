# Architecture overview

This page explains how the backend is put together and the rules that keep it clean as it grows. Decisions and their reasons are in the [ADRs](../adr/README.md).

## 1. Context

```mermaid
flowchart LR
    W["Worker"] --> APP["KREDIT app"]
    C["Customer"] --> APP
    AD["KREDIT team"] --> CFA["Cloudflare Access<br/>allow-list"] --> ADMIN["Admin portal<br/>apps/admin, own URL"]
    APP --> API["KREDIT API"]
    ADMIN -->|"/admin/v1, staff tokens + 2FA"| API
    APP --> FB["Firebase Auth"]
    API --> FB
    API --> PG[("PostgreSQL")]
    CRON["GitHub Actions cron"] --> API
```

## 2. Style: modular monolith with clean architecture

One deployable service keeps operations free and simple for a small team. Inside, code is split by **business capability** (module) and by **layer**. Modules can later be extracted into services along the same seams if scale demands it. See [ADR 0001](../adr/0001-modular-monolith-clean-architecture.md).

### Layers and the dependency rule

```mermaid
flowchart TB
    http["http/<br/>routes, request schemas"] --> application
    application["application/<br/>use cases, ports"] --> domain["domain/<br/>entities, policies, pure functions"]
    infrastructure["infrastructure/<br/>Drizzle repositories, Firebase, JWT"] --> application
    infrastructure --> domain
    composition["container.ts<br/>(composition root)"] --> infrastructure
    composition --> application
```

**Source code dependencies point inwards only.** The domain imports nothing from outer layers. Use cases talk to the outside world only through **ports** (TypeScript interfaces). Adapters in `infrastructure/` implement those ports. `container.ts` is the only file that connects ports to adapters.

| Layer | Contains | Allowed imports |
|---|---|---|
| `domain/` | Types, state machines, policies, pure calculations | `shared/domain` |
| `application/` | Use cases (plain async functions), port interfaces | `domain`, `shared`, `src/application` |
| `infrastructure/` | Adapters: database repositories, identity verifiers, token service | Anything except `http/` |
| `http/` | Fastify plugins, Zod schemas, presenters | `application`, `shared/http` |

### Modules

| Module | Responsibility | Main use cases |
|---|---|---|
| `identity` | Who you are | `signIn`, `refreshSession`, `signOut` |
| `users` | Your profile and permissions you gave | `getMe`, `updateProfile`, `upsertWorkerProfile`, `setAvailability`, `recordConsent`, `syncContacts`, `deleteAccount` |
| `catalog` | What services exist | `listCategories` |
| `jobs` | A task from post to finish | `postTask`, `sendOffers`, `respondToOffer`, `startTask`, `completeTask`, `reportNoShow`, `cancelTask`, `expireOffers`, chat |
| `matching` | Who should get the task | `rankCandidates` (domain, v2 with score breakdown), `statistics` (Bayesian average, Beta posterior, upper confidence bound, Wilson bound), `CandidateFinder` (port) |
| `payments` | Proof that money moved | `getPaymentInstructions`, `reportPayment`, `confirmPayment` |
| `ratings` | Blind two-sided feedback | `submitRating`, `getTaskRatings`, `listReceivedRatings` |
| `karma` | Reputation | `awardJobKarma`, `recordReliabilityEvent`, `getKarmaSummary`, `getWorkPassport`, `getPublicWorkerCard` |
| `trust-safety` | Fraud and fairness | `raiseDispute`, `resolveDispute`, admin actions, flags, audit, risk engine (`raiseSignals`, `userRisk`, `recordLocation`, `detectCollusion`, `detectVolumeAnomalies`) |
| `events` | Community events | `createEvent`, `joinEvent`, `getEventCodes`, `checkIn`, `completeEvent` |
| `notifications` | Telling people what changed | `notifyAfterCommit`, `Notifier` port (log or Expo push) |
| `uploads` | Task photos | `requestUpload`, `assertOwnedUrls`, `FileStorage` port (disabled or Supabase) |
| `system` | Running the service | health checks, scheduled jobs |

Modules call each other only through application functions or domain exports, never through another module's infrastructure. Example: `ratings` calls `karma/application.awardJobKarma` inside its own transaction.

## 3. Key building blocks

### AppContext

Every use case receives an `AppContext` ([`src/application/context.ts`](../../apps/api/src/application/context.ts)):

```ts
interface AppContext {
  repos: Repositories;   // non-transactional reads
  uow: UnitOfWork;       // transactional writes
  clock: Clock;          // injected time
  identity: IdentityVerifier;
  tokens: AccessTokenService;
  settings: { hashPepper; refreshTokenTtlDays; publicBaseUrl };
}
```

and, for authenticated calls, an `Actor` (`{ userId, roles }`). Use cases are plain functions such as `confirmPayment(ctx, actor, taskId, input)`, which keeps them trivial to call from HTTP, a job runner, or a test.

### Unit of Work

`ctx.uow.run(async (repos) => { ... })` runs the callback in one database transaction with repositories bound to that transaction. Rows that decide a state change are read with `findByIdForUpdate` (`SELECT … FOR UPDATE`), which serialises concurrent requests on the same task. This is what guarantees that two workers accepting the same task at the same moment cannot both win.

A subtle rule: work that must persist even when the use case throws (failed code attempts, refresh-token reuse revocation) is written **outside** the transaction, because a throw rolls the transaction back.

### Errors

Use cases throw subclasses of `AppError` ([`shared/domain/errors.ts`](../../apps/api/src/shared/domain/errors.ts)). The HTTP error handler maps them:

| Error | HTTP |
|---|---|
| `ValidationError` (and Zod failures) | 400 |
| `UnauthenticatedError` | 401 |
| `ForbiddenError` | 403 |
| `NotFoundError` | 404 (also used to hide resources you may not see) |
| `ConflictError` | 409 |
| `BusinessRuleError` (has a `rule` name) | 422 |
| `RateLimitedError` | 429 |

### Configuration

[`config/env.ts`](../../apps/api/src/config/env.ts) validates all environment variables once at startup with Zod and refuses unsafe combinations (for example dev login in production).

### Time

All time comes from the `Clock` port. Tests use `FixedClock` to move through days and check decay, expiry and windows deterministically.

## 4. Request flow

1. Fastify assigns a request id (or uses `x-request-id`).
2. Helmet headers, CORS and rate limiting run.
3. `authenticate` verifies the bearer JWT and sets `request.actor`.
4. Zod validates params, query and body.
5. The route calls one use case.
6. The use case checks permissions on the specific object (object-level authorisation), applies domain rules and persists through ports.
7. The route maps the result through a presenter (where private fields exist) and returns JSON.
8. Any thrown error becomes an RFC 9457 problem document.

## 5. How to add a feature

1. Write or update the requirement in the [SRS](../srs/SRS.md).
2. Domain first: types and pure rules with unit tests next to them.
3. Add or extend a port in `application/ports.ts`, then the use case.
4. Implement the port in `infrastructure/`. If the schema changes, edit `infrastructure/database/schema/*.ts` and run `pnpm db:generate`.
5. Register the repository in `infrastructure/database/repositories.ts` and the `Repositories` interface.
6. Expose it in `http/routes.ts` with Zod schemas, and register the plugin in `app.ts` if it is a new module.
7. Add an integration test in `apps/api/test/integration/`.
8. Update docs, and write an ADR if you made an architectural choice.

## 6. Scaling path

| Pressure | Step |
|---|---|
| Cold starts annoy users | Move the API to a paid always-on instance (about USD 7 a month) |
| Many workers per area | Add PostGIS and a GiST index; replace `DrizzleCandidateFinder` only |
| Karma reads get heavy | Add a `karma_snapshots` cache refreshed nightly and after each event |
| Background work grows | Add a job queue (for example pg-boss on the same Postgres) |
| Realtime chat | Supabase Realtime or WebSockets in a separate module |
| A module needs its own team or scale | Extract it as a service along its port boundary |
