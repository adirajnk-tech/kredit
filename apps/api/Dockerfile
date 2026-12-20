# syntax=docker/dockerfile:1.7
# Build from the repository root:  docker build -f apps/api/Dockerfile -t kredit-api .

FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /repo

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter @kredit/api...
COPY apps/api apps/api
RUN pnpm --filter @kredit/api build \
 && pnpm --filter @kredit/api deploy --prod --legacy /out

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup -S kredit && adduser -S kredit -G kredit
COPY --from=build --chown=kredit:kredit /out ./
USER kredit
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:${PORT:-3000}/health/live || exit 1
# Apply migrations and reference data, then start. Both steps are idempotent.
CMD ["sh", "-c", "node dist/infrastructure/database/migrate.js && node dist/infrastructure/database/seed.js && node dist/main.js"]
