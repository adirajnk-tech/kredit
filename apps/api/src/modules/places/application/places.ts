import type { Actor, AppContext } from '../../../application/context.js';
import { DAY_MS } from '../../../shared/domain/clock.js';
import {
  BusinessRuleError,
  NotFoundError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import { boundingBox, distanceMeters, type GeoPoint } from '../../../shared/domain/geo.js';
import { newId } from '../../../shared/security/crypto.js';
import type { StaffActor } from '../../staff/application/ports.js';
import { requirePermission, staffAudit } from '../../staff/application/staff-auth.js';
import { assessMessage } from '../../trust-safety/domain/scam-detector.js';
import { assertActive } from '../../users/domain/user.js';
import {
  type Perspective,
  PLACE_POLICY,
  PLACE_TAGS,
  type Place,
  type PlaceKind,
  type PlaceReview,
  placeScore,
  sameName,
  topTags,
} from '../domain/place.js';

function summary(place: Place, reviews: PlaceReview[], from?: GeoPoint) {
  const mine = reviews.filter((r) => r.placeId === place.id);
  const guest = mine.filter((r) => r.perspective === 'guest');
  const worker = mine.filter((r) => r.perspective === 'worker');
  return {
    id: place.id,
    name: place.name,
    kind: place.kind,
    area: place.area,
    lat: place.lat,
    lng: place.lng,
    distanceKm: from ? Math.round(distanceMeters(from, place) / 100) / 10 : null,
    guests: { ...placeScore(guest), tags: topTags(guest) },
    workers: { ...placeScore(worker), tags: topTags(worker) },
  };
}

export async function addPlace(
  ctx: AppContext,
  actor: Actor,
  input: { name: string; kind: PlaceKind; area?: string | null; location: GeoPoint },
) {
  const now = ctx.clock.now();
  const user = await ctx.repos.users.findById(actor.userId);
  if (!user) throw new NotFoundError('User', actor.userId);
  assertActive(user);
  const nearby = await ctx.repos.places.listActiveIn(
    boundingBox(input.location, PLACE_POLICY.duplicateRadiusMeters),
    50,
  );
  const existing = nearby.find(
    (p) =>
      sameName(p.name, input.name) &&
      distanceMeters(p, input.location) <= PLACE_POLICY.duplicateRadiusMeters,
  );
  const place =
    existing ??
    (await ctx.repos.places.create(
      {
        id: newId(),
        name: input.name.trim(),
        kind: input.kind,
        area: input.area?.trim() || null,
        lat: input.location.lat,
        lng: input.location.lng,
        addedBy: actor.userId,
      },
      now,
    ));
  return {
    place: summary(place, await ctx.repos.places.listReviews([place.id])),
    existed: !!existing,
  };
}

export async function searchPlaces(
  ctx: AppContext,
  query: { near: GeoPoint; q?: string; kind?: PlaceKind },
) {
  const rows = await ctx.repos.places.listActiveIn(
    boundingBox(query.near, PLACE_POLICY.searchRadiusMeters),
    300,
  );
  const words = query.q?.toLowerCase().split(/\s+/).filter(Boolean) ?? [];
  const found = rows
    .filter((p) => distanceMeters(query.near, p) <= PLACE_POLICY.searchRadiusMeters)
    .filter((p) => !query.kind || p.kind === query.kind)
    .filter((p) => words.every((w) => `${p.name} ${p.area ?? ''}`.toLowerCase().includes(w)))
    .sort((a, b) => distanceMeters(query.near, a) - distanceMeters(query.near, b))
    .slice(0, 50);
  const reviews = await ctx.repos.places.listReviews(found.map((p) => p.id));
  return found.map((p) => summary(p, reviews, query.near));
}

export async function getPlace(ctx: AppContext, actor: Actor, id: string) {
  const place = await ctx.repos.places.findById(id);
  if (!place || place.status !== 'active') throw new NotFoundError('Place', id);
  const reviews = await ctx.repos.places.listReviews([id]);
  const reviewers = await Promise.all(
    [...new Set(reviews.map((r) => r.userId))].map((uid) => ctx.repos.users.findById(uid)),
  );
  const firstName = new Map(
    reviewers
      .filter((u) => u !== null)
      .map((u) => [u.id, u.displayName?.split(' ')[0] ?? 'KREDIT user']),
  );
  return {
    ...summary(place, reviews),
    tagOptions: PLACE_TAGS,
    recent: reviews
      .filter((r) => r.comment || r.tags.length)
      .slice(0, 30)
      .map((r) => ({
        id: r.id,
        perspective: r.perspective,
        stars: r.stars,
        tags: r.tags,
        comment: r.comment,
        verifiedVisit: r.verifiedVisit,
        by: firstName.get(r.userId) ?? 'KREDIT user',
        mine: r.userId === actor.userId,
        at: r.updatedAt,
      })),
  };
}

/**
 * One review per person per perspective; writing again replaces the old one. A review written
 * within 300 m of the place is marked as a verified visit.
 */
export async function reviewPlace(
  ctx: AppContext,
  actor: Actor,
  placeId: string,
  input: {
    perspective: Perspective;
    stars: number;
    tags?: string[];
    comment?: string | null;
    location?: GeoPoint | null;
  },
) {
  const now = ctx.clock.now();
  const user = await ctx.repos.users.findById(actor.userId);
  if (!user) throw new NotFoundError('User', actor.userId);
  assertActive(user);
  const place = await ctx.repos.places.findById(placeId);
  if (!place || place.status !== 'active') throw new NotFoundError('Place', placeId);
  if (input.perspective === 'worker' && !user.roles.includes('worker')) {
    throw new BusinessRuleError('workers_only', 'Only workers can rate a place as an employer');
  }
  if (
    (await ctx.repos.places.countReviewsBySince(actor.userId, new Date(now.getTime() - DAY_MS))) >=
    PLACE_POLICY.maxReviewsPerDay
  ) {
    throw new BusinessRuleError('review_limit', 'You have written enough reviews for today');
  }
  const allowed = new Set(PLACE_TAGS[input.perspective]);
  const tags = [...new Set(input.tags ?? [])].filter((t) => allowed.has(t));
  const comment = input.comment?.trim() || null;
  if (
    comment &&
    assessMessage(comment, { jobCodeContext: false }).signals.includes('phone_number')
  ) {
    throw new ValidationError('Please do not put phone numbers in reviews', { field: 'comment' });
  }
  const verifiedVisit =
    !!input.location &&
    distanceMeters(input.location, place) <= PLACE_POLICY.verifiedVisitRadiusMeters;
  const existing = await ctx.repos.places.findReview(placeId, actor.userId, input.perspective);
  const review = await ctx.repos.places.upsertReview(
    {
      id: existing?.id ?? newId(),
      placeId,
      userId: actor.userId,
      perspective: input.perspective,
      stars: input.stars,
      tags,
      comment,
      // Once verified, editing later from home keeps the badge.
      verifiedVisit: verifiedVisit || !!existing?.verifiedVisit,
    },
    now,
  );
  return { id: review.id, verifiedVisit: review.verifiedVisit, stars: review.stars };
}

export async function hidePlace(ctx: AppContext, staff: StaffActor, id: string, reason: string) {
  requirePermission(staff, 'users.moderate');
  const place = await ctx.repos.places.findById(id);
  if (!place) throw new NotFoundError('Place', id);
  const updated = await ctx.repos.places.setStatus(id, 'hidden', staff.staffId, ctx.clock.now());
  await staffAudit(ctx, staff.staffId, 'place.hide', 'place', id, { reason, name: place.name });
  return { id: updated.id, status: updated.status };
}
