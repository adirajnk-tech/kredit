export const REPORT_TARGETS = ['ride', 'skill', 'place', 'place_review', 'user'] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

export const REPORT_REASONS = [
  'unsafe',
  'scam',
  'fake',
  'offensive',
  'wrong_info',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type ReportStatus = 'open' | 'removed' | 'dismissed' | 'actioned';

/** What staff can do with a reported target. */
export const REPORT_ACTIONS = ['remove', 'dismiss', 'actioned'] as const;
export type ReportAction = (typeof REPORT_ACTIONS)[number];

export interface ContentReport {
  id: string;
  reporterId: string;
  targetType: ReportTarget;
  targetId: string;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  resolvedBy: string | null;
  resolvedAt: Date | null;
  resolution: string | null;
  createdAt: Date;
}

export const REPORT_POLICY = {
  /** Reports one person can send per 24 hours, so reporting cannot be used to harass. */
  maxPerDay: 10,
} as const;

/** The status a report gets when staff take an action. */
export const statusFor = (action: ReportAction): ReportStatus =>
  action === 'remove' ? 'removed' : action === 'dismiss' ? 'dismissed' : 'actioned';

/**
 * Open reports grouped by target, most reported first, then oldest first: several people
 * reporting the same thing is the strongest signal, and nobody waits forever.
 */
export function groupOpenReports(reports: ContentReport[]) {
  const byTarget = new Map<string, ContentReport[]>();
  for (const r of reports) {
    const key = `${r.targetType}:${r.targetId}`;
    byTarget.set(key, [...(byTarget.get(key) ?? []), r]);
  }
  return [...byTarget.values()]
    .map((list) => {
      const sorted = [...list].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      const reasons = new Map<ReportReason, number>();
      for (const r of sorted) reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + 1);
      return {
        targetType: sorted[0]!.targetType,
        targetId: sorted[0]!.targetId,
        reporters: sorted.length,
        reasons: [...reasons.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([reason, n]) => ({ reason, count: n })),
        firstReportedAt: sorted[0]!.createdAt,
        details: sorted
          .map((r) => r.details)
          .filter((d): d is string => !!d)
          .slice(0, 5),
      };
    })
    .sort(
      (a, b) =>
        b.reporters - a.reporters || a.firstReportedAt.getTime() - b.firstReportedAt.getTime(),
    );
}
