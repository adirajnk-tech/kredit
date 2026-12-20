# 0001. Modular monolith with clean architecture

- Status: Accepted
- Date: 2026-12-20

## Context

A small founding team must ship a pilot quickly at zero cost, but expects the product to grow into payments, partner APIs and credit partnerships. The code must stay understandable to new engineers and safe to change.

## Decision

Build **one deployable service** split into **business modules** (identity, users, catalog, jobs, matching, payments, ratings, karma, trust-safety, system). Each module has four layers: `domain` (pure rules), `application` (use cases and ports), `infrastructure` (adapters), `http` (routes). Dependencies point inwards. A single composition root (`container.ts`) wires adapters to ports.

## Alternatives considered

- **Microservices:** independent scaling and deploys, but many services cost money and operational time a pilot does not have.
- **Backend-as-a-service only (Supabase with row-level security and edge functions):** fastest start, but business rules (Karma, anti-gaming, state machine) would spread across SQL policies and functions, which is harder to test and to move.
- **Layered MVC without ports:** simpler at first, but couples business rules to the ORM and framework.

## Consequences

- Business rules are unit-tested without a database or HTTP server.
- Infrastructure (database, identity provider, payment provider) can be replaced in one place.
- Slightly more files per feature; the [architecture overview](../architecture/overview.md) explains where each piece goes.
- Modules can be extracted into services later along their port boundaries.
