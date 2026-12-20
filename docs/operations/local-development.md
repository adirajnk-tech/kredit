# Local development

## Prerequisites

- Node.js 22 (`.nvmrc`), pnpm 10 (`corepack enable`)
- Docker for Postgres, or any local PostgreSQL 14+

## Setup

```bash
pnpm install
docker compose up -d
cp apps/api/.env.example apps/api/.env
pnpm db:migrate
pnpm db:seed
pnpm dev            # http://localhost:3000, Swagger UI at /docs
```

## Everyday commands

| Command | Does |
|---|---|
| `pnpm dev` | API with reload on save |
| `pnpm test` | All tests (no Docker needed) |
| `pnpm --filter @kredit/api test:watch` | Tests in watch mode |
| `pnpm typecheck` | Strict TypeScript |
| `pnpm lint` / `pnpm format` | Biome check / format |
| `pnpm db:generate` | Create a migration after editing the schema |
| `pnpm db:migrate` | Apply migrations |
| `pnpm db:seed` | Load or refresh categories |
| `docker compose --profile full up --build` | Run the API in its production container |

## Walk through a full job

With `AUTH_DEV_LOGIN=true`, `dev:<phone>` is accepted as an ID token. Job codes come from `GET /tasks/:id/codes` as the customer.

```bash
API=http://localhost:3000/v1
json='content-type: application/json'
signin() { curl -s -X POST $API/auth/sign-in -H "$json" -d "{\"idToken\":\"dev:$1\",\"device\":{\"fingerprint\":\"dev-$1\"}}" | jq -r .accessToken; }

W=$(signin +919800000002)   # worker
C=$(signin +919800000001)   # customer

# Worker profile
curl -s -X PATCH $API/me -H "$json" -H "authorization: Bearer $W" -d '{"displayName":"Ravi Naik"}'
curl -s -X PUT $API/me/worker-profile -H "$json" -H "authorization: Bearer $W" \
  -d '{"skills":["plumber"],"radiusKm":5,"location":{"lat":15.4989,"lng":73.8278},"upiVpa":"ravi@okaxis"}'
curl -s -X PUT $API/me/availability -H "$json" -H "authorization: Bearer $W" -d '{"isAvailable":true}'

# Customer posts and offers
curl -s -X PATCH $API/me -H "$json" -H "authorization: Bearer $C" -d '{"displayName":"Anita"}'
TASK=$(curl -s -X POST $API/tasks -H "$json" -H "authorization: Bearer $C" \
  -d "{\"categorySlug\":\"plumber\",\"title\":\"Sink leak\",\"location\":{\"lat\":15.4909,\"lng\":73.8278},\"budgetPaise\":80000,\"scheduledFor\":\"$(date -u -d '+1 hour' +%FT%TZ)\"}" | jq -r .id)
WID=$(curl -s $API/tasks/$TASK/suggested-workers -H "authorization: Bearer $C" | jq -r '.items[0].workerId')
curl -s -X POST $API/tasks/$TASK/offers -H "$json" -H "authorization: Bearer $C" -d "{\"workerIds\":[\"$WID\"]}"

# Worker accepts, starts, completes
OFFER=$(curl -s $API/offers -H "authorization: Bearer $W" | jq -r '.items[0].offer.id')
curl -s -X POST $API/offers/$OFFER/accept -H "authorization: Bearer $W"
START=$(curl -s $API/tasks/$TASK/codes -H "authorization: Bearer $C" | jq -r .startCode)
curl -s -X POST $API/tasks/$TASK/start -H "$json" -H "authorization: Bearer $W" -d "{\"code\":\"$START\"}"
FINISH=$(curl -s $API/tasks/$TASK/codes -H "authorization: Bearer $C" | jq -r .finishCode)
curl -s -X POST $API/tasks/$TASK/complete -H "$json" -H "authorization: Bearer $W" -d "{\"code\":\"$FINISH\"}"

# Pay, confirm, rate
curl -s -X POST $API/tasks/$TASK/payment -H "$json" -H "authorization: Bearer $C" -d '{"amountPaise":80000,"upiReference":"412345678901"}'
curl -s -X POST $API/tasks/$TASK/payment/confirm -H "$json" -H "authorization: Bearer $W" -d '{"received":true}'
curl -s -X POST $API/tasks/$TASK/ratings -H "$json" -H "authorization: Bearer $C" -d '{"stars":5,"tags":["on_time"]}'
curl -s $API/me/karma -H "authorization: Bearer $W" | jq '{score, band, events}'
```

## Admin portal locally

The quickest way needs no Docker and no accounts. In two terminals:

```bash
pnpm --filter @kredit/api dev:local     # API on http://localhost:3000 with an embedded database
pnpm --filter @kredit/admin dev         # admin portal on http://localhost:5174
```

`dev:local` keeps its data in `apps/api/.local-db` and, on first start, prints a one-time owner
invite link. Open it, scan the QR with an authenticator app, choose a password, and you are in.
Delete `apps/api/.local-db` to start fresh.

With the Docker database instead, run `pnpm --filter @kredit/api admin:invite-owner you@example.com`
after `pnpm dev` has applied the migrations.
