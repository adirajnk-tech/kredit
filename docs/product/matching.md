# Matching

When a customer opens "suggested workers" for a task, the API finds eligible workers and ranks them. Code: [`ranking.ts`](../../apps/api/src/modules/matching/domain/ranking.ts) (pure) and [`drizzle-candidate-finder.ts`](../../apps/api/src/modules/matching/infrastructure/drizzle-candidate-finder.ts) (SQL).

## Who is eligible

- Worker profile is available and lists the task's category in `skills`.
- Account is `active` and Karma is not frozen.
- Not the customer themself, and not already offered this task.
- Within the worker's own radius **and** within 10 km of the task.

Search uses a latitude/longitude bounding box in SQL, then exact haversine distance in code.

## Score

```
MatchScore = 0.45 × K_norm + 0.20 × P_week + 0.20 × M_mutual + 0.15 × D_near
```

| Term | Meaning | Range |
|---|---|---|
| `K_norm` | 30-day Karma / 1,000 | 0..1 |
| `P_week` | Confirmed paid jobs in the last 7 days, capped at 10, / 10 | 0..1 |
| `M_mutual` | 1 if someone in the customer's contacts paid this worker and rated 4★ or more | 0 or 1 |
| `D_near` | 1 − distance / worker radius | 0..1 |

Ties break by distance. Up to 20 workers are returned.

## Fair start for new workers

If none of the top 5 is a new worker (fewer than 5 lifetime paid jobs) and an eligible new worker exists further down, the best of them is moved into position 5. Without this, a new worker could never earn the first job that earns them Karma.

## Trust links and privacy

Contact matching only happens with contacts consent. The server stores `HMAC-SHA-256(pepper, "+91XXXXXXXXXX")` for each contact and for each user's own phone, so it can match the two sets without keeping raw numbers. The response only says `hiredByContact: true`; it never says which contact.
