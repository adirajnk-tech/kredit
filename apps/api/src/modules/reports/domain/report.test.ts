import { describe, expect, it } from 'vitest';
import { type ContentReport, groupOpenReports, statusFor } from './report.js';

const report = (over: Partial<ContentReport>): ContentReport => ({
  id: 'r',
  reporterId: 'u',
  targetType: 'skill',
  targetId: 's1',
  reason: 'scam',
  details: null,
  status: 'open',
  resolvedBy: null,
  resolvedAt: null,
  resolution: null,
  createdAt: new Date('2026-12-20T10:00:00Z'),
  ...over,
});

describe('report queue', () => {
  it('puts the most reported target first, then the oldest', () => {
    const groups = groupOpenReports([
      report({ targetId: 'old', createdAt: new Date('2026-12-19T10:00:00Z') }),
      report({ targetId: 'many', reporterId: 'a' }),
      report({ targetId: 'many', reporterId: 'b', reason: 'fake', details: 'Asked for a fee' }),
      report({ targetId: 'new', createdAt: new Date('2026-12-20T12:00:00Z') }),
    ]);
    expect(groups.map((g) => g.targetId)).toEqual(['many', 'old', 'new']);
    expect(groups[0]!.reporters).toBe(2);
    expect(groups[0]!.details).toEqual(['Asked for a fee']);
  });

  it('maps staff actions to report statuses', () => {
    expect(statusFor('remove')).toBe('removed');
    expect(statusFor('dismiss')).toBe('dismissed');
    expect(statusFor('actioned')).toBe('actioned');
  });
});
