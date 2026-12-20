# Matching

When a customer opens "suggested workers" for a task, the API finds eligible workers and ranks them. Since v0.5 the response carries only `rank` and plain `reasons` (for example "Very close to you"); the score and its breakdown stay on the server so the ranking cannot be gamed. Code: [`ranking.ts`](../../apps/api/src/modules/matching/domain/ranking.ts) (pure) and [`drizzle-candidate-finder.ts`](../../apps/api/src/modules/matching/infrastructure/drizzle-candidate-finder.ts) (SQL).

## Who is eligible

- Not on risk hold (see [fraud-and-risk.md](fraud-and-risk.md)).
- Worker profile is available and lists the task's category in `skills`.
- Account is `active` and Karma is not frozen.
- Not the customer themself, and not already offered this task.
- Within the worker's own radius **and** within 10 km of the task.

Search uses a latitude/longitude bounding box in SQL, then exact haversine distance in code.

## Score

```
MatchScore = 0.30 × Karma + 0.20 × Quality + 0.15 × Reliability + 0.15 × TrustLink
           + 0.10 × PaidThisWeek + 0.10 × Nearness          (× 0.8 if the worker is on risk watch)
```

| Term | How it is computed | Why this method |
|---|---|---|
| `Karma` | 30-day Karma / 1,000 | Recent, fraud-resistant quality |
| `Quality` | Upper confidence bound of a Beta posterior on the share of 4–5★ paid jobs: mean + 1 standard deviation | A raw average lies with few ratings. The bound is optimistic when evidence is thin, so new workers get tried (exploration), and it converges to the true rate as ratings arrive (exploitation). This is the UCB idea from bandit algorithms. |
| `Reliability` | 0.4 × acceptance + 0.6 × completion, each a Laplace-smoothed rate: (successes + 1) / (trials + 2) | Rewards workers who answer offers and turn up, without punishing a newcomer for one miss |
| `TrustLink` | 1 if someone in the customer's contacts paid this worker and rated 4★+ | Social proof, the core KREDIT idea |
| `PaidThisWeek` | Paid jobs in the last 7 days, capped at 10, / 10 | Active, current workers |
| `Nearness` | 1 − distance / worker radius | Shorter travel, faster arrival |

Ties break by distance. Up to 20 workers are returned, each with its `scoreBreakdown`, so the app can explain why a worker is suggested ("Hired by your contact", "Very reliable").

Workers on risk **hold** are excluded; workers on **watch** are ranked 20% lower. See [fraud-and-risk.md](fraud-and-risk.md).

## What the worker sees about the customer

Offers include the customer's name and rating from workers, as a Bayesian average shrunk toward 4.0 with the weight of 5 ratings, so one unfair rating does not sink a new customer.

## Fair start for new workers

If none of the top 5 is a new worker (fewer than 5 lifetime paid jobs) and an eligible new worker exists further down, the best of them is moved into position 5. Without this, a new worker could never earn the first job that earns them Karma.

## Trust links and privacy

Contact matching only happens with contacts consent. The server stores `HMAC-SHA-256(pepper, "+91XXXXXXXXXX")` for each contact and for each user's own phone, so it can match the two sets without keeping raw numbers. The response only says `hiredByContact: true`; it never says which contact.
