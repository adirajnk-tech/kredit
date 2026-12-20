# Testing strategy

| Level | Where | What | Speed |
|---|---|---|---|
| Unit | `apps/api/src/**/*.test.ts`, next to the code | Pure domain: Karma formula and decay, bands, ranking, state machine, job codes | milliseconds |
| Integration | `apps/api/test/integration/*.test.ts` | The real HTTP app, real SQL, real migrations, driven with `app.inject` | seconds |
| Contract | `/docs/json` | OpenAPI generated from the same Zod schemas that validate requests | n/a |

## Databases in tests

[`test/support/test-app.ts`](../../apps/api/test/support/test-app.ts) gives every test file a fresh database:

- **Default:** [PGlite](https://pglite.dev), Postgres compiled to WebAssembly, in memory. No Docker, runs anywhere.
- **`TEST_DATABASE_URL` set:** a throwaway database on a real Postgres server, created and dropped per file. CI runs the suite both ways, so the production driver, row locks and pooling are covered.

## Time

Tests inject a `FixedClock` and move it (`clock.advance(31 * DAY_MS)`) to test decay, expiry, the no-show window and the 48-hour rating reveal.

## Helpers

[`test/support/scenario.ts`](../../apps/api/test/support/scenario.ts) builds actors and runs whole flows (`makeWorker`, `makeCustomer`, `makeAdmin`, `runJobToCompletion`, `runPaidRatedJob`) so each test states only what it is about.

## Rules

- Every requirement in the SRS has at least one test; the [traceability table](../srs/SRS.md#9-traceability) maps them.
- Bug fixes start with a failing test.
- Changes to `karma-policy.ts` must update `karma-engine.test.ts` and [karma.md](../product/karma.md).
- Never skip or weaken a test to make CI green.
