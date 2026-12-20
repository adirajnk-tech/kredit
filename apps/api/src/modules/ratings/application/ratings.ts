import type { Actor, AppContext } from '../../../application/context.js';
import { HOUR_MS } from '../../../shared/domain/clock.js';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../../shared/domain/errors.js';
import { newId } from '../../../shared/security/crypto.js';
import { partyOf } from '../../jobs/domain/task.js';
import { awardJobKarma } from '../../karma/application/karma.js';
import type { Rating } from './ports.js';

export const RATING_TAGS = {
  customer_to_worker: [
    'on_time',
    'clean_work',
    'fair_price',
    'polite',
    'skilled',
    'late',
    'rude',
    'poor_quality',
  ],
  worker_to_customer: [
    'clear_instructions',
    'paid_promptly',
    'respectful',
    'safe_place',
    'late_payment',
    'rude',
  ],
} as const;

/** A rating stays hidden from the other side until both have rated or this time has passed. */
export const RATING_REVEAL_HOURS = 48;

export async function submitRating(
  ctx: AppContext,
  actor: Actor,
  taskId: string,
  input: { stars: number; tags?: string[]; comment?: string | null },
) {
  const now = ctx.clock.now();
  return ctx.uow.run(async (repos) => {
    const task = await repos.tasks.findByIdForUpdate(taskId);
    if (!task) throw new NotFoundError('Task', taskId);
    const party = partyOf(task, actor.userId);
    if (party === 'none') throw new NotFoundError('Task', taskId);
    if (task.status !== 'paid') {
      throw new BusinessRuleError('task_state', 'You can rate once the payment is confirmed');
    }
    const existing = await repos.ratings.listForTask(taskId);
    if (existing.some((r) => r.raterId === actor.userId)) {
      throw new ConflictError('You already rated this task');
    }
    const direction = party === 'customer' ? 'customer_to_worker' : 'worker_to_customer';
    const allowedTags = new Set<string>(RATING_TAGS[direction]);
    const rating = await repos.ratings.create({
      id: newId(),
      taskId,
      raterId: actor.userId,
      rateeId: party === 'customer' ? task.assignedWorkerId! : task.customerId,
      direction,
      stars: input.stars,
      tags: [...new Set(input.tags ?? [])].filter((t) => allowedTags.has(t)),
      comment: input.comment?.trim() || null,
      createdAt: now,
    });

    if (direction === 'customer_to_worker') {
      const payment = await repos.payments.findByTaskId(taskId);
      if (payment?.status === 'confirmed') {
        await awardJobKarma(repos, now, {
          taskId,
          customerId: task.customerId,
          workerId: task.assignedWorkerId!,
          amountPaise: payment.amountPaise,
          stars: input.stars,
          payerVpa: payment.payerVpa,
        });
      }
    }
    if (existing.length + 1 >= 2) {
      await repos.tasks.update(taskId, { status: 'closed', closedAt: now }, now);
    }
    return rating;
  });
}

export function isRevealed(rating: Rating, all: Rating[], now: Date) {
  const bothRated = all.length >= 2;
  return bothRated || now.getTime() >= rating.createdAt.getTime() + RATING_REVEAL_HOURS * HOUR_MS;
}

export async function getTaskRatings(ctx: AppContext, actor: Actor, taskId: string) {
  const task = await ctx.repos.tasks.findById(taskId);
  if (!task || partyOf(task, actor.userId) === 'none') throw new NotFoundError('Task', taskId);
  const now = ctx.clock.now();
  const all = await ctx.repos.ratings.listForTask(taskId);
  return all.map((r) =>
    r.raterId === actor.userId || isRevealed(r, all, now)
      ? { ...r, hidden: false }
      : {
          id: r.id,
          direction: r.direction,
          raterId: r.raterId,
          hidden: true,
          createdAt: r.createdAt,
        },
  );
}

/** Revealed ratings a person received, for profiles and the public Karma page. */
export async function listReceivedRatings(ctx: AppContext, userId: string, limit = 20) {
  const now = ctx.clock.now();
  const received = await ctx.repos.ratings.listReceived(userId, Math.min(limit, 100));
  const visible: Rating[] = [];
  for (const r of received) {
    const all = await ctx.repos.ratings.listForTask(r.taskId);
    if (isRevealed(r, all, now)) visible.push(r);
  }
  return visible.map(({ id, stars, tags, comment, direction, createdAt }) => ({
    id,
    stars,
    tags,
    comment,
    direction,
    createdAt,
  }));
}
