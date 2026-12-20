# Karma

Karma answers one question for a customer: **how good is this worker right now?** The Work Passport answers a different one: **what has this worker done in total?** Keeping them separate lets Karma react quickly (a worker who slips this month drops) while the Passport rewards years of honest work.

All numbers below live in [`karma-policy.ts`](../../apps/api/src/modules/karma/domain/karma-policy.ts). The formulas are in [`karma-engine.ts`](../../apps/api/src/modules/karma/domain/karma-engine.ts) and are covered by [`karma-engine.test.ts`](../../apps/api/src/modules/karma/domain/karma-engine.test.ts).

## Principles

1. **No payment, no Karma.** Only jobs whose payment the worker confirmed can earn points.
2. **Faking must cost more than it earns.** Small jobs, repeated pairs, new accounts and shared devices are worth little or nothing.
3. **Every point is explainable.** Karma is a ledger of events with reasons; the score is computed, never stored.
4. **Recent work matters most.** Events fade over 30 days.
5. **It is a reputation, not a credit score.** See [ADR 0005](../adr/0005-karma-is-reputation-not-credit.md).

## When events are written

```mermaid
flowchart LR
    P["Worker confirms payment"] -->|"on time and GPS within 300 m"| OT["+5 on_time"]
    R["Customer rates a paid job"] --> J["job event<br/>base × value × rater × repeat"]
    NS["Customer reports no-show"] --> N["-15 no_show"]
    D["Admin resolves dispute"] -->|party at fault| DL["-25 dispute"]
    A["Admin adjustment"] --> AA["± up to 200<br/>admin_adjustment"]
    EV["Leader completes a community event"] --> EK["+1 to 20 event<br/>capped 50 per 30 days"]
```

## Points for a job

```
points = base(stars) × w_value × w_rater × w_repeat      (rounded to 2 decimals)
```

| Factor | Rule | Why |
|---|---|---|
| `base` | 5★ 50, 4★ 40, 3★ 30, 2★ −10, 1★ −20 | The pitch's "rating × 10", with real penalties for bad work |
| `w_value` | < ₹100: 0 · ₹100+: 0.6 · ₹500+: 1.0 · ₹2,000+: 1.2 | Tiny fake jobs earn nothing; bigger jobs carry more trust |
| `w_rater` | 0.3 if the rater's account is under 14 days old or this is their first paid job · 1.2 if the rater's own Karma ≥ 600 · else 1.0 · then ×0.5 if the rater's last 5+ ratings were all the same value | Throwaway accounts and rubber-stamp raters count less |
| `w_repeat` | 1.0, 0.5, then 0 for the 1st, 2nd, 3rd+ paid job between the same pair in 30 days | Two friends cannot farm each other |

**Blocks** (the job earns 0 and the reason is stored in `weights.blockedBy`):

| Block | Rule | Also |
|---|---|---|
| `shared_device` | Customer and worker have signed in on the same device | Flags both accounts |
| `shared_upi` | Customer paid from the worker's own UPI ID | Flags both accounts |
| `daily_cap` | Worker already has 8 Karma-earning jobs today (India time) | |

### Worked example

Anita (account 2 months old, 3 earlier paid jobs, Karma 200) pays Ravi ₹800 and rates 5★. It is their first job together.

`50 × 1.0 × 1.0 × 1.0 = 50 points`. If Ravi also started within 15 minutes of the scheduled time and within 300 m of the pin: `+5`.

If Anita hires Ravi again next week: `50 × 1.0 × 1.0 × 0.5 = 25`. A third time that month: `0`.

## The score

```
score = clamp(0, 1000, round( Σ points × w_age ))
w_age = 1 − 0.5 × (age in days / 30)   for events younger than 30 days, else 0
```

| Band | Score |
|---|---|
| `new` | 0–99 |
| `rising` | 100–299 |
| `trusted` | 300–599 |
| `top` | 600–1,000 |

A frozen account (`users.karma_frozen`) keeps its ledger but is hidden from matching, and its public card shows "under review".

## Work Passport

Computed from confirmed payments and ratings: lifetime paid jobs, lifetime earnings (private to the worker), paid jobs in the last 7 days, first job date, jobs per category, average stars, number of ratings, disputes lost.

## Changing the policy

1. Edit `karma-policy.ts`.
2. Update `karma-engine.test.ts` with the new expected values.
3. Update this page.
4. Note it in the pull request: past events keep their stored points (the ledger is history); only new events use the new weights.

## Fraud defence

Karma rules make faking expensive; the risk engine catches what gets through (GPS spoofing, too-fast jobs, collusion rings) and puts accounts on hold for review. See [fraud-and-risk.md](fraud-and-risk.md).

## Planned

- `karma_snapshots` cache when read volume needs it.
