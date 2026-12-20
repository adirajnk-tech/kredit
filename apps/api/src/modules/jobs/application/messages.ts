import type { Actor, AppContext } from '../../../application/context.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/domain/errors.js';
import { newId } from '../../../shared/security/crypto.js';
import { raiseSignals } from '../../trust-safety/application/risk.js';
import { assessMessage, FLAGGED_SIGNALS } from '../../trust-safety/domain/scam-detector.js';
import { partyOf } from '../domain/task.js';

async function requireParty(ctx: AppContext, actor: Actor, taskId: string) {
  const task = await ctx.repos.tasks.findById(taskId);
  if (!task || partyOf(task, actor.userId) === 'none') throw new NotFoundError('Task', taskId);
  return task;
}

export async function postMessage(ctx: AppContext, actor: Actor, taskId: string, body: string) {
  const task = await requireParty(ctx, actor, taskId);
  if (task.status === 'closed' || task.status === 'cancelled') {
    throw new BusinessRuleError('chat_closed', 'Chat is closed for this task');
  }
  const now = ctx.clock.now();
  const text = body.trim();
  // Delivered either way; the reader sees a warning, and money or OTP requests go to review.
  const assessment = assessMessage(text, {
    jobCodeContext: task.status === 'assigned' || task.status === 'in_progress',
  });
  return ctx.uow.run(async (repos) => {
    const message = await repos.messages.create({
      id: newId(),
      taskId,
      senderId: actor.userId,
      body: text,
      warning: assessment.warning,
      createdAt: now,
    });
    const serious = assessment.signals.filter((s) => FLAGGED_SIGNALS.includes(s));
    if (serious.length) {
      await raiseSignals(repos, now, actor.userId, `message:${message.id}`, [
        { rule: 'scam_language', severity: 'medium', details: { taskId, signals: serious } },
      ]);
    }
    return message;
  });
}

export async function listMessages(
  ctx: AppContext,
  actor: Actor,
  taskId: string,
  query: { after?: Date; limit?: number },
) {
  await requireParty(ctx, actor, taskId);
  return ctx.repos.messages.list(taskId, query.after ?? null, Math.min(query.limit ?? 50, 200));
}
