import type { AppContext } from '../../../application/context.js';
import type { Repositories } from '../../../application/repositories.js';
import { DAY_MS } from '../../../shared/domain/clock.js';
import { newId } from '../../../shared/security/crypto.js';
import { findReciprocalPairs, findRings } from '../domain/collusion-graph.js';
import {
  impossibleTravel,
  type LocationReport,
  mockedLocation,
  RISK_POLICY,
  type RiskSignal,
  type RiskTier,
  riskScore,
  riskTier,
  volumeSpike,
} from '../domain/risk-rules.js';
import type { LocationPing } from './ports.js';

/**
 * Records signals as flags (once per user, rule and source) and puts an account on hold when its
 * open-flag weight crosses the threshold. A hold freezes Karma and hides the worker from matching
 * until an admin reviews: humans stay in the loop for every consequential action.
 */
export async function raiseSignals(
  repos: Repositories,
  now: Date,
  userId: string,
  sourceId: string | null,
  signals: (RiskSignal | null)[],
): Promise<RiskTier> {
  let raised = 0;
  for (const signal of signals) {
    if (!signal) continue;
    if (await repos.flags.exists(userId, signal.rule, sourceId)) continue;
    await repos.flags.raise({
      id: newId(),
      userId,
      rule: signal.rule,
      severity: signal.severity,
      sourceId,
      details: signal.details,
      createdAt: now,
    });
    raised++;
  }
  const tier = riskTier(riskScore(await repos.flags.openSeverities(userId)));
  if (raised > 0 && tier === 'hold') {
    const user = await repos.users.findById(userId);
    if (user && !user.karmaFrozen) {
      await repos.users.update(userId, { karmaFrozen: true }, now);
      await repos.audit.record({
        id: newId(),
        actorId: null,
        action: 'risk.auto_hold',
        targetType: 'user',
        targetId: userId,
        details: { reason: 'Open fraud flags crossed the hold threshold' },
        now,
      });
    }
  }
  return tier;
}

export async function userRisk(repos: Repositories, userId: string) {
  const score = riskScore(await repos.flags.openSeverities(userId));
  return { score, tier: riskTier(score) };
}

/**
 * Stores a location report and checks it against the previous one (impossible travel and mock
 * locations). Runs inside the caller's transaction when given its repositories.
 */
export async function recordLocation(
  repos: Repositories,
  now: Date,
  input: Omit<LocationPing, 'id' | 'recordedAt'> & { sourceId?: string | null },
) {
  const previous = await repos.locations.latest(input.userId);
  const current: LocationReport = { lat: input.lat, lng: input.lng, at: now, mocked: input.mocked };
  await repos.locations.record({
    id: newId(),
    userId: input.userId,
    lat: input.lat,
    lng: input.lng,
    accuracyM: input.accuracyM,
    mocked: input.mocked,
    source: input.source,
    recordedAt: now,
  });
  const prev: LocationReport | null = previous
    ? { lat: previous.lat, lng: previous.lng, at: previous.recordedAt }
    : null;
  return raiseSignals(repos, now, input.userId, input.sourceId ?? `ping:${now.toISOString()}`, [
    impossibleTravel(prev, current),
    mockedLocation(current),
  ]);
}

/** Nightly: collusion rings and reciprocal hiring on the last 30 days of paid jobs. */
export async function detectCollusion(ctx: AppContext) {
  const now = ctx.clock.now();
  const edges = await ctx.repos.riskQueries.paidEdgesSince(new Date(now.getTime() - 30 * DAY_MS));
  const rings = findRings(edges);
  const pairs = findReciprocalPairs(edges);
  const day = now.toISOString().slice(0, 10);
  await ctx.uow.run(async (repos) => {
    for (const ring of rings) {
      for (const member of ring.members) {
        await raiseSignals(repos, now, member, `ring:${ring.members.join(',')}`, [
          { rule: 'collusion_ring', severity: 'high', details: { ...ring } },
        ]);
      }
    }
    for (const [a, b] of pairs) {
      for (const [self, other] of [
        [a, b],
        [b, a],
      ] as const) {
        await raiseSignals(repos, now, self, `reciprocal:${[a, b].sort().join(',')}`, [
          { rule: 'reciprocal_hiring', severity: 'medium', details: { counterpartId: other } },
        ]);
      }
    }
  });
  return { day, edges: edges.length, rings: rings.length, reciprocalPairs: pairs.length };
}

/** Nightly: workers whose paid-job count today is far above their own recent history. */
export async function detectVolumeAnomalies(ctx: AppContext) {
  const now = ctx.clock.now();
  const days = RISK_POLICY.volumeHistoryDays + 1;
  const since = new Date(now.getTime() - days * DAY_MS);
  const counts = await ctx.repos.riskQueries.dailyPaidCounts(since, days);
  const day = now.toISOString().slice(0, 10);
  let flagged = 0;
  await ctx.uow.run(async (repos) => {
    for (const [workerId, series] of counts) {
      const today = series.at(-1) ?? 0;
      const signal = volumeSpike(today, series.slice(0, -1));
      if (signal) {
        await raiseSignals(repos, now, workerId, `volume:${day}`, [signal]);
        flagged++;
      }
    }
  });
  return { workers: counts.size, flagged };
}
