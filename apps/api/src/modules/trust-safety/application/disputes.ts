import type { Actor, AppContext } from '../../../application/context.js';
import { HOUR_MS } from '../../../shared/domain/clock.js';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../../shared/domain/errors.js';
import { newId } from '../../../shared/security/crypto.js';
import { assertTransition, partyOf, TASK_POLICY } from '../../jobs/domain/task.js';
import { recordReliabilityEvent } from '../../karma/application/karma.js';
import type { StaffActor } from '../../staff/application/ports.js';
import { requirePermission } from '../../staff/application/staff-auth.js';
import type { DisputeKind, DisputeOutcome } from './ports.js';

export async function raiseDispute(
  ctx: AppContext,
  actor: Actor,
  taskId: string,
  input: { kind: DisputeKind; description: string },
) {
  const now = ctx.clock.now();
  return ctx.uow.run(async (repos) => {
    const task = await repos.tasks.findByIdForUpdate(taskId);
    if (!task || partyOf(task, actor.userId) === 'none') throw new NotFoundError('Task', taskId);
    assertTransition(task.status, 'disputed');
    const since = task.completedAt ?? task.startedAt;
    if (since && now.getTime() > since.getTime() + TASK_POLICY.disputeWindowHours * HOUR_MS) {
      throw new BusinessRuleError('dispute_window', 'Disputes must be raised within 48 hours');
    }
    if (await repos.disputes.findOpenForTask(taskId)) {
      throw new ConflictError('A dispute is already open for this task');
    }
    await repos.tasks.update(taskId, { status: 'disputed' }, now);
    return repos.disputes.create({
      id: newId(),
      taskId,
      raisedBy: actor.userId,
      kind: input.kind,
      description: input.description.trim(),
      createdAt: now,
    });
  });
}

/**
 * Admin resolution. The party at fault loses Karma. The task moves to `paid` (rating continues),
 * `closed` or `cancelled`.
 */
export async function resolveDispute(
  ctx: AppContext,
  admin: StaffActor,
  disputeId: string,
  input: { outcome: DisputeOutcome; note: string; taskStatus: 'paid' | 'closed' | 'cancelled' },
) {
  requirePermission(admin, 'disputes.resolve');
  const now = ctx.clock.now();
  return ctx.uow.run(async (repos) => {
    const dispute = await repos.disputes.findById(disputeId);
    if (!dispute) throw new NotFoundError('Dispute', disputeId);
    if (dispute.status !== 'open') throw new ConflictError('This dispute is already resolved');
    const task = await repos.tasks.findByIdForUpdate(dispute.taskId);
    if (!task) throw new NotFoundError('Task', dispute.taskId);
    assertTransition(task.status, input.taskStatus);

    const atFault =
      input.outcome === 'worker_at_fault'
        ? task.assignedWorkerId
        : input.outcome === 'customer_at_fault'
          ? task.customerId
          : null;
    if (atFault) {
      await recordReliabilityEvent(repos, now, {
        userId: atFault,
        source: 'dispute',
        sourceId: dispute.id,
        reason: `Lost a dispute (${dispute.kind})`,
      });
    }

    const payment = await repos.payments.findByTaskId(task.id);
    if (payment && payment.status !== 'confirmed') {
      if (input.taskStatus === 'paid') await repos.payments.setStatus(payment.id, 'confirmed', now);
      else if (input.taskStatus === 'cancelled')
        await repos.payments.setStatus(payment.id, 'rejected', now);
    }
    if (input.taskStatus === 'paid' && !payment) {
      throw new BusinessRuleError(
        'payment_missing',
        'No payment is recorded, so the task cannot be marked paid',
      );
    }

    await repos.tasks.update(
      task.id,
      {
        status: input.taskStatus,
        ...(input.taskStatus === 'closed' ? { closedAt: now } : {}),
        ...(input.taskStatus === 'cancelled'
          ? { cancelledAt: now, cancelReason: 'Dispute resolution' }
          : {}),
      },
      now,
    );
    const resolved = await repos.disputes.resolve(dispute.id, {
      outcome: input.outcome,
      resolvedBy: admin.staffId,
      note: input.note,
      now,
    });
    await repos.audit.record({
      id: newId(),
      actorId: null,
      staffId: admin.staffId,
      action: 'dispute.resolve',
      targetType: 'dispute',
      targetId: dispute.id,
      details: { outcome: input.outcome, taskStatus: input.taskStatus },
      now,
    });
    return resolved;
  });
}
