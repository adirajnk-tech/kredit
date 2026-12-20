import type { Actor, AppContext } from '../../../application/context.js';
import { MINUTE_MS } from '../../../shared/domain/clock.js';
import { NotFoundError } from '../../../shared/domain/errors.js';
import { newId } from '../../../shared/security/crypto.js';
import { partyOf } from '../../jobs/domain/task.js';
import { newTicketReference } from '../../support/application/support.js';
import { getEmergencyContact } from '../../users/application/privacy.js';

/** Numbers that work everywhere in Goa. 112 reaches police, fire and ambulance. */
export const EMERGENCY_NUMBERS = [
  { label: 'Police, fire, ambulance', number: '112' },
  { label: 'Ambulance', number: '108' },
  { label: 'Women helpline', number: '1091' },
] as const;

/** Repeated presses within this window add to the same alert instead of opening new ones. */
const SOS_MERGE_WINDOW_MS = 30 * MINUTE_MS;
const SOS_SUBJECT = 'SOS alert';

export interface SosInput {
  lat: number;
  lng: number;
  accuracyM?: number | null;
  taskId?: string | null;
}

/**
 * The SOS button. It never blocks on our team: the app gets emergency numbers and a ready
 * message for the person's emergency contact straight away, and our safety team gets an
 * urgent request with the location and the job.
 */
export async function triggerSos(ctx: AppContext, actor: Actor, input: SosInput) {
  const now = ctx.clock.now();
  let taskLine = '';
  if (input.taskId) {
    const task = await ctx.repos.tasks.findById(input.taskId);
    if (!task || partyOf(task, actor.userId) === 'none')
      throw new NotFoundError('Task', input.taskId);
    const other = actor.userId === task.customerId ? task.assignedWorkerId : task.customerId;
    taskLine = `\nJob: ${task.id} (${task.status}). Other person: ${other ?? 'none yet'}.`;
  }
  const mapUrl = `https://maps.google.com/?q=${input.lat.toFixed(5)},${input.lng.toFixed(5)}`;
  const body = `SOS pressed at ${now.toISOString()}.\nLocation: ${mapUrl} (about ${Math.round(input.accuracyM ?? 0)} m).${taskLine}`;

  const reference = await ctx.uow.run(async (repos) => {
    await repos.locations.record({
      id: newId(),
      userId: actor.userId,
      lat: input.lat,
      lng: input.lng,
      accuracyM: input.accuracyM ?? null,
      mocked: false,
      source: 'sos',
      recordedAt: now,
    });
    const recent = (await repos.tickets.listForUser(actor.userId, 10)).find(
      (t) =>
        t.subject === SOS_SUBJECT &&
        t.status !== 'resolved' &&
        now.getTime() - t.createdAt.getTime() < SOS_MERGE_WINDOW_MS,
    );
    const ticket =
      recent ??
      (await repos.tickets.create({
        id: newId(),
        reference: newTicketReference(),
        userId: actor.userId,
        channel: 'app',
        kind: 'safety',
        subject: SOS_SUBJECT,
        contact: null,
        dueAt: new Date(now.getTime() + 15 * MINUTE_MS),
        createdAt: now,
      }));
    await repos.tickets.addMessage({
      id: newId(),
      ticketId: ticket.id,
      userId: actor.userId,
      staffId: null,
      body,
      internal: false,
      createdAt: now,
    });
    return ticket.reference;
  });

  const contact = await getEmergencyContact(ctx, actor.userId);
  return {
    reference,
    emergencyNumbers: EMERGENCY_NUMBERS,
    emergencyContact: contact,
    shareMessage: `I need help. This is my location: ${mapUrl} (sent from KREDIT SOS)`,
  };
}
