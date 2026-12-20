import type { Actor, AppContext } from '../../../application/context.js';
import { DAY_MS } from '../../../shared/domain/clock.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/domain/errors.js';
import { newId } from '../../../shared/security/crypto.js';
import type { StaffActor } from '../../staff/application/ports.js';
import { requirePermission, staffAudit } from '../../staff/application/staff-auth.js';
import type { Ticket, TicketChannel, TicketKind, TicketStatus } from './ports.js';

/**
 * Response targets. The DPDP Rules 2025 allow up to 90 days for grievances; we commit to 30,
 * and to 24 hours for anything about safety.
 */
export const RESPONSE_TARGET: Record<TicketKind, number> = {
  safety: 1 * DAY_MS,
  help: 3 * DAY_MS,
  grievance: 30 * DAY_MS,
  data_access: 30 * DAY_MS,
  data_correction: 30 * DAY_MS,
  data_erasure: 30 * DAY_MS,
  consent_withdrawal: 7 * DAY_MS,
};

export const MAX_OPEN_TICKETS_PER_USER = 5;

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newTicketReference(random: () => number = Math.random): string {
  let ref = 'KR-';
  for (let i = 0; i < 6; i++) ref += REF_ALPHABET[Math.floor(random() * REF_ALPHABET.length)];
  return ref;
}

const presentForUser = (t: Ticket) => ({
  id: t.id,
  reference: t.reference,
  kind: t.kind,
  subject: t.subject,
  status: t.status,
  dueAt: t.dueAt,
  createdAt: t.createdAt,
  resolvedAt: t.resolvedAt,
});

export async function openTicket(
  ctx: AppContext,
  actor: Actor,
  input: { kind: TicketKind; subject: string; body: string },
) {
  if ((await ctx.repos.tickets.countOpenForUser(actor.userId)) >= MAX_OPEN_TICKETS_PER_USER) {
    throw new BusinessRuleError(
      'too_many_open_tickets',
      'You already have 5 open requests. We will reply to those first.',
    );
  }
  const now = ctx.clock.now();
  const ticket = await ctx.uow.run(async (repos) => {
    const created = await repos.tickets.create({
      id: newId(),
      reference: newTicketReference(),
      userId: actor.userId,
      channel: 'app',
      kind: input.kind,
      subject: input.subject.trim(),
      contact: null,
      dueAt: new Date(now.getTime() + RESPONSE_TARGET[input.kind]),
      createdAt: now,
    });
    await repos.tickets.addMessage({
      id: newId(),
      ticketId: created.id,
      userId: actor.userId,
      staffId: null,
      body: input.body.trim(),
      internal: false,
      createdAt: now,
    });
    return created;
  });
  return presentForUser(ticket);
}

export async function listMyTickets(ctx: AppContext, actor: Actor) {
  return (await ctx.repos.tickets.listForUser(actor.userId, 50)).map(presentForUser);
}

async function myTicket(ctx: AppContext, actor: Actor, ticketId: string) {
  const ticket = await ctx.repos.tickets.findById(ticketId);
  if (!ticket || ticket.userId !== actor.userId) throw new NotFoundError('Request', ticketId);
  return ticket;
}

export async function getMyTicket(ctx: AppContext, actor: Actor, ticketId: string) {
  const ticket = await myTicket(ctx, actor, ticketId);
  const messages = await ctx.repos.tickets.messages(ticketId, false);
  return {
    ...presentForUser(ticket),
    messages: messages.map((m) => ({
      id: m.id,
      fromKredit: m.staffId !== null,
      body: m.body,
      createdAt: m.createdAt,
    })),
  };
}

export async function replyToMyTicket(
  ctx: AppContext,
  actor: Actor,
  ticketId: string,
  body: string,
) {
  const ticket = await myTicket(ctx, actor, ticketId);
  if (ticket.status === 'resolved') {
    throw new BusinessRuleError('ticket_resolved', 'This request is closed. Open a new one.');
  }
  const now = ctx.clock.now();
  await ctx.repos.tickets.addMessage({
    id: newId(),
    ticketId,
    userId: actor.userId,
    staffId: null,
    body: body.trim(),
    internal: false,
    createdAt: now,
  });
  if (ticket.status === 'waiting_on_user')
    await ctx.repos.tickets.update(ticketId, { status: 'open' }, now);
  return getMyTicket(ctx, actor, ticketId);
}

// ---- Admin portal ----

export async function listTickets(
  ctx: AppContext,
  staff: StaffActor,
  filter: { status?: TicketStatus; kind?: TicketKind; limit: number },
) {
  requirePermission(staff, 'tickets.read');
  return ctx.repos.tickets.list({ ...filter, limit: Math.min(filter.limit, 200) });
}

export async function getTicket(ctx: AppContext, staff: StaffActor, ticketId: string) {
  requirePermission(staff, 'tickets.read');
  const ticket = await ctx.repos.tickets.findById(ticketId);
  if (!ticket) throw new NotFoundError('Ticket', ticketId);
  return { ...ticket, messages: await ctx.repos.tickets.messages(ticketId, true) };
}

/** Logs a request that came by WhatsApp, email or phone so it gets the same deadline and trail. */
export async function logTicket(
  ctx: AppContext,
  staff: StaffActor,
  input: {
    channel: Exclude<TicketChannel, 'app'>;
    kind: TicketKind;
    subject: string;
    body: string;
    contact?: string;
    userId?: string;
  },
) {
  requirePermission(staff, 'tickets.reply');
  if (input.userId && !(await ctx.repos.users.findById(input.userId))) {
    throw new NotFoundError('User', input.userId);
  }
  const now = ctx.clock.now();
  const ticket = await ctx.uow.run(async (repos) => {
    const created = await repos.tickets.create({
      id: newId(),
      reference: newTicketReference(),
      userId: input.userId ?? null,
      channel: input.channel,
      kind: input.kind,
      subject: input.subject.trim(),
      contact: input.contact?.trim() || null,
      dueAt: new Date(now.getTime() + RESPONSE_TARGET[input.kind]),
      createdAt: now,
    });
    await repos.tickets.addMessage({
      id: newId(),
      ticketId: created.id,
      userId: null,
      staffId: staff.staffId,
      body: input.body.trim(),
      internal: true,
      createdAt: now,
    });
    return created;
  });
  await staffAudit(ctx, staff.staffId, 'ticket.log', 'ticket', ticket.id, {
    channel: input.channel,
    kind: input.kind,
  });
  return ticket;
}

export async function replyToTicket(
  ctx: AppContext,
  staff: StaffActor,
  ticketId: string,
  input: { body: string; internal: boolean; status?: TicketStatus },
) {
  requirePermission(staff, 'tickets.reply');
  if (input.status === 'resolved') requirePermission(staff, 'tickets.resolve');
  const ticket = await ctx.repos.tickets.findById(ticketId);
  if (!ticket) throw new NotFoundError('Ticket', ticketId);
  const now = ctx.clock.now();
  await ctx.repos.tickets.addMessage({
    id: newId(),
    ticketId,
    userId: null,
    staffId: staff.staffId,
    body: input.body.trim(),
    internal: input.internal,
    createdAt: now,
  });
  const status = input.status ?? (input.internal ? ticket.status : 'waiting_on_user');
  await ctx.repos.tickets.update(
    ticketId,
    {
      status,
      assignedTo: ticket.assignedTo ?? staff.staffId,
      resolvedAt: status === 'resolved' ? now : null,
    },
    now,
  );
  if (!input.internal && ticket.userId) {
    await ctx.notifier.notify(ticket.userId, {
      title: `KREDIT replied (${ticket.reference})`,
      body: input.body.trim().slice(0, 140),
      data: { type: 'support_reply', ticketId },
    });
  }
  if (status === 'resolved') {
    await staffAudit(ctx, staff.staffId, 'ticket.resolve', 'ticket', ticketId, {
      kind: ticket.kind,
    });
  }
  return getTicket(ctx, staff, ticketId);
}
