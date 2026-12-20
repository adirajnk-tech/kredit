# 0008. Layered, rule-based fraud defence with humans in the loop

- Status: Accepted
- Date: 2026-12-20

## Context

Karma is only valuable if it is hard to fake. Early on there is no labelled fraud data to train a model, the team is small, and false positives hurt real low-income workers.

## Decision

Follow the pattern large marketplaces describe publicly (for example Uber's RADAR): readable rules and simple statistics first, graph analysis for collusion, and human review before any lasting consequence.

- Real-time rules raise **flags** with a severity. Flags are de-duplicated per source.
- A **risk score** (sum of open flag weights) gives a tier: `clear`, `watch` (ranked lower), `hold` (Karma frozen, hidden from matching).
- **Nightly jobs** detect collusion rings (union-find clustering with insularity and role-swap checks), reciprocal hiring and daily volume anomalies (z-score).
- **Admins** review flags, reverse holds and suspend; every action is audited.

## Alternatives considered

- **Machine-learning model now:** no labels yet; opaque decisions are hard to explain to workers.
- **Automatic bans:** fast but unfair to honest workers with GPS glitches.

## Consequences

- Every decision is explainable ("held because of impossible_travel at 10:42").
- Flag outcomes become labels; after the pilot they can train a model, keeping the same flag interface.
- Thresholds need tuning with real data; precision per rule should be reviewed monthly.
