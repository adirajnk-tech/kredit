# @kredit/api

The KREDIT backend service. Project overview, diagrams and setup are in the [root README](../../README.md); design detail is in [docs/](../../docs/README.md).

```bash
pnpm dev          # start with reload (needs .env, see .env.example)
pnpm test         # unit + integration tests
pnpm build        # compile to dist/
pnpm db:generate  # new migration after a schema change
pnpm db:migrate   # apply migrations
pnpm db:seed      # load categories
```

Entry points: [`src/main.ts`](src/main.ts) (process), [`src/app.ts`](src/app.ts) (HTTP app), [`src/container.ts`](src/container.ts) (wiring).
