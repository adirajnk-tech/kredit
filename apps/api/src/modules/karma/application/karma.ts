import type { AppContext } from '../../../application/context.js';
import type { Repositories } from '../../../application/repositories.js';
import { DAY_MS } from '../../../shared/domain/clock.js';
import { NotFoundError } from '../../../shared/domain/errors.js';
import { newId } from '../../../shared/security/crypto.js';
import { raiseSignals } from '../../trust-safety/application/risk.js';
import { badgesForUser } from '../../verification/application/verification.js';
import { bandFor, computeJobKarma, scoreFromLedger, windowStart } from '../domain/karma-engine.js';
import { KARMA_POLICY } from '../domain/karma-policy.js';
import type { KarmaSource } from './ports.js';

export async function currentScore(repos: Repositories, userId: string, now: Date) {
  const events = await repos.karma.listSince(userId, windowStart(now));
  return scoreFromLedger(events, now);
}

const startOfIstDay = (now: Date) => {
  // India is UTC+05:30 with no daylight saving.
  const offset = 330 * 60_000;
  const local = new Date(now.getTime() + offset);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - offset);
};

/**
 * Awards Karma for a paid job after the customer rates the worker. Runs inside the caller's
 * transaction. Idempotent per task. Collusion signals raise a flag for admin review.
 */
export async function awardJobKarma(
  repos: Repositories,
  now: Date,
  job: {
    taskId: string;
    customerId: string;
    workerId: string;
    amountPaise: number;
    stars: number;
    payerVpa: string | null;
  },
) {
  if (await repos.karma.hasEventFor(job.workerId, 'job', job.taskId)) return null;

  const [rater, worker, priorPairJobs, jobsToday, paidAsCustomer, starsGiven, sharedDevice] =
    await Promise.all([
      repos.users.findById(job.customerId),
      repos.workerProfiles.findByUserId(job.workerId),
      repos.payments.countConfirmedBetween(job.customerId, job.workerId, windowStart(now)),
      repos.karma.countJobEventsSince(job.workerId, startOfIstDay(now)),
      repos.payments.countConfirmedAsPayer(job.customerId),
      repos.ratings.recentStarsGiven(job.customerId, 20),
      repos.devices.shareDevice(job.customerId, job.workerId),
    ]);
  if (!rater) throw new NotFoundError('User', job.customerId);
  const raterScore = await currentScore(repos, job.customerId, now);
  const sharedUpi = !!job.payerVpa && !!worker?.upiVpa && job.payerVpa === worker.upiVpa;

  const result = computeJobKarma({
    stars: job.stars,
    amountPaise: job.amountPaise,
    rater: {
      accountAgeDays: (now.getTime() - rater.createdAt.getTime()) / DAY_MS,
      // This job is already confirmed, so exclude it when judging the rater's history.
      paidJobsAsCustomer: Math.max(0, paidAsCustomer - 1),
      karmaScore: raterScore,
      // The rating for this job was just stored; judge uniformity on earlier ones.
      previousStarsGiven: starsGiven.slice(1),
    },
    // The current job is counted in the confirmed total, so subtract it.
    priorPairJobsInWindow: Math.max(0, priorPairJobs - 1),
    workerKarmaJobsToday: jobsToday,
    collusion: { sharedDevice, sharedUpi },
  });

  await repos.karma.append({
    id: newId(),
    userId: job.workerId,
    source: 'job',
    sourceId: job.taskId,
    points: result.points,
    weights: {
      ...result.weights,
      blockedBy: result.blockedBy,
      amountPaise: job.amountPaise,
      stars: job.stars,
    },
    reason: result.blockedBy
      ? `Job earned no Karma (${result.blockedBy})`
      : `${job.stars}-star paid job`,
    createdAt: now,
  });

  if (result.blockedBy === 'shared_device' || result.blockedBy === 'shared_upi') {
    for (const [userId, counterpartId] of [
      [job.workerId, job.customerId],
      [job.customerId, job.workerId],
    ] as const) {
      await raiseSignals(repos, now, userId, job.taskId, [
        {
          rule: result.blockedBy,
          severity: 'medium',
          details: { taskId: job.taskId, counterpartId },
        },
      ]);
    }
  }
  return result;
}

export async function recordReliabilityEvent(
  repos: Repositories,
  now: Date,
  input: {
    userId: string;
    source: Extract<KarmaSource, 'on_time' | 'no_show' | 'dispute'>;
    sourceId: string;
    reason: string;
  },
) {
  if (await repos.karma.hasEventFor(input.userId, input.source, input.sourceId)) return;
  const points = {
    on_time: KARMA_POLICY.reliability.onTimeBonus,
    no_show: KARMA_POLICY.reliability.noShowPenalty,
    dispute: KARMA_POLICY.reliability.lostDisputePenalty,
  }[input.source];
  await repos.karma.append({
    id: newId(),
    userId: input.userId,
    source: input.source,
    sourceId: input.sourceId,
    points,
    weights: {},
    reason: input.reason,
    createdAt: now,
  });
}

/** The 30-day Karma with an explanation of every contributing event. */
export async function getKarmaSummary(ctx: AppContext, userId: string) {
  const now = ctx.clock.now();
  const user = await ctx.repos.users.findById(userId);
  if (!user || user.status === 'deleted') throw new NotFoundError('User', userId);
  const events = await ctx.repos.karma.listSince(userId, windowStart(now));
  const score = scoreFromLedger(events, now);
  return {
    userId,
    score,
    band: bandFor(score),
    frozen: user.karmaFrozen,
    windowDays: KARMA_POLICY.windowDays,
    maxScore: KARMA_POLICY.maxScore,
    computedAt: now,
    events: events.reverse(),
  };
}

/** Lifetime Work Passport: permanent history, never decays. */
export async function getWorkPassport(ctx: AppContext, userId: string) {
  const now = ctx.clock.now();
  const user = await ctx.repos.users.findById(userId);
  if (!user || user.status === 'deleted') throw new NotFoundError('User', userId);
  const stats = await ctx.repos.karma.workerStats(userId, now);
  return { userId, memberSince: user.createdAt, ...stats };
}

/**
 * The shareable public page for a worker: no phone, no exact location, no earnings.
 * This is the only Karma view other people (and later, partners) can read without consent flows.
 */
export async function getPublicWorkerCard(ctx: AppContext, userId: string) {
  const user = await ctx.repos.users.findById(userId);
  if (user?.status !== 'active' || !user.roles.includes('worker')) {
    throw new NotFoundError('Worker', userId);
  }
  const [summary, passport, worker, verification] = await Promise.all([
    getKarmaSummary(ctx, userId),
    getWorkPassport(ctx, userId),
    ctx.repos.workerProfiles.findByUserId(userId),
    badgesForUser(ctx.repos, userId, ctx.clock.now()),
  ]);
  return {
    userId,
    displayName: user.displayName,
    photoUrl: user.photoUrl,
    area: user.area,
    headline: worker?.headline ?? null,
    skills: worker?.skills ?? [],
    memberSince: user.createdAt,
    karma: { score: summary.score, band: summary.band, underReview: summary.frozen },
    verification,
    passport: {
      lifetimePaidJobs: passport.lifetimePaidJobs,
      paidJobsLast7d: passport.paidJobsLast7d,
      averageStars: passport.averageStars,
      ratingsCount: passport.ratingsCount,
      categories: passport.categories,
      firstJobAt: passport.firstJobAt,
    },
    shareUrl: `${ctx.settings.publicBaseUrl}/v1/public/workers/${userId}`,
  };
}
