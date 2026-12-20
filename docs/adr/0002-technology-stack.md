# 0002. TypeScript, Node.js 22, Fastify, Zod, Vitest, Biome

- Status: Accepted
- Date: 2026-12-20

## Context

The mobile and web app will be built with Expo (React Native, TypeScript). The team is small and benefits from one language and shared types across client and server.

## Decision

| Concern | Choice |
|---|---|
| Language | TypeScript (strict, `noUncheckedIndexedAccess`) |
| Runtime | Node.js 22 LTS, ES modules |
| HTTP | Fastify 5 |
| Validation and OpenAPI | Zod 4 with `fastify-type-provider-zod`, `@fastify/swagger` |
| Tokens | `jose` |
| Tests | Vitest, PGlite for in-memory Postgres |
| Lint and format | Biome |
| Package manager | pnpm workspaces (monorepo ready for `apps/mobile` and `packages/*`) |

## Alternatives considered

- **NestJS:** batteries included, but heavy decorators and DI container hide the clean-architecture seams this project wants to keep explicit.
- **Express:** ubiquitous but slower, no schema-first validation, weaker typing.
- **Go or Kotlin:** strong backends, but a second language next to the TypeScript app.
- **ESLint + Prettier:** fine, but Biome is one fast tool with one config.

## Consequences

- One schema per endpoint validates input and documents the API.
- The app can later import generated API types from a shared package.
