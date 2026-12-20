# Contributing

## Workflow

1. Create a branch from `main`: `feat/<topic>`, `fix/<topic>`, `docs/<topic>`.
2. Make the change with tests and docs (see the checklist below).
3. Run `pnpm lint && pnpm typecheck && pnpm test`.
4. Open a pull request. CI must pass. Merge with squash.

## Commit messages

[Conventional Commits](https://www.conventionalcommits.org): `feat(jobs): allow rescheduling`, `fix(karma): …`, `docs: …`, `test: …`, `chore: …`.

## Pull request checklist

- [ ] Requirement added or updated in [docs/srs/SRS.md](docs/srs/SRS.md) if behaviour changed
- [ ] Domain logic in `domain/` with unit tests
- [ ] Use case in `application/`, persistence behind a port
- [ ] Integration test in `apps/api/test/integration/`
- [ ] Migration generated with `pnpm db:generate` if the schema changed (CI checks this)
- [ ] Docs updated; ADR added for architectural choices
- [ ] No secrets, no personal data in code, logs or fixtures

## Code rules

- Follow the layer rules in [docs/architecture/overview.md](docs/architecture/overview.md). `domain/` never imports frameworks.
- Money in paise, time from the injected `Clock`, IDs from `newId()`.
- Throw `AppError` subclasses from use cases; never build HTTP responses there.
- Return data to clients through presenters when a type has private fields.
- Keep business numbers in policy objects (`KARMA_POLICY`, `MATCHING_POLICY`, `TASK_POLICY`), not scattered literals.
- Prefer clear names over comments; comment the *why*.
