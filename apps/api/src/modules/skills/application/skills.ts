import type { Actor, AppContext } from '../../../application/context.js';
import { DAY_MS } from '../../../shared/domain/clock.js';
import {
  BusinessRuleError,
  NotFoundError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import { boundingBox, distanceMeters, type GeoPoint } from '../../../shared/domain/geo.js';
import { newId } from '../../../shared/security/crypto.js';
import { awardCommunityKarma } from '../../karma/application/karma.js';
import { notifyAfterCommit } from '../../notifications/application/notify.js';
import { assessMessage } from '../../trust-safety/domain/scam-detector.js';
import { assertActive, assertAdult } from '../../users/domain/user.js';
import { badgesForUsers } from '../../verification/application/verification.js';
import {
  type Exchange,
  matchesQuery,
  normalizeTags,
  type SessionExchange,
  SKILL_POLICY,
  type SkillListing,
  type SkillSession,
} from '../domain/skill.js';

async function requireActiveAdult(ctx: AppContext, userId: string) {
  const user = await ctx.repos.users.findById(userId);
  if (!user) throw new NotFoundError('User', userId);
  assertActive(user);
  assertAdult(user);
  return user;
}

export interface ListingInput {
  title: string;
  description?: string | null;
  tags?: string[];
  exchange: Exchange;
  ratePaise?: number | null;
  location: GeoPoint;
  area?: string | null;
  remote?: boolean;
}

function checkListing(input: Partial<ListingInput>) {
  if (input.exchange === 'karma' && input.ratePaise) {
    throw new ValidationError('A Karma-only listing has no price', { field: 'ratePaise' });
  }
  const text = `${input.title ?? ''} ${input.description ?? ''}`;
  if (assessMessage(text, { jobCodeContext: false }).signals.includes('payment_request')) {
    throw new ValidationError(
      'Listings cannot ask for fees or deposits. Set a price per hour instead.',
      { field: 'description' },
    );
  }
}

export async function createListing(ctx: AppContext, actor: Actor, input: ListingInput) {
  const now = ctx.clock.now();
  await requireActiveAdult(ctx, actor.userId);
  checkListing(input);
  if (
    (await ctx.repos.skills.countActiveListings(actor.userId)) >= SKILL_POLICY.maxListingsPerUser
  ) {
    throw new BusinessRuleError(
      'listing_limit',
      `You can list up to ${SKILL_POLICY.maxListingsPerUser} skills`,
    );
  }
  const listing = await ctx.repos.skills.createListing(
    {
      id: newId(),
      userId: actor.userId,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      tags: normalizeTags(input.tags ?? []),
      exchange: input.exchange,
      ratePaise: input.exchange === 'karma' ? null : (input.ratePaise ?? null),
      area: input.area?.trim() || null,
      lat: input.location.lat,
      lng: input.location.lng,
      remote: input.remote ?? false,
    },
    now,
  );
  return presentListing(listing);
}

export async function updateListing(
  ctx: AppContext,
  actor: Actor,
  id: string,
  patch: Partial<Omit<ListingInput, 'location'>> & { status?: 'active' | 'paused' },
) {
  const listing = await ctx.repos.skills.findListing(id);
  if (!listing || listing.userId !== actor.userId || listing.status === 'hidden') {
    throw new NotFoundError('Listing', id);
  }
  checkListing({ ...listing, ...patch });
  const updated = await ctx.repos.skills.updateListing(
    id,
    {
      ...(patch.title ? { title: patch.title.trim() } : {}),
      ...(patch.description !== undefined
        ? { description: patch.description?.trim() || null }
        : {}),
      ...(patch.tags ? { tags: normalizeTags(patch.tags) } : {}),
      ...(patch.exchange ? { exchange: patch.exchange } : {}),
      ...(patch.ratePaise !== undefined ? { ratePaise: patch.ratePaise } : {}),
      ...(patch.remote !== undefined ? { remote: patch.remote } : {}),
      ...(patch.status ? { status: patch.status } : {}),
    },
    ctx.clock.now(),
  );
  return presentListing(updated);
}

export const presentListing = (l: SkillListing) => ({
  id: l.id,
  userId: l.userId,
  title: l.title,
  description: l.description,
  tags: l.tags,
  exchange: l.exchange,
  ratePaise: l.ratePaise,
  area: l.area,
  remote: l.remote,
  status: l.status,
  createdAt: l.createdAt,
});

export async function searchSkills(
  ctx: AppContext,
  actor: Actor,
  query: { near: GeoPoint; q?: string; exchange?: 'money' | 'karma' },
) {
  const now = ctx.clock.now();
  const rows = await ctx.repos.skills.listActive({
    box: boundingBox(query.near, SKILL_POLICY.searchRadiusMeters),
    limit: 200,
  });
  const found = rows
    .filter((l) => l.userId !== actor.userId)
    .filter((l) => l.remote || distanceMeters(query.near, l) <= SKILL_POLICY.searchRadiusMeters)
    .filter((l) => !query.q || matchesQuery(l, query.q))
    .filter((l) => !query.exchange || l.exchange === query.exchange || l.exchange === 'either')
    .map((l) => ({ l, d: distanceMeters(query.near, l) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 50);
  const userIds = [...new Set(found.map((f) => f.l.userId))];
  const [people, verification] = await Promise.all([
    Promise.all(userIds.map((id) => ctx.repos.users.findById(id))),
    badgesForUsers(ctx.repos, userIds, now),
  ]);
  const names = new Map(people.filter((p) => p !== null).map((p) => [p.id, p.displayName]));
  return found.map(({ l, d }) => ({
    ...presentListing(l),
    distanceKm: Math.round(d / 100) / 10,
    provider: {
      id: l.userId,
      displayName: names.get(l.userId) ?? null,
      badges: verification.get(l.userId)?.badges ?? [],
    },
  }));
}

export async function listMySkills(ctx: AppContext, actor: Actor) {
  const [listings, sessions] = await Promise.all([
    ctx.repos.skills.listByUser(actor.userId),
    ctx.repos.skills.listSessionsFor(actor.userId, 50),
  ]);
  const withTitles = await Promise.all(
    sessions.map(async (s) => {
      const [listing, other] = await Promise.all([
        ctx.repos.skills.findListing(s.listingId),
        ctx.repos.users.findById(s.providerId === actor.userId ? s.learnerId : s.providerId),
      ]);
      return {
        ...presentSession(s),
        role: s.providerId === actor.userId ? ('provider' as const) : ('learner' as const),
        title: listing?.title ?? '',
        otherPerson: {
          id: other?.id ?? null,
          displayName: other?.displayName ?? null,
          // Numbers are shared only after the helper accepts, so the two can fix a time.
          phone: s.status === 'accepted' ? (other?.phoneE164 ?? null) : null,
        },
      };
    }),
  );
  return {
    listings: listings.filter((l) => l.status !== 'hidden').map(presentListing),
    sessions: withTitles,
  };
}

const presentSession = (s: SkillSession) => ({
  id: s.id,
  listingId: s.listingId,
  exchange: s.exchange,
  message: s.message,
  status: s.status,
  stars: s.stars,
  completedAt: s.completedAt,
  createdAt: s.createdAt,
});

export async function requestSession(
  ctx: AppContext,
  actor: Actor,
  listingId: string,
  input: { exchange: SessionExchange; message: string },
) {
  const now = ctx.clock.now();
  await requireActiveAdult(ctx, actor.userId);
  const listing = await ctx.repos.skills.findListing(listingId);
  if (!listing || listing.status !== 'active') throw new NotFoundError('Listing', listingId);
  if (listing.userId === actor.userId)
    throw new BusinessRuleError('own_listing', 'This is your own listing');
  if (listing.exchange !== 'either' && listing.exchange !== input.exchange) {
    throw new BusinessRuleError(
      'exchange_mismatch',
      `This person offers it for ${listing.exchange} only`,
    );
  }
  if (
    (await ctx.repos.skills.countOpenRequests(actor.userId)) >=
    SKILL_POLICY.maxOpenRequestsPerLearner
  ) {
    throw new BusinessRuleError('too_many_requests', 'Finish or cancel some requests first');
  }
  const session = await ctx.repos.skills.createSession(
    {
      id: newId(),
      listingId,
      providerId: listing.userId,
      learnerId: actor.userId,
      exchange: input.exchange,
      message: input.message.trim(),
    },
    now,
  );
  notifyAfterCommit(ctx, [listing.userId], {
    title: 'Someone wants to learn from you',
    body: listing.title,
    data: { type: 'skill_request', sessionId: session.id },
  });
  return presentSession(session);
}

async function loadSession(ctx: AppContext, actor: Actor, id: string) {
  const s = await ctx.repos.skills.findSession(id);
  if (!s || (s.providerId !== actor.userId && s.learnerId !== actor.userId)) {
    throw new NotFoundError('Session', id);
  }
  return s;
}

export async function respondToSession(ctx: AppContext, actor: Actor, id: string, accept: boolean) {
  const s = await loadSession(ctx, actor, id);
  if (s.providerId !== actor.userId) throw new NotFoundError('Session', id);
  if (s.status !== 'requested') throw new BusinessRuleError('session_state', 'Already answered');
  const updated = await ctx.repos.skills.updateSession(
    id,
    { status: accept ? 'accepted' : 'declined' },
    ctx.clock.now(),
  );
  notifyAfterCommit(ctx, [s.learnerId], {
    title: accept ? 'Your skill request was accepted' : 'Your skill request was declined',
    body: accept ? 'Agree a time in person or on a call.' : 'Try someone else nearby.',
    data: { type: 'skill_session', sessionId: id },
  });
  return presentSession(updated);
}

export async function cancelSession(ctx: AppContext, actor: Actor, id: string) {
  const s = await loadSession(ctx, actor, id);
  if (s.status !== 'requested' && s.status !== 'accepted') {
    throw new BusinessRuleError('session_state', 'This session is closed');
  }
  return presentSession(
    await ctx.repos.skills.updateSession(id, { status: 'cancelled' }, ctx.clock.now()),
  );
}

/**
 * The learner confirms the session happened and rates it. For a Karma session the helper earns a
 * little capped Karma, at most once a week for the same two people.
 */
export async function completeSession(ctx: AppContext, actor: Actor, id: string, stars: number) {
  const now = ctx.clock.now();
  const s = await loadSession(ctx, actor, id);
  if (s.learnerId !== actor.userId) {
    throw new BusinessRuleError('learner_confirms', 'The learner confirms the session');
  }
  if (s.status !== 'accepted')
    throw new BusinessRuleError('session_state', 'Only an accepted session can be completed');
  if (stars < 1 || stars > 5) throw new ValidationError('Stars must be 1 to 5', { field: 'stars' });
  return ctx.uow.run(async (repos) => {
    let karma = 0;
    if (s.exchange === 'karma' && stars >= 3) {
      const last = await repos.skills.lastKarmaSessionBetween(s.providerId, s.learnerId);
      const cooled =
        !last || now.getTime() - last.getTime() >= SKILL_POLICY.pairCooldownDays * DAY_MS;
      const sharedDevice = await repos.devices.shareDevice(s.providerId, s.learnerId);
      if (cooled && !sharedDevice) {
        const listing = await repos.skills.findListing(s.listingId);
        karma = await awardCommunityKarma(repos, {
          userId: s.providerId,
          source: 'skill',
          sourceId: s.id,
          points: SKILL_POLICY.karmaPerSession,
          capPer30Days: SKILL_POLICY.maxSkillKarmaPer30Days,
          reason: `Helped someone learn: ${listing?.title ?? 'a skill'}`,
          now,
        });
      }
    }
    const updated = await repos.skills.updateSession(
      id,
      { status: 'completed', stars, completedAt: now },
      now,
    );
    return { session: presentSession(updated), providerKarma: karma };
  });
}

export async function hideListing(ctx: AppContext, id: string) {
  const l = await ctx.repos.skills.findListing(id);
  if (!l) throw new NotFoundError('Listing', id);
  return presentListing(
    await ctx.repos.skills.updateListing(id, { status: 'hidden' }, ctx.clock.now()),
  );
}
