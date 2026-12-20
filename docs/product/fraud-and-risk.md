# Fraud and risk

KREDIT's value is that Karma can be trusted. This page explains how the platform defends it. Code: [`trust-safety/domain/risk-rules.ts`](../../apps/api/src/modules/trust-safety/domain/risk-rules.ts), [`collusion-graph.ts`](../../apps/api/src/modules/trust-safety/domain/collusion-graph.ts), [`application/risk.ts`](../../apps/api/src/modules/trust-safety/application/risk.ts). Decision: [ADR 0008](../adr/0008-layered-fraud-defence.md).

## How the big platforms do it

| Practice | Where it comes from | What KREDIT does |
|---|---|---|
| Human-readable rules that run on every event | Uber's rule engines (Mastermind) and RADAR rule generation | Small pure rule functions in `risk-rules.ts`, each returning a signal |
| Statistical anomaly detection | Uber RADAR compares activity with a forecast and flags large deviations | Daily z-score of each worker's paid jobs against their own 14-day history |
| Graph analysis of who transacts with whom | Standard collusion and fraud-ring detection in marketplaces | Nightly union-find clustering of the hiring graph, insularity score, reciprocal-hiring check |
| Device and identity linking | Ride-hailing and delivery apps tie accounts to devices and payment instruments | Hashed device fingerprints; one UPI ID per worker; shared device or UPI blocks Karma |
| Location integrity | Ride apps detect GPS spoofing through impossible speeds and mock-location flags | Impossible-travel speed check, Android mock-location flag, distance from task pin |
| Proof of presence | Delivery and home-service apps use OTP handovers | Customer-held start and finish codes |
| Humans in the loop | RADAR sends top anomalies to analysts and logs every decision | Flags go to an admin queue; holds are reversible; every admin action is audited |
| Economic friction | Marketplaces make fraud cost more than it pays | Minimum job value, repeat-pair cap, new-rater discount, daily cap |

Sources: [Uber Engineering, Project RADAR](https://eng.uber.com/blog/project-radar-intelligent-early-fraud-detection/).

## The pipeline

```mermaid
flowchart LR
    E["Events<br/>location report, job start,<br/>payment confirm, nightly jobs"] --> R["Rules<br/>pure functions"]
    R -->|signal| F["Flag<br/>rule, severity, source"]
    F --> S["Risk score<br/>low 1, medium 3, high 6"]
    S -->|"score ≥ 3"| W["Watch<br/>ranked 20% lower"]
    S -->|"score ≥ 6"| H["Hold<br/>Karma frozen,<br/>hidden from matching"]
    H --> A["Admin review<br/>dismiss or action,<br/>unfreeze or suspend"]
    W --> A
```

Flags are de-duplicated per user, rule and source (for example per task), so one incident counts once.

## Real-time rules

| Rule | Trigger | Severity |
|---|---|---|
| `impossible_travel` | Two location reports more than 2 km apart imply more than 120 km/h | high |
| `mock_location` | The app reports Android's mock-location flag | high |
| `start_far_from_task` | Job started more than 1 km from the task pin | medium |
| `job_too_fast` | A paid job of ₹500 or more finished in under 5 minutes | medium |
| `amount_mismatch` | Recorded payment above 3× or below 0.3× the budget | low |
| `new_account_burst` | 5 or more paid jobs within 3 days of joining | medium |
| `shared_device` / `shared_upi` | Customer and worker share a device or UPI ID (also blocks Karma) | medium |

## Nightly jobs

Run by the [scheduled workflow](../../.github/workflows/scheduled-jobs.yml).

| Job | Method | Flag |
|---|---|---|
| `detect-collusion` | Build the graph of confirmed paid jobs in the last 30 days. Cluster accounts joined by 2 or more jobs (union-find). A cluster of 3 to 8 accounts is a ring when at least 70% of its members' jobs stay inside it, it has 4 or more internal jobs, and at least one member both hires and works inside the group. | `collusion_ring` (high) on every member |
| `detect-collusion` | Pairs where each side has hired the other | `reciprocal_hiring` (medium) |
| `detect-volume-anomalies` | Today's paid jobs per worker vs mean and standard deviation of the previous 14 days; flag at z ≥ 3 with at least 6 jobs | `volume_spike` (medium) |

The role-swap condition matters: a worker with five loyal villa customers forms a "closed" star too, but that is honest business. Fake rings move Karma around by taking turns as customer and worker.

## Review and reversal

- Admin portal > person (`GET /admin/v1/users/:id/risk`) shows the score, tier and every flag with details.
- Admin portal > Risk flags (`POST /admin/v1/flags/:id/review`) dismisses or actions a flag; dismissed flags stop counting.
- `POST /admin/v1/users/:id/karma-freeze` unfreezes after review; `.../status` suspends for confirmed fraud.
- Automatic holds are written to the audit log as `risk.auto_hold`.

## Tuning

All thresholds are in `RISK_POLICY` and `RING_POLICY`. After the pilot, measure precision (flags that admins actioned ÷ all flags) per rule and adjust; a rule below about 50% precision should be relaxed or removed so honest workers are not harassed.
