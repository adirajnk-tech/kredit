# Task lifecycle

Code: [`jobs/domain/task.ts`](../../apps/api/src/modules/jobs/domain/task.ts). Every status change goes through `assertTransition`, so an illegal jump fails with `422 task_state`.

```mermaid
stateDiagram-v2
    [*] --> open
    open --> offered: customer sends offers
    offered --> offered: more offers (max 3 pending)
    offered --> open: all declined or expired
    offered --> assigned: first worker accepts
    assigned --> in_progress: worker enters start code
    assigned --> open: customer reports no-show
    in_progress --> completed: worker enters finish code
    completed --> paid: worker confirms UPI payment
    paid --> closed: both sides rated
    open --> cancelled: customer cancels
    offered --> cancelled: customer cancels
    assigned --> cancelled: customer cancels
    in_progress --> disputed
    completed --> disputed
    paid --> disputed
    disputed --> paid: admin
    disputed --> closed: admin
    disputed --> cancelled: admin
```

| Status | Who acts next | Timers |
|---|---|---|
| `open` | Customer picks workers | |
| `offered` | Workers accept or decline | Offers expire after 15 min (cron) |
| `assigned` | Worker arrives, customer reads start code | No-show can be reported 30 min after scheduled time |
| `in_progress` | Worker works, customer reads finish code | 5 wrong codes lock the task |
| `completed` | Customer pays by UPI and records UTR | Dispute window 48 h |
| `paid` | Both rate | Ratings reveal after both rate or 48 h |
| `closed` | Nobody | Final |
| `cancelled` | Nobody | Final |
| `disputed` | Admin | |

## Payment sub-flow

```mermaid
stateDiagram-v2
    [*] --> reported: customer records UTR
    reported --> confirmed: worker says received
    reported --> disputed: worker says not received
    disputed --> confirmed: admin, task to paid
    disputed --> rejected: admin, task cancelled
```

## Concurrency

Accepting an offer, sending offers, reporting payment, confirming payment, rating, no-show and dispute resolution all lock the task row (`SELECT … FOR UPDATE`) inside one transaction. Two simultaneous accepts: the second sees `status = assigned` and gets `422 offer_closed`.
