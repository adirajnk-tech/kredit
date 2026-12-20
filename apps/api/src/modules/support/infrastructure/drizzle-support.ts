import { and, asc, count, desc, eq, ne } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import { supportMessages, supportTickets } from '../../../infrastructure/database/schema/index.js';
import type { Ticket, TicketMessage, TicketRepository } from '../application/ports.js';

const toTicket = (row: typeof supportTickets.$inferSelect): Ticket => ({
  ...row,
  channel: row.channel as Ticket['channel'],
  kind: row.kind as Ticket['kind'],
  status: row.status as Ticket['status'],
});

export class DrizzleTicketRepository implements TicketRepository {
  constructor(private readonly db: Db) {}

  async create(ticket: Parameters<TicketRepository['create']>[0]) {
    const [row] = await this.db
      .insert(supportTickets)
      .values({ ...ticket, updatedAt: ticket.createdAt })
      .returning();
    return toTicket(row!);
  }

  async findById(id: string) {
    const [row] = await this.db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.id, id))
      .limit(1);
    return row ? toTicket(row) : null;
  }

  async listForUser(userId: string, limit: number) {
    const rows = await this.db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.userId, userId))
      .orderBy(desc(supportTickets.createdAt))
      .limit(limit);
    return rows.map(toTicket);
  }

  async list(filter: Parameters<TicketRepository['list']>[0]) {
    const conditions = [];
    if (filter.status) conditions.push(eq(supportTickets.status, filter.status));
    if (filter.kind) conditions.push(eq(supportTickets.kind, filter.kind));
    const rows = await this.db
      .select()
      .from(supportTickets)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(asc(supportTickets.dueAt))
      .limit(filter.limit);
    return rows.map(toTicket);
  }

  async update(id: string, patch: Parameters<TicketRepository['update']>[1], now: Date) {
    const [row] = await this.db
      .update(supportTickets)
      .set({ ...patch, updatedAt: now })
      .where(eq(supportTickets.id, id))
      .returning();
    return toTicket(row!);
  }

  async addMessage(message: TicketMessage) {
    await this.db.insert(supportMessages).values(message);
  }

  async messages(ticketId: string, includeInternal: boolean) {
    const rows = await this.db
      .select({
        id: supportMessages.id,
        ticketId: supportMessages.ticketId,
        userId: supportMessages.userId,
        staffId: supportMessages.staffId,
        body: supportMessages.body,
        internal: supportMessages.internal,
        createdAt: supportMessages.createdAt,
      })
      .from(supportMessages)
      .where(
        includeInternal
          ? eq(supportMessages.ticketId, ticketId)
          : and(eq(supportMessages.ticketId, ticketId), eq(supportMessages.internal, false)),
      )
      .orderBy(asc(supportMessages.createdAt));
    return rows;
  }

  async countOpenForUser(userId: string) {
    const [row] = await this.db
      .select({ n: count() })
      .from(supportTickets)
      .where(and(eq(supportTickets.userId, userId), ne(supportTickets.status, 'resolved')));
    return Number(row?.n ?? 0);
  }
}
