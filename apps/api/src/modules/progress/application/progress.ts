import type { Actor, AppContext } from '../../../application/context.js';
import { badgesForUser } from '../../verification/application/verification.js';
import { computeProgress } from '../domain/progress.js';

/** Level, badges, streak and this week's quests for the signed-in person. */
export async function getMyProgress(ctx: AppContext, actor: Actor) {
  const now = ctx.clock.now();
  const [events, ratings, verification, posted] = await Promise.all([
    ctx.repos.karma.listSince(actor.userId, new Date(0)),
    ctx.repos.ratings.listReceived(actor.userId, 500),
    badgesForUser(ctx.repos, actor.userId, now),
    ctx.repos.tasks.list({
      userId: actor.userId,
      as: 'customer',
      statuses: ['closed'],
      limit: 100,
    }),
  ]);
  return computeProgress(
    {
      events,
      ratingsReceived: ratings,
      verificationLevel: verification.level,
      jobsPosted: posted.length,
    },
    now,
  );
}
