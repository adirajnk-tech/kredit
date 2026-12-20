import type { Actor, AppContext } from '../../../application/context.js';
import { DAY_MS } from '../../../shared/domain/clock.js';
import {
  BusinessRuleError,
  NotFoundError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import { newId } from '../../../shared/security/crypto.js';
import type { StaffActor } from '../../staff/application/ports.js';
import { requirePermission, staffAudit } from '../../staff/application/staff-auth.js';
import { assessMessage, FLAGGED_SIGNALS } from '../../trust-safety/domain/scam-detector.js';
import {
  groupOpenReports,
  REPORT_POLICY,
  type ReportAction,
  type ReportReason,
  type ReportTarget,
  statusFor,
} from '../domain/report.js';

/** A short, safe description of a reported thing for the staff queue (no phone numbers). */
async function describeTarget(ctx: AppContext, type: ReportTarget, id: string) {
  switch (type) {
    case 'ride': {
      const r = await ctx.repos.rides.findById(id);
      return r
        ? {
            exists: true,
            label: `${r.fromLabel} → ${r.toLabel}`,
            ownerId: r.driverId,
            status: r.status,
          }
        : null;
    }
    case 'skill': {
      const l = await ctx.repos.skills.findListing(id);
      return l ? { exists: true, label: l.title, ownerId: l.userId, status: l.status } : null;
    }
    case 'place': {
      const p = await ctx.repos.places.findById(id);
      return p ? { exists: true, label: p.name, ownerId: p.addedBy, status: p.status } : null;
    }
    case 'place_review': {
      const r = await ctx.repos.places.findReviewById(id);
      if (!r) return null;
      const place = await ctx.repos.places.findById(r.placeId);
      return {
        exists: true,
        label: `${r.stars}★ on ${place?.name ?? 'a place'}: ${r.comment ?? '(no comment)'}`,
        ownerId: r.userId,
        status: 'active',
      };
    }
    case 'user': {
      const u = await ctx.repos.users.findById(id);
      return u
        ? { exists: true, label: u.displayName ?? 'KREDIT user', ownerId: u.id, status: u.status }
        : null;
    }
  }
}

/** Anyone can report a ride, skill, place, review or person. Staff decide what happens. */
export async function reportContent(
  ctx: AppContext,
  actor: Actor,
  input: {
    targetType: ReportTarget;
    targetId: string;
    reason: ReportReason;
    details?: string | null;
  },
) {
  const now = ctx.clock.now();
  if (input.targetType === 'user' && input.targetId === actor.userId) {
    throw new ValidationError('You cannot report yourself', { field: 'targetId' });
  }
  const target = await describeTarget(ctx, input.targetType, input.targetId);
  if (!target) throw new NotFoundError('Report target', input.targetId);
  if (target.ownerId === actor.userId && input.targetType !== 'place') {
    throw new BusinessRuleError('own_content', 'You cannot report your own post');
  }
  const recent = await ctx.repos.reports.countByReporterSince(
    actor.userId,
    new Date(now.getTime() - DAY_MS),
  );
  if (recent >= REPORT_POLICY.maxPerDay) {
    throw new BusinessRuleError('report_limit', 'You have sent many reports today. Try tomorrow.');
  }
  const details = input.details?.trim() || null;
  const report = await ctx.repos.reports.create(
    {
      id: newId(),
      reporterId: actor.userId,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason,
      details,
    },
    now,
  );
  // A report that itself looks like a scam message is still taken: staff see the text.
  return {
    received: true,
    duplicate: report === null,
    message: 'Thank you. Our Goa team will look at this, usually within a day.',
    ...(details && assessMessage(details).signals.some((s) => FLAGGED_SIGNALS.includes(s))
      ? { note: 'details_flagged' }
      : {}),
  };
}

export async function listReportQueue(ctx: AppContext, staff: StaffActor) {
  requirePermission(staff, 'users.moderate');
  const open = await ctx.repos.reports.listOpen(500);
  const groups = groupOpenReports(open);
  return Promise.all(
    groups.map(async (g) => ({
      ...g,
      target: (await describeTarget(ctx, g.targetType, g.targetId)) ?? {
        exists: false,
        label: 'Already removed',
        ownerId: null,
        status: 'gone',
      },
    })),
  );
}

/**
 * Staff act on every open report about one target at once. "remove" takes the thing down
 * (cancels a ride, hides a listing or place, deletes a review); people are suspended from the
 * person's page instead, so for a person only "dismiss" or "actioned" apply.
 */
export async function resolveReports(
  ctx: AppContext,
  staff: StaffActor,
  input: { targetType: ReportTarget; targetId: string; action: ReportAction; note: string },
) {
  requirePermission(staff, 'users.moderate');
  const now = ctx.clock.now();
  if (input.action === 'remove') {
    switch (input.targetType) {
      case 'ride': {
        const ride = await ctx.repos.rides.findById(input.targetId);
        if (ride && ride.status === 'open') {
          await ctx.uow.run(async (repos) => {
            for (const b of await repos.rides.listBookings(ride.id)) {
              if (b.status === 'requested' || b.status === 'accepted') {
                await repos.rides.updateBooking(b.id, { status: 'cancelled' }, now);
              }
            }
            await repos.rides.update(ride.id, { status: 'cancelled' }, now);
          });
        }
        break;
      }
      case 'skill':
        if (await ctx.repos.skills.findListing(input.targetId)) {
          await ctx.repos.skills.updateListing(input.targetId, { status: 'hidden' }, now);
        }
        break;
      case 'place':
        if (await ctx.repos.places.findById(input.targetId)) {
          await ctx.repos.places.setStatus(input.targetId, 'hidden', staff.staffId, now);
        }
        break;
      case 'place_review':
        await ctx.repos.places.deleteReview(input.targetId);
        break;
      case 'user':
        throw new BusinessRuleError(
          'use_user_page',
          "To act on a person, suspend them from their page, then mark these reports 'actioned'",
        );
    }
  }
  const resolved = await ctx.repos.reports.resolveTarget(input.targetType, input.targetId, {
    status: statusFor(input.action),
    staffId: staff.staffId,
    resolution: input.note,
    now,
  });
  await staffAudit(ctx, staff.staffId, `report.${input.action}`, input.targetType, input.targetId, {
    note: input.note,
    reports: resolved,
  });
  return { resolved, status: statusFor(input.action) };
}

/** Numbers and newest items for the admin Community page. */
export async function communityOverview(ctx: AppContext, staff: StaffActor) {
  requirePermission(staff, 'users.read');
  const now = ctx.clock.now();
  const since = new Date(now.getTime() - 7 * DAY_MS);
  const [stats, openReports, rides, skills, places] = await Promise.all([
    ctx.repos.communityAdmin.overview(since),
    ctx.repos.reports.countOpen(),
    ctx.repos.communityAdmin.recentRides(20),
    ctx.repos.communityAdmin.recentSkills(20),
    ctx.repos.communityAdmin.recentPlaces(20),
  ]);
  return { stats: { ...stats, openReports }, windowDays: 7, rides, skills, places };
}
