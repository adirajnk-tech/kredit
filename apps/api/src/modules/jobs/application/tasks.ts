import type { Actor, AppContext } from '../../../application/context.js';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../../../shared/domain/clock.js';
import {
  BusinessRuleError,
  ForbiddenError,
  NotFoundError,
  RateLimitedError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import { distanceMeters, type GeoPoint } from '../../../shared/domain/geo.js';
import { newId } from '../../../shared/security/crypto.js';
import { recordReliabilityEvent } from '../../karma/application/karma.js';
import { rankCandidates } from '../../matching/domain/ranking.js';
import { assertActive } from '../../users/domain/user.js';
import { deriveJobCode, type JobCodePurpose, verifyJobCode } from '../domain/job-codes.js';
import {
  assertTransition,
  partyOf,
  TASK_POLICY,
  type Task,
  type TaskStatus,
} from '../domain/task.js';

const isAdmin = (actor: Actor) => actor.roles.includes('admin');

async function loadTask(ctx: AppContext, taskId: string) {
  const task = await ctx.repos.tasks.findById(taskId);
  if (!task) throw new NotFoundError('Task', taskId);
  return task;
}

function requireCustomer(task: Task, actor: Actor) {
  if (task.customerId !== actor.userId) throw new ForbiddenError('Only the customer can do this');
}

function requireAssignedWorker(task: Task, actor: Actor) {
  if (task.assignedWorkerId !== actor.userId) {
    throw new ForbiddenError('Only the assigned worker can do this');
  }
}

export interface PostTaskInput {
  categorySlug: string;
  title: string;
  description?: string | null;
  location: GeoPoint;
  addressText?: string | null;
  budgetPaise: number;
  scheduledFor: Date;
}

export async function postTask(ctx: AppContext, actor: Actor, input: PostTaskInput) {
  const now = ctx.clock.now();
  const user = await ctx.repos.users.findById(actor.userId);
  if (!user) throw new NotFoundError('User', actor.userId);
  assertActive(user);
  if (!(await ctx.repos.categories.existAll([input.categorySlug]))) {
    throw new ValidationError('Unknown category', { field: 'categorySlug' });
  }
  if (
    input.budgetPaise < TASK_POLICY.minBudgetPaise ||
    input.budgetPaise > TASK_POLICY.maxBudgetPaise
  ) {
    throw new ValidationError('Budget must be between Rs 50 and Rs 1,00,000', {
      field: 'budgetPaise',
    });
  }
  if (input.scheduledFor.getTime() < now.getTime() - HOUR_MS) {
    throw new ValidationError('The time must be in the future', { field: 'scheduledFor' });
  }
  if (input.scheduledFor.getTime() > now.getTime() + 30 * DAY_MS) {
    throw new ValidationError('Tasks can be scheduled up to 30 days ahead', {
      field: 'scheduledFor',
    });
  }
  return ctx.repos.tasks.create(
    {
      id: newId(),
      customerId: actor.userId,
      categorySlug: input.categorySlug,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      lat: input.location.lat,
      lng: input.location.lng,
      addressText: input.addressText?.trim() || null,
      budgetPaise: input.budgetPaise,
      scheduledFor: input.scheduledFor,
    },
    now,
  );
}

/** Task details, visible to the customer, the assigned worker, offered workers and admins. */
export async function getTask(ctx: AppContext, actor: Actor, taskId: string) {
  const task = await loadTask(ctx, taskId);
  const party = partyOf(task, actor.userId);
  const offers = await ctx.repos.offers.listForTask(taskId);
  const offeredToActor = offers.some((o) => o.workerId === actor.userId);
  if (party === 'none' && !offeredToActor && !isAdmin(actor))
    throw new NotFoundError('Task', taskId);
  const payment = await ctx.repos.payments.findByTaskId(taskId);
  return {
    task,
    viewerRole: party === 'none' ? (offeredToActor ? 'offered_worker' : 'admin') : party,
    offers:
      party === 'customer' || isAdmin(actor)
        ? offers
        : offers.filter((o) => o.workerId === actor.userId),
    payment,
  };
}

export async function listMyTasks(
  ctx: AppContext,
  actor: Actor,
  query: { as: 'customer' | 'worker'; statuses?: TaskStatus[]; limit?: number; before?: Date },
) {
  return ctx.repos.tasks.list({
    userId: actor.userId,
    as: query.as,
    statuses: query.statuses,
    limit: Math.min(query.limit ?? 20, 100),
    before: query.before,
  });
}

/** Ranked nearby workers for a task. See docs/product/matching.md. */
export async function suggestWorkers(ctx: AppContext, actor: Actor, taskId: string) {
  const task = await loadTask(ctx, taskId);
  requireCustomer(task, actor);
  if (task.status !== 'open' && task.status !== 'offered') {
    throw new BusinessRuleError('task_state', 'Workers can only be suggested for open tasks');
  }
  const now = ctx.clock.now();
  const alreadyOffered = new Set(
    (await ctx.repos.offers.listForTask(task.id)).map((o) => o.workerId),
  );
  const candidates = await ctx.repos.candidates.find({
    categorySlug: task.categorySlug,
    lat: task.lat,
    lng: task.lng,
    customerId: task.customerId,
    now,
    maxRadiusMeters: 10_000,
    limit: 50,
  });
  const ranked = rankCandidates(candidates.filter((c) => !alreadyOffered.has(c.workerId)));
  const profiles = await Promise.all(ranked.map((c) => ctx.repos.users.findById(c.workerId)));
  return ranked.map((c, i) => ({
    workerId: c.workerId,
    displayName: profiles[i]?.displayName ?? null,
    photoUrl: profiles[i]?.photoUrl ?? null,
    karmaScore: c.karmaScore,
    paidJobsLast7d: c.paidJobsLast7d,
    lifetimePaidJobs: c.lifetimePaidJobs,
    hiredByContact: c.hiredByContact,
    isNewWorker: c.isNewWorker,
    distanceKm: Math.round(c.distanceMeters / 100) / 10,
    matchScore: c.matchScore,
  }));
}

/** Sends the task to up to 3 workers at once; the first to accept gets it. */
export async function sendOffers(
  ctx: AppContext,
  actor: Actor,
  taskId: string,
  workerIds: string[],
) {
  const unique = [...new Set(workerIds)];
  if (unique.length === 0) throw new ValidationError('Choose at least one worker');
  const suggestions = await suggestWorkers(ctx, actor, taskId);
  const eligible = new Map(suggestions.map((s) => [s.workerId, s]));
  const ineligible = unique.filter((id) => !eligible.has(id));
  if (ineligible.length) {
    throw new BusinessRuleError(
      'worker_not_eligible',
      'Some workers are not available for this task',
      {
        workerIds: ineligible,
      },
    );
  }
  const now = ctx.clock.now();
  return ctx.uow.run(async (repos) => {
    const task = await repos.tasks.findByIdForUpdate(taskId);
    if (!task) throw new NotFoundError('Task', taskId);
    assertTransition(task.status, 'offered');
    const pending = await repos.offers.countPending(taskId, now);
    if (pending + unique.length > TASK_POLICY.maxOffersPerRound) {
      throw new BusinessRuleError(
        'offer_limit',
        `A task can be offered to at most ${TASK_POLICY.maxOffersPerRound} workers at a time`,
      );
    }
    const expiresAt = new Date(now.getTime() + TASK_POLICY.offerTtlMinutes * MINUTE_MS);
    await repos.offers.createMany(
      unique.map((workerId) => ({
        id: newId(),
        taskId,
        workerId,
        matchScore: eligible.get(workerId)?.matchScore ?? null,
        sentAt: now,
        expiresAt,
      })),
    );
    await repos.tasks.update(taskId, { status: 'offered' }, now);
    return repos.offers.listForTask(taskId);
  });
}

export async function listMyOffers(ctx: AppContext, actor: Actor) {
  const offers = await ctx.repos.offers.listPendingForWorker(actor.userId, ctx.clock.now());
  const tasks = await Promise.all(offers.map((o) => ctx.repos.tasks.findById(o.taskId)));
  return offers.map((offer, i) => {
    const task = tasks[i]!;
    return {
      offer,
      task: {
        id: task.id,
        categorySlug: task.categorySlug,
        title: task.title,
        description: task.description,
        budgetPaise: task.budgetPaise,
        scheduledFor: task.scheduledFor,
        // Approximate location until the worker accepts (about 1 km precision).
        approxLocation: {
          lat: Math.round(task.lat * 100) / 100,
          lng: Math.round(task.lng * 100) / 100,
        },
      },
    };
  });
}

export async function respondToOffer(
  ctx: AppContext,
  actor: Actor,
  offerId: string,
  decision: 'accept' | 'decline',
) {
  const now = ctx.clock.now();
  return ctx.uow.run(async (repos) => {
    const offer = await repos.offers.findById(offerId);
    if (!offer || offer.workerId !== actor.userId) throw new NotFoundError('Offer', offerId);
    const task = await repos.tasks.findByIdForUpdate(offer.taskId);
    if (!task) throw new NotFoundError('Task', offer.taskId);
    if (offer.status !== 'pending' || offer.expiresAt <= now || task.status !== 'offered') {
      throw new BusinessRuleError('offer_closed', 'This offer is no longer open');
    }
    if (decision === 'decline') {
      await repos.offers.setStatus(offer.id, 'declined', now);
      if ((await repos.offers.countPending(task.id, now)) === 0) {
        await repos.tasks.update(task.id, { status: 'open' }, now);
      }
      return repos.tasks.findById(task.id);
    }
    const worker = await repos.users.findById(actor.userId);
    if (worker?.status !== 'active') throw new ForbiddenError('Account is not active');
    await repos.offers.setStatus(offer.id, 'accepted', now);
    await repos.offers.closeOthers(task.id, offer.id, 'superseded', now);
    return repos.tasks.update(
      task.id,
      { status: 'assigned', assignedWorkerId: actor.userId, assignedAt: now, otpFailedAttempts: 0 },
      now,
    );
  });
}

export async function cancelTask(ctx: AppContext, actor: Actor, taskId: string, reason: string) {
  const now = ctx.clock.now();
  return ctx.uow.run(async (repos) => {
    const task = await repos.tasks.findByIdForUpdate(taskId);
    if (!task) throw new NotFoundError('Task', taskId);
    requireCustomer(task, actor);
    assertTransition(task.status, 'cancelled');
    await repos.offers.closeOthers(taskId, null, 'withdrawn', now);
    return repos.tasks.update(
      taskId,
      {
        status: 'cancelled',
        cancelledAt: now,
        cancelReason: reason.trim() || 'Cancelled by customer',
      },
      now,
    );
  });
}

/** The customer reads these codes to the worker: start on arrival, finish when satisfied. */
export async function getJobCodes(ctx: AppContext, actor: Actor, taskId: string) {
  const task = await loadTask(ctx, taskId);
  requireCustomer(task, actor);
  if (!task.assignedWorkerId || !['assigned', 'in_progress'].includes(task.status)) {
    throw new BusinessRuleError('task_state', 'Codes are available once a worker is assigned');
  }
  const code = (purpose: JobCodePurpose) =>
    deriveJobCode(ctx.settings.hashPepper, task.id, task.assignedWorkerId!, purpose);
  return {
    startCode: task.status === 'assigned' ? code('start') : null,
    finishCode: task.status === 'in_progress' ? code('finish') : null,
  };
}

async function checkCode(ctx: AppContext, task: Task, purpose: JobCodePurpose, code: string) {
  if (task.otpFailedAttempts >= TASK_POLICY.maxOtpAttempts) {
    throw new RateLimitedError('Too many wrong codes. Ask the customer to contact support.');
  }
  if (!verifyJobCode(ctx.settings.hashPepper, task.id, task.assignedWorkerId!, purpose, code)) {
    // Stored outside the transaction so the failed attempt counts even though we throw.
    await ctx.repos.tasks.update(
      task.id,
      { otpFailedAttempts: task.otpFailedAttempts + 1 },
      ctx.clock.now(),
    );
    throw new BusinessRuleError('wrong_code', 'That code is not right');
  }
}

export async function startTask(
  ctx: AppContext,
  actor: Actor,
  taskId: string,
  input: { code: string; location?: GeoPoint },
) {
  const task = await loadTask(ctx, taskId);
  requireAssignedWorker(task, actor);
  assertTransition(task.status, 'in_progress');
  await checkCode(ctx, task, 'start', input.code);
  const distance = input.location ? distanceMeters(input.location, task) : null;
  const now = ctx.clock.now();
  return ctx.repos.tasks.update(
    taskId,
    { status: 'in_progress', startedAt: now, startDistanceM: distance, otpFailedAttempts: 0 },
    now,
  );
}

export async function completeTask(
  ctx: AppContext,
  actor: Actor,
  taskId: string,
  input: { code: string },
) {
  const task = await loadTask(ctx, taskId);
  requireAssignedWorker(task, actor);
  assertTransition(task.status, 'completed');
  await checkCode(ctx, task, 'finish', input.code);
  const now = ctx.clock.now();
  return ctx.repos.tasks.update(
    taskId,
    { status: 'completed', completedAt: now, otpFailedAttempts: 0 },
    now,
  );
}

/** Customer reports that the assigned worker did not come. The worker loses Karma; the task reopens. */
export async function reportNoShow(ctx: AppContext, actor: Actor, taskId: string) {
  const now = ctx.clock.now();
  return ctx.uow.run(async (repos) => {
    const task = await repos.tasks.findByIdForUpdate(taskId);
    if (!task) throw new NotFoundError('Task', taskId);
    requireCustomer(task, actor);
    if (task.status !== 'assigned' || !task.assignedWorkerId) {
      throw new BusinessRuleError(
        'task_state',
        'Only an assigned task that has not started can be reported',
      );
    }
    const earliest = task.scheduledFor.getTime() + TASK_POLICY.noShowAfterMinutes * MINUTE_MS;
    if (now.getTime() < earliest) {
      throw new BusinessRuleError(
        'too_early',
        `You can report a no-show ${TASK_POLICY.noShowAfterMinutes} minutes after the scheduled time`,
      );
    }
    await recordReliabilityEvent(repos, now, {
      userId: task.assignedWorkerId,
      source: 'no_show',
      sourceId: task.id,
      reason: 'Did not arrive for an accepted job',
    });
    return repos.tasks.update(
      task.id,
      { status: 'open', assignedWorkerId: null, assignedAt: null, otpFailedAttempts: 0 },
      now,
    );
  });
}

/** Scheduled maintenance: expire stale offers and reopen tasks nobody accepted. */
export async function expireOffers(ctx: AppContext) {
  const now = ctx.clock.now();
  return ctx.uow.run(async (repos) => {
    const taskIds = await repos.offers.expireDue(now);
    let reopened = 0;
    for (const taskId of taskIds) {
      const task = await repos.tasks.findByIdForUpdate(taskId);
      if (task?.status === 'offered' && (await repos.offers.countPending(taskId, now)) === 0) {
        await repos.tasks.update(taskId, { status: 'open' }, now);
        reopened++;
      }
    }
    return { expiredOfferTasks: taskIds.length, reopenedTasks: reopened };
  });
}
