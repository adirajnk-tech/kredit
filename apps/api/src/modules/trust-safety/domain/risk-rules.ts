import { DAY_MS, MINUTE_MS } from '../../../shared/domain/clock.js';
import { distanceMeters, type GeoPoint } from '../../../shared/domain/geo.js';

/**
 * Fraud rules: small, readable, pure functions. Each returns a signal or null.
 *
 * Modelled on how large marketplaces run fraud defence (for example Uber's published RADAR
 * work): human-readable rules, statistical anomaly checks, and a human review step before any
 * permanent action. A signal never bans anyone by itself; it raises a flag, and enough weight of
 * open flags puts the account on hold for an admin to review. See docs/product/fraud-and-risk.md.
 */

export type Severity = 'low' | 'medium' | 'high';

export interface RiskSignal {
  rule: string;
  severity: Severity;
  details: Record<string, unknown>;
}

export const RISK_POLICY = {
  severityWeight: { low: 1, medium: 3, high: 6 } as Record<Severity, number>,
  /** Open-flag weight at which an account is watched (ranked lower) or held (frozen for review). */
  watchAt: 3,
  holdAt: 6,
  /** Faster than this between two location reports is physically implausible in Goa traffic. */
  maxTravelSpeedKmh: 120,
  /** Ignore jitter: only judge travel speed when the points are at least this far apart. */
  minTravelDistanceM: 2_000,
  /** A worker starting farther than this from the task pin is suspicious (presence proof is 300 m). */
  startFarMeters: 1_000,
  /** A paid job finished faster than this, for a meaningful amount, is suspicious. */
  minJobMinutes: 5,
  fastJobMinAmountPaise: 50_000,
  /** Recorded payment far from the agreed budget. */
  amountHighRatio: 3,
  amountLowRatio: 0.3,
  /** New-account burst: this many paid jobs within this many days of joining. */
  burstJobs: 5,
  burstAccountDays: 3,
  /** Daily volume anomaly: today vs the worker's own history (z-score). */
  volumeMinToday: 6,
  volumeZScore: 3,
  volumeHistoryDays: 14,
} as const;

export type RiskTier = 'clear' | 'watch' | 'hold';

export function riskScore(openSeverities: Severity[]): number {
  return openSeverities.reduce((sum, s) => sum + RISK_POLICY.severityWeight[s], 0);
}

export function riskTier(score: number): RiskTier {
  if (score >= RISK_POLICY.holdAt) return 'hold';
  if (score >= RISK_POLICY.watchAt) return 'watch';
  return 'clear';
}

export interface LocationReport extends GeoPoint {
  at: Date;
  /** Android reports mock-location providers; the app forwards that flag. */
  mocked?: boolean;
}

/** Impossible travel: two location reports implying a speed no real trip could reach. */
export function impossibleTravel(
  previous: LocationReport | null,
  current: LocationReport,
): RiskSignal | null {
  if (!previous) return null;
  const meters = distanceMeters(previous, current);
  if (meters < RISK_POLICY.minTravelDistanceM) return null;
  const hours = Math.max((current.at.getTime() - previous.at.getTime()) / 3_600_000, 1 / 3600);
  const kmh = meters / 1000 / hours;
  if (kmh <= RISK_POLICY.maxTravelSpeedKmh) return null;
  return {
    rule: 'impossible_travel',
    severity: 'high',
    details: {
      km: Math.round(meters / 100) / 10,
      minutes: Math.round(hours * 600) / 10,
      kmh: Math.round(kmh),
    },
  };
}

export function mockedLocation(report: LocationReport): RiskSignal | null {
  return report.mocked ? { rule: 'mock_location', severity: 'high', details: {} } : null;
}

export function startFarFromTask(distanceM: number | null): RiskSignal | null {
  if (distanceM === null || distanceM <= RISK_POLICY.startFarMeters) return null;
  return {
    rule: 'start_far_from_task',
    severity: 'medium',
    details: { meters: Math.round(distanceM) },
  };
}

export function jobTooFast(
  startedAt: Date | null,
  completedAt: Date | null,
  amountPaise: number,
): RiskSignal | null {
  if (!startedAt || !completedAt || amountPaise < RISK_POLICY.fastJobMinAmountPaise) return null;
  const minutes = (completedAt.getTime() - startedAt.getTime()) / MINUTE_MS;
  if (minutes >= RISK_POLICY.minJobMinutes) return null;
  return {
    rule: 'job_too_fast',
    severity: 'medium',
    details: { minutes: Math.round(minutes * 10) / 10 },
  };
}

export function amountMismatch(amountPaise: number, budgetPaise: number): RiskSignal | null {
  const ratio = amountPaise / budgetPaise;
  if (ratio <= RISK_POLICY.amountHighRatio && ratio >= RISK_POLICY.amountLowRatio) return null;
  return {
    rule: 'amount_mismatch',
    severity: 'low',
    details: { amountPaise, budgetPaise, ratio: Math.round(ratio * 100) / 100 },
  };
}

export function newAccountBurst(
  accountCreatedAt: Date,
  paidJobs: number,
  now: Date,
): RiskSignal | null {
  const ageDays = (now.getTime() - accountCreatedAt.getTime()) / DAY_MS;
  if (ageDays >= RISK_POLICY.burstAccountDays || paidJobs < RISK_POLICY.burstJobs) return null;
  return {
    rule: 'new_account_burst',
    severity: 'medium',
    details: { paidJobs, ageDays: Math.round(ageDays * 10) / 10 },
  };
}

/**
 * Volume anomaly: today's paid jobs compared with the worker's own daily history using a z-score
 * (a simple form of the forecast-deviation idea). Needs a minimum absolute count to avoid noise.
 */
export function volumeSpike(today: number, history: number[]): RiskSignal | null {
  if (today < RISK_POLICY.volumeMinToday) return null;
  const n = history.length;
  const mean = n ? history.reduce((a, b) => a + b, 0) / n : 0;
  const variance = n ? history.reduce((a, b) => a + (b - mean) ** 2, 0) / n : 0;
  const sd = Math.max(Math.sqrt(variance), 1);
  const z = (today - mean) / sd;
  if (z < RISK_POLICY.volumeZScore) return null;
  return {
    rule: 'volume_spike',
    severity: 'medium',
    details: { today, mean: Math.round(mean * 10) / 10, z: Math.round(z * 10) / 10 },
  };
}
