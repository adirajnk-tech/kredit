# Architecture Decision Records

An ADR records one significant technical decision: the context, the choice, and its consequences. ADRs are never edited after acceptance; a new ADR supersedes an old one. Template: [template.md](template.md).

| # | Decision | Status |
|---|---|---|
| [0001](0001-modular-monolith-clean-architecture.md) | Modular monolith with clean architecture | Accepted |
| [0002](0002-technology-stack.md) | TypeScript, Node.js 22, Fastify, Zod, Vitest, Biome | Accepted |
| [0003](0003-postgres-drizzle-portable-hosting.md) | PostgreSQL with Drizzle, portable free hosting (Render + Supabase) | Accepted |
| [0004](0004-pilot-payments-upi-reference.md) | Pilot payments by direct UPI with reference and confirmation | Accepted |
| [0005](0005-karma-is-reputation-not-credit.md) | Karma is a reputation score, not a credit score | Accepted |
| [0006](0006-authentication.md) | Firebase for sign-in, KREDIT-issued tokens for the API | Accepted |
| [0007](0007-karma-as-append-only-ledger.md) | Karma as an append-only ledger computed on read | Accepted |
| [0008](0008-layered-fraud-defence.md) | Layered, rule-based fraud defence with humans in the loop | Accepted |
| [0009](0009-separate-admin-portal.md) | A separate, invite-only admin portal with its own accounts and 2FA | Accepted |
| [0010](0010-app-sign-in-through-website.md) | The apps sign in through the website with a one-time PKCE code | Accepted |
