import type { Actor, AppContext } from '../../../application/context.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/domain/errors.js';
import { newId } from '../../../shared/security/crypto.js';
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
  return ctx.repos.messages.create({
    id: newId(),
    taskId,
    senderId: actor.userId,
    body: body.trim(),
    createdAt: ctx.clock.now(),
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
