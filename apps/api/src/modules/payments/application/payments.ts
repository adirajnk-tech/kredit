import type { Actor, AppContext } from '../../../application/context.js';
import { MINUTE_MS } from '../../../shared/domain/clock.js';
import {
  BusinessRuleError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import { newId } from '../../../shared/security/crypto.js';
import { assertTransition } from '../../jobs/domain/task.js';
import { recordReliabilityEvent } from '../../karma/application/karma.js';
import { KARMA_POLICY } from '../../karma/domain/karma-policy.js';
import { notifyAfterCommit } from '../../notifications/application/notify.js';
import { raiseSignals } from '../../trust-safety/application/risk.js';
import {
  amountMismatch,
  jobTooFast,
  newAccountBurst,
} from '../../trust-safety/domain/risk-rules.js';
import { normalizeUpiVpa } from '../../users/domain/user.js';

/**
 * Pilot payment flow (no gateway, zero cost): the customer pays the worker's UPI ID from any UPI
 * app, then records the 12-digit UPI reference (UTR). The worker confirms the money arrived.
 * Only confirmed payments count for Karma. See docs/adr/0004-pilot-payments-upi-reference.md.
 */

/** Builds a standard UPI deep link that opens GPay, PhonePe, Paytm or any UPI app. */
export function buildUpiLink(input: {
  vpa: string;
  payeeName: string;
  amountPaise: number;
  note: string;
}) {
  const params = new URLSearchParams({
    pa: input.vpa,
    pn: input.payeeName,
    am: (input.amountPaise / 100).toFixed(2),
    cu: 'INR',
    tn: input.note.slice(0, 50),
  });
  return `upi://pay?${params.toString()}`;
}

export async function getPaymentInstructions(ctx: AppContext, actor: Actor, taskId: string) {
  const task = await ctx.repos.tasks.findById(taskId);
  if (!task || task.customerId !== actor.userId) throw new NotFoundError('Task', taskId);
  if (task.status !== 'completed' || !task.assignedWorkerId) {
    throw new BusinessRuleError('task_state', 'Pay after the worker finishes the job');
  }
  const [worker, profile] = await Promise.all([
    ctx.repos.users.findById(task.assignedWorkerId),
    ctx.repos.workerProfiles.findByUserId(task.assignedWorkerId),
  ]);
  if (!profile?.upiVpa) throw new BusinessRuleError('no_upi', 'The worker has not added a UPI ID');
  const payeeName = worker?.displayName ?? 'KREDIT worker';
  return {
    payeeVpa: profile.upiVpa,
    payeeName,
    suggestedAmountPaise: task.budgetPaise,
    upiLink: buildUpiLink({
      vpa: profile.upiVpa,
      payeeName,
      amountPaise: task.budgetPaise,
      note: `KREDIT ${task.title}`,
    }),
  };
}

const UTR_PATTERN = /^\d{12}$/;

export async function reportPayment(
  ctx: AppContext,
  actor: Actor,
  taskId: string,
  input: { amountPaise: number; upiReference: string; payerVpa?: string | null },
) {
  const upiReference = input.upiReference.replace(/\s/g, '');
  if (!UTR_PATTERN.test(upiReference)) {
    throw new ValidationError('The UPI reference is the 12-digit number in your UPI app', {
      field: 'upiReference',
    });
  }
  const payerVpa = input.payerVpa ? normalizeUpiVpa(input.payerVpa) : null;
  if (input.payerVpa && !payerVpa)
    throw new ValidationError('Invalid UPI ID', { field: 'payerVpa' });
  const now = ctx.clock.now();

  const payment = await ctx.uow.run(async (repos) => {
    const task = await repos.tasks.findByIdForUpdate(taskId);
    if (!task || task.customerId !== actor.userId) throw new NotFoundError('Task', taskId);
    if (task.status !== 'completed' || !task.assignedWorkerId) {
      throw new BusinessRuleError('task_state', 'Pay after the worker finishes the job');
    }
    if (await repos.payments.findByTaskId(taskId)) {
      throw new ConflictError('A payment is already recorded for this task');
    }
    if (await repos.payments.findByUpiReference(upiReference)) {
      throw new ConflictError('This UPI reference was already used');
    }
    return repos.payments.create({
      id: newId(),
      taskId,
      payerId: actor.userId,
      payeeId: task.assignedWorkerId,
      amountPaise: input.amountPaise,
      method: 'upi_direct',
      upiReference,
      payerVpa,
      reportedAt: now,
    });
  });
  notifyAfterCommit(ctx, [payment.payeeId], {
    title: 'Payment recorded',
    body: 'Check your UPI app and confirm the money arrived to earn Karma.',
    data: { screen: 'task', taskId },
  });
  return payment;
}

/** The worker confirms the money arrived (or says it did not, which opens a dispute). */
export async function confirmPayment(
  ctx: AppContext,
  actor: Actor,
  taskId: string,
  input: { received: boolean; note?: string },
) {
  const now = ctx.clock.now();
  return ctx.uow.run(async (repos) => {
    const task = await repos.tasks.findByIdForUpdate(taskId);
    if (!task) throw new NotFoundError('Task', taskId);
    if (task.assignedWorkerId !== actor.userId)
      throw new ForbiddenError('Only the worker can confirm payment');
    const payment = await repos.payments.findByTaskId(taskId);
    if (payment?.status !== 'reported') {
      throw new BusinessRuleError('payment_state', 'There is no payment waiting for confirmation');
    }

    if (!input.received) {
      assertTransition(task.status, 'disputed');
      await repos.payments.setStatus(payment.id, 'disputed', now);
      await repos.tasks.update(taskId, { status: 'disputed' }, now);
      const dispute = await repos.disputes.create({
        id: newId(),
        taskId,
        raisedBy: actor.userId,
        kind: 'payment_not_received',
        description: input.note?.trim() || 'Worker reports the payment did not arrive',
        createdAt: now,
      });
      return { payment: await repos.payments.findByTaskId(taskId), dispute };
    }

    assertTransition(task.status, 'paid');
    const confirmed = await repos.payments.setStatus(payment.id, 'confirmed', now);
    await repos.tasks.update(taskId, { status: 'paid' }, now);

    // Fraud checks on the completed, paid job (flags for review, never automatic punishment).
    const worker = await repos.users.findById(actor.userId);
    const lifetime = (await repos.karma.workerStats(actor.userId, now)).lifetimePaidJobs;
    await raiseSignals(repos, now, actor.userId, taskId, [
      jobTooFast(task.startedAt, task.completedAt, payment.amountPaise),
      amountMismatch(payment.amountPaise, task.budgetPaise),
      worker ? newAccountBurst(worker.createdAt, lifetime, now) : null,
    ]);

    // On-time bonus: started within the grace period, with GPS presence proof.
    const graceMs = KARMA_POLICY.reliability.onTimeGraceMinutes * MINUTE_MS;
    const onTime =
      task.startedAt !== null &&
      task.startedAt.getTime() <= task.scheduledFor.getTime() + graceMs &&
      task.startDistanceM !== null &&
      task.startDistanceM <= KARMA_POLICY.presenceRadiusMeters;
    if (onTime) {
      await recordReliabilityEvent(repos, now, {
        userId: actor.userId,
        source: 'on_time',
        sourceId: taskId,
        reason: 'Arrived on time (code and location confirmed)',
      });
    }
    notifyAfterCommit(ctx, [task.customerId], {
      title: 'Payment confirmed',
      body: 'Rate your worker to finish the job.',
      data: { screen: 'task', taskId },
    });
    return { payment: confirmed, dispute: null };
  });
}
