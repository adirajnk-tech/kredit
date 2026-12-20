import { describe, expect, it } from 'vitest';
import { DAY_MS, MINUTE_MS } from '../../../shared/domain/clock.js';
import { findReciprocalPairs, findRings, type PaidEdge } from './collusion-graph.js';
import {
  amountMismatch,
  impossibleTravel,
  jobTooFast,
  mockedLocation,
  newAccountBurst,
  riskScore,
  riskTier,
  startFarFromTask,
  volumeSpike,
} from './risk-rules.js';

const t0 = new Date('2026-12-21T06:00:00Z');
const at = (min: number) => new Date(t0.getTime() + min * MINUTE_MS);
const PANAJI = { lat: 15.4909, lng: 73.8278 };
const MAPUSA = { lat: 15.5937, lng: 73.8142 }; // about 11.5 km north

describe('risk rules', () => {
  it('flags impossible travel but not a real ride or GPS jitter', () => {
    expect(impossibleTravel({ ...PANAJI, at: t0 }, { ...MAPUSA, at: at(2) })?.rule).toBe(
      'impossible_travel',
    );
    expect(impossibleTravel({ ...PANAJI, at: t0 }, { ...MAPUSA, at: at(25) })).toBeNull();
    expect(
      impossibleTravel({ ...PANAJI, at: t0 }, { lat: 15.4919, lng: 73.8278, at: at(0.1) }),
    ).toBeNull();
    expect(impossibleTravel(null, { ...MAPUSA, at: t0 })).toBeNull();
  });

  it('flags mock locations and far starts', () => {
    expect(mockedLocation({ ...PANAJI, at: t0, mocked: true })?.severity).toBe('high');
    expect(mockedLocation({ ...PANAJI, at: t0 })).toBeNull();
    expect(startFarFromTask(1500)?.rule).toBe('start_far_from_task');
    expect(startFarFromTask(250)).toBeNull();
    expect(startFarFromTask(null)).toBeNull();
  });

  it('flags paid jobs finished in under 5 minutes, ignoring small ones', () => {
    expect(jobTooFast(t0, at(2), 80_000)?.rule).toBe('job_too_fast');
    expect(jobTooFast(t0, at(45), 80_000)).toBeNull();
    expect(jobTooFast(t0, at(2), 20_000)).toBeNull();
  });

  it('flags payments far from the budget', () => {
    expect(amountMismatch(400_000, 100_000)?.rule).toBe('amount_mismatch');
    expect(amountMismatch(20_000, 100_000)?.rule).toBe('amount_mismatch');
    expect(amountMismatch(120_000, 100_000)).toBeNull();
  });

  it('flags a burst of paid jobs on a brand-new account', () => {
    expect(newAccountBurst(new Date(t0.getTime() - DAY_MS), 5, t0)?.rule).toBe('new_account_burst');
    expect(newAccountBurst(new Date(t0.getTime() - 10 * DAY_MS), 9, t0)).toBeNull();
  });

  it('detects daily volume spikes with a z-score', () => {
    expect(volumeSpike(9, [1, 2, 1, 2, 1, 1, 2])?.rule).toBe('volume_spike');
    expect(volumeSpike(7, [6, 7, 8, 6, 7, 8, 7])).toBeNull();
    expect(volumeSpike(3, [0, 0, 0])).toBeNull();
  });

  it('turns open flags into a tier', () => {
    expect(riskTier(riskScore(['low']))).toBe('clear');
    expect(riskTier(riskScore(['medium']))).toBe('watch');
    expect(riskTier(riskScore(['medium', 'medium']))).toBe('hold');
    expect(riskTier(riskScore(['high']))).toBe('hold');
  });
});

describe('collusion graph', () => {
  const jobs = (c: string, w: string, n: number): PaidEdge[] =>
    Array.from({ length: n }, () => ({ customerId: c, workerId: w }));

  it('finds a closed ring of accounts that only hire each other', () => {
    const edges = [
      ...jobs('a', 'b', 3),
      ...jobs('b', 'c', 3),
      ...jobs('c', 'a', 2),
      ...jobs('z', 'a', 1),
    ];
    const rings = findRings(edges);
    expect(rings).toHaveLength(1);
    expect(rings[0]).toMatchObject({ members: ['a', 'b', 'c'], internalJobs: 8, totalJobs: 9 });
    expect(rings[0]!.insularity).toBeCloseTo(0.89, 2);
  });

  it('ignores an honest worker with many different customers', () => {
    const edges = ['c1', 'c2', 'c3', 'c4', 'c5'].flatMap((c) => jobs(c, 'w', 2));
    expect(findRings(edges)).toEqual([]);
  });

  it('ignores two cleaners serving the same regular villas', () => {
    const edges = [
      ...jobs('v1', 'w1', 3),
      ...jobs('v2', 'w1', 3),
      ...jobs('v1', 'w2', 3),
      ...jobs('v2', 'w2', 2),
    ];
    expect(findRings(edges)).toEqual([]);
  });

  it('ignores a loyal pair (two people are not a ring)', () => {
    expect(findRings(jobs('a', 'b', 6))).toEqual([]);
  });

  it('finds reciprocal hiring', () => {
    const pairs = findReciprocalPairs([
      ...jobs('a', 'b', 1),
      ...jobs('b', 'a', 1),
      ...jobs('c', 'd', 2),
    ]);
    expect(pairs).toEqual([['a', 'b']]);
  });
});
