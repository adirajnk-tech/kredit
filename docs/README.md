# KREDIT documentation

Start with the [project README](../README.md) for the big picture. This folder holds the detail.

| Folder | What is inside | Start with |
|---|---|---|
| [`srs/`](srs/) | What the system must do: every requirement with an ID | [SRS.md](srs/SRS.md) |
| [`architecture/`](architecture/) | How the code is designed, the data model, the test strategy | [overview.md](architecture/overview.md) |
| [`product/`](product/) | Business rules: Karma, matching, fraud and risk, verification and safety, community events, rides, skills, place ratings, levels and voice, the task lifecycle | [karma.md](product/karma.md) |
| [`api/`](api/) | API conventions and the endpoint reference | [README.md](api/README.md) |
| [`operations/`](operations/) | Go-live checklist, configuration, local setup, deployment, runbook | [go-live.md](operations/go-live.md) |
| [`security/`](security/) | Privacy (DPDP), security controls, threat model | [privacy-and-security.md](security/privacy-and-security.md) |
| [`adr/`](adr/) | Architecture Decision Records: one file per decision | [README.md](adr/README.md) |
| [`roadmap.md`](roadmap.md) | What is done and what comes next | |
| [`launch-readiness.md`](launch-readiness.md) | Checklist by role, from code to a user-ready product | |

## Keeping docs true

- A pull request that changes behaviour updates the matching doc in the same pull request.
- A new architectural decision gets a new ADR; an old ADR is never rewritten, only marked superseded.
- Requirement IDs (`FR-…`, `NFR-…`) are stable. Retire an ID instead of reusing it.
