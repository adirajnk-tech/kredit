import type { AppContext } from '../../../application/context.js';
import type { Notification } from './ports.js';

/**
 * Fire-and-forget notification after a transaction commits. Failures are logged by the adapter
 * and never undo or fail the business action.
 */
export function notifyAfterCommit(ctx: AppContext, userIds: string[], notification: Notification) {
  for (const userId of userIds) {
    void ctx.notifier.notify(userId, notification).catch(() => undefined);
  }
}
