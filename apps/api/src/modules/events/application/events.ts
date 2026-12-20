import type { Actor, AppContext } from '../../../application/context.js';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../../../shared/domain/clock.js';
import {
  BusinessRuleError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import { distanceMeters, type GeoPoint } from '../../../shared/domain/geo.js';
import { newId } from '../../../shared/security/crypto.js';
import { recordLocation } from '../../trust-safety/application/risk.js';
import { checkInCode, EVENT_POLICY, eventKarmaFor, verifyCheckInCode } from '../domain/event.js';

const canLead = (actor: Actor) => actor.roles.includes('leader');

export interface CreateEventInput {
  title: string;
  description?: string | null;
  location: GeoPoint;
  addressText?: string | null;
  startsAt: Date;
  endsAt: Date;
  capacity: number;
  karmaPerPerson: number;
}

export async function createEvent(ctx: AppContext, actor: Actor, input: CreateEventInput) {
  if (!canLead(actor)) throw new ForbiddenError('Only community leaders can create events');
  const now = ctx.clock.now();
  if (input.startsAt <= now)
    throw new ValidationError('The event must start in the future', { field: 'startsAt' });
  if (input.startsAt.getTime() > now.getTime() + 60 * DAY_MS) {
    throw new ValidationError('Events can be scheduled up to 60 days ahead', { field: 'startsAt' });
  }
  const duration = input.endsAt.getTime() - input.startsAt.getTime();
  if (duration <= 0 || duration > EVENT_POLICY.maxDurationHours * HOUR_MS) {
    throw new ValidationError('An event lasts between a few minutes and 12 hours', {
      field: 'endsAt',
    });
  }
  return ctx.repos.events.create({
    id: newId(),
    leaderId: actor.userId,
    title: input.title.trim(),
    description: input.description?.trim() || null,
    lat: input.location.lat,
    lng: input.location.lng,
    addressText: input.addressText?.trim() || null,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    capacity: input.capacity,
    karmaPerPerson: input.karmaPerPerson,
    createdAt: now,
  });
}

async function loadEvent(ctx: AppContext, id: string) {
  const event = await ctx.repos.events.findById(id);
  if (!event) throw new NotFoundError('Event', id);
  return event;
}

export async function getEvent(ctx: AppContext, actor: Actor, id: string) {
  const event = await loadEvent(ctx, id);
  const [attendees, mine] = await Promise.all([
    ctx.repos.events.countAttendees(id),
    ctx.repos.events.findAttendance(id, actor.userId),
  ]);
  const isLeader = event.leaderId === actor.userId;
  return {
    event,
    attendees,
    spotsLeft: Math.max(0, event.capacity - attendees),
    isLeader,
    myAttendance: mine,
    attendance: isLeader ? await ctx.repos.events.listAttendance(id) : undefined,
  };
}

export function listNearbyEvents(ctx: AppContext, input: { location: GeoPoint; radiusKm: number }) {
  return ctx.repos.events.listUpcomingNear({
    lat: input.location.lat,
    lng: input.location.lng,
    radiusMeters: input.radiusKm * 1000,
    from: ctx.clock.now(),
    limit: 50,
  });
}

export async function listMyEvents(ctx: AppContext, actor: Actor) {
  const [leading, joined] = await Promise.all([
    ctx.repos.events.listByLeader(actor.userId, 50),
    ctx.repos.events.listJoinedBy(actor.userId, 50),
  ]);
  return { leading, joined };
}

export async function joinEvent(ctx: AppContext, actor: Actor, eventId: string) {
  const now = ctx.clock.now();
  return ctx.uow.run(async (repos) => {
    const event = await repos.events.findByIdForUpdate(eventId);
    if (!event) throw new NotFoundError('Event', eventId);
    if (event.status !== 'scheduled' || event.endsAt <= now) {
      throw new BusinessRuleError('event_closed', 'This event is not open for joining');
    }
    if (event.leaderId === actor.userId)
      throw new BusinessRuleError('leader_cannot_join', 'You are leading this event');
    if (await repos.events.findAttendance(eventId, actor.userId))
      throw new ConflictError('You already joined this event');
    if ((await repos.events.countAttendees(eventId)) >= event.capacity) {
      throw new BusinessRuleError('event_full', 'This event is full');
    }
    await repos.events.join({ eventId, userId: actor.userId, joinedAt: now });
    return repos.events.findAttendance(eventId, actor.userId);
  });
}

export async function leaveEvent(ctx: AppContext, actor: Actor, eventId: string) {
  const attendance = await ctx.repos.events.findAttendance(eventId, actor.userId);
  if (!attendance) throw new NotFoundError('Attendance');
  if (attendance.checkedInAt)
    throw new BusinessRuleError('already_checked_in', 'You already checked in');
  await ctx.repos.events.leave(eventId, actor.userId);
}

/** The leader's rotating QR payloads for check-in and check-out. */
export async function getCheckInCodes(ctx: AppContext, actor: Actor, eventId: string) {
  const event = await loadEvent(ctx, eventId);
  if (event.leaderId !== actor.userId)
    throw new ForbiddenError('Only the leader can show the check-in code');
  const now = ctx.clock.now();
  return {
    checkIn: checkInCode(ctx.settings.hashPepper, eventId, now, 'in'),
    checkOut: checkInCode(ctx.settings.hashPepper, eventId, now, 'out'),
    rotatesEverySeconds: EVENT_POLICY.codeWindowSeconds,
  };
}

export async function checkIn(
  ctx: AppContext,
  actor: Actor,
  eventId: string,
  input: {
    code: string;
    location: GeoPoint & { accuracyM?: number | null; mocked?: boolean };
    direction: 'in' | 'out';
  },
) {
  const now = ctx.clock.now();
  const event = await loadEvent(ctx, eventId);
  const attendance = await ctx.repos.events.findAttendance(eventId, actor.userId);
  if (!attendance) throw new BusinessRuleError('not_joined', 'Join the event first');
  if (event.status !== 'scheduled')
    throw new BusinessRuleError('event_closed', 'This event is closed');
  const opens = event.startsAt.getTime() - EVENT_POLICY.checkInOpensMinutes * MINUTE_MS;
  if (now.getTime() < opens || now > new Date(event.endsAt.getTime() + HOUR_MS)) {
    throw new BusinessRuleError(
      'outside_event_time',
      'Check-in is only open around the event time',
    );
  }
  if (!verifyCheckInCode(ctx.settings.hashPepper, eventId, now, input.code, input.direction)) {
    throw new BusinessRuleError(
      'wrong_code',
      'That code has expired or is wrong. Scan the QR again.',
    );
  }
  const distance = distanceMeters(input.location, event);
  if (distance > EVENT_POLICY.checkInRadiusMeters) {
    throw new BusinessRuleError('too_far', 'You need to be at the event to check in', {
      meters: Math.round(distance),
    });
  }
  if (input.direction === 'out' && !attendance.checkedInAt) {
    throw new BusinessRuleError('not_checked_in', 'Check in first');
  }
  await ctx.uow.run(async (repos) => {
    await recordLocation(repos, now, {
      userId: actor.userId,
      lat: input.location.lat,
      lng: input.location.lng,
      accuracyM: input.location.accuracyM ?? null,
      mocked: input.location.mocked ?? false,
      source: 'event_check_in',
      sourceId: `event:${eventId}:${input.direction}`,
    });
    await repos.events.updateAttendance(
      eventId,
      actor.userId,
      input.direction === 'in'
        ? { checkedInAt: now, checkInDistanceM: distance }
        : { checkedOutAt: now },
    );
  });
  return ctx.repos.events.findAttendance(eventId, actor.userId);
}

/**
 * The leader closes the event. Attendees who checked in and out (and are not marked absent)
 * earn event Karma, capped at 50 per person per 30 days.
 */
export async function completeEvent(
  ctx: AppContext,
  actor: Actor,
  eventId: string,
  input: { absentUserIds: string[] },
) {
  const now = ctx.clock.now();
  return ctx.uow.run(async (repos) => {
    const event = await repos.events.findByIdForUpdate(eventId);
    if (!event) throw new NotFoundError('Event', eventId);
    if (event.leaderId !== actor.userId)
      throw new ForbiddenError('Only the leader can complete the event');
    if (event.status !== 'scheduled')
      throw new BusinessRuleError('event_closed', 'This event is already closed');
    if (now < event.startsAt)
      throw new BusinessRuleError('too_early', 'The event has not started yet');

    const absent = new Set(input.absentUserIds);
    const attendance = await repos.events.listAttendance(eventId);
    let awarded = 0;
    for (const a of attendance) {
      const attended = !!a.checkedInAt && !!a.checkedOutAt && !absent.has(a.userId);
      await repos.events.updateAttendance(eventId, a.userId, { confirmed: attended });
      if (!attended) continue;
      const recent = await repos.karma.listSince(a.userId, new Date(now.getTime() - 30 * DAY_MS));
      const eventKarma = recent
        .filter((e) => e.source === 'event')
        .reduce((sum, e) => sum + e.points, 0);
      const points = eventKarmaFor(event.karmaPerPerson, eventKarma);
      if (points <= 0) continue;
      await repos.karma.append({
        id: newId(),
        userId: a.userId,
        source: 'event',
        sourceId: eventId,
        points,
        weights: { karmaPerPerson: event.karmaPerPerson, capRemaining: points },
        reason: `Community event: ${event.title}`,
        createdAt: now,
      });
      awarded++;
    }
    const completed = await repos.events.setStatus(eventId, 'completed', now);
    return { event: completed, attendees: attendance.length, awarded };
  });
}

/** The leader cancels, or staff cancel from the admin portal (pass `null` as the actor). */
export async function cancelEvent(ctx: AppContext, actor: Actor | null, eventId: string) {
  const event = await loadEvent(ctx, eventId);
  if (actor && event.leaderId !== actor.userId) {
    throw new ForbiddenError('Only the leader can cancel the event');
  }
  if (event.status !== 'scheduled')
    throw new BusinessRuleError('event_closed', 'This event is already closed');
  return ctx.repos.events.setStatus(eventId, 'cancelled', ctx.clock.now());
}
