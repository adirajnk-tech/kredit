import { and, asc, count, desc, eq, gt, inArray, lt, lte, ne } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import { taskMessages, taskOffers, tasks } from '../../../infrastructure/database/schema/index.js';
import type {
  MessageRepository,
  NewTask,
  OfferRepository,
  OfferStatus,
  TaskListQuery,
  TaskMessage,
  TaskOffer,
  TaskPatch,
  TaskRepository,
} from '../application/ports.js';
import type { Task } from '../domain/task.js';

const toTask = (row: typeof tasks.$inferSelect): Task => ({
  ...row,
  status: row.status as Task['status'],
});

export class DrizzleTaskRepository implements TaskRepository {
  constructor(private readonly db: Db) {}

  async create(task: NewTask, now: Date) {
    const [row] = await this.db
      .insert(tasks)
      .values({ ...task, createdAt: now, updatedAt: now })
      .returning();
    return toTask(row!);
  }

  async findById(id: string) {
    const [row] = await this.db.select().from(tasks).where(eq(tasks.id, id)).limit(1);
    return row ? toTask(row) : null;
  }

  async findByIdForUpdate(id: string) {
    const [row] = await this.db.select().from(tasks).where(eq(tasks.id, id)).limit(1).for('update');
    return row ? toTask(row) : null;
  }

  async update(id: string, patch: TaskPatch, now: Date) {
    const [row] = await this.db
      .update(tasks)
      .set({ ...patch, updatedAt: now })
      .where(eq(tasks.id, id))
      .returning();
    return toTask(row!);
  }

  async countAssignedTo(workerId: string) {
    const [row] = await this.db
      .select({ n: count() })
      .from(tasks)
      .where(eq(tasks.assignedWorkerId, workerId));
    return Number(row?.n ?? 0);
  }

  async list(query: TaskListQuery) {
    const owner =
      query.as === 'customer'
        ? eq(tasks.customerId, query.userId)
        : eq(tasks.assignedWorkerId, query.userId);
    const rows = await this.db
      .select()
      .from(tasks)
      .where(
        and(
          owner,
          query.statuses?.length ? inArray(tasks.status, query.statuses) : undefined,
          query.before ? lt(tasks.createdAt, query.before) : undefined,
        ),
      )
      .orderBy(desc(tasks.createdAt))
      .limit(query.limit);
    return rows.map(toTask);
  }
}

const toOffer = (row: typeof taskOffers.$inferSelect): TaskOffer => ({
  ...row,
  status: row.status as OfferStatus,
});

export class DrizzleOfferRepository implements OfferRepository {
  constructor(private readonly db: Db) {}

  async createMany(offers: Omit<TaskOffer, 'respondedAt' | 'status'>[]) {
    if (offers.length === 0) return;
    await this.db.insert(taskOffers).values(offers.map((o) => ({ ...o, status: 'pending' })));
  }

  async findById(id: string) {
    const [row] = await this.db.select().from(taskOffers).where(eq(taskOffers.id, id)).limit(1);
    return row ? toOffer(row) : null;
  }

  async listForTask(taskId: string) {
    const rows = await this.db
      .select()
      .from(taskOffers)
      .where(eq(taskOffers.taskId, taskId))
      .orderBy(asc(taskOffers.sentAt));
    return rows.map(toOffer);
  }

  async listPendingForWorker(workerId: string, now: Date) {
    const rows = await this.db
      .select()
      .from(taskOffers)
      .where(
        and(
          eq(taskOffers.workerId, workerId),
          eq(taskOffers.status, 'pending'),
          gt(taskOffers.expiresAt, now),
        ),
      )
      .orderBy(desc(taskOffers.sentAt));
    return rows.map(toOffer);
  }

  async setStatus(id: string, status: OfferStatus, now: Date) {
    await this.db.update(taskOffers).set({ status, respondedAt: now }).where(eq(taskOffers.id, id));
  }

  async closeOthers(taskId: string, keepOfferId: string | null, status: OfferStatus, now: Date) {
    await this.db
      .update(taskOffers)
      .set({ status, respondedAt: now })
      .where(
        and(
          eq(taskOffers.taskId, taskId),
          eq(taskOffers.status, 'pending'),
          keepOfferId ? ne(taskOffers.id, keepOfferId) : undefined,
        ),
      );
  }

  async countPending(taskId: string, now: Date) {
    const [row] = await this.db
      .select({ n: count() })
      .from(taskOffers)
      .where(
        and(
          eq(taskOffers.taskId, taskId),
          eq(taskOffers.status, 'pending'),
          gt(taskOffers.expiresAt, now),
        ),
      );
    return row?.n ?? 0;
  }

  async expireDue(now: Date) {
    const rows = await this.db
      .update(taskOffers)
      .set({ status: 'expired', respondedAt: now })
      .where(and(eq(taskOffers.status, 'pending'), lte(taskOffers.expiresAt, now)))
      .returning({ taskId: taskOffers.taskId });
    return [...new Set(rows.map((r) => r.taskId))];
  }
}

export class DrizzleMessageRepository implements MessageRepository {
  constructor(private readonly db: Db) {}

  async create(message: TaskMessage) {
    const [row] = await this.db.insert(taskMessages).values(message).returning();
    return row!;
  }

  list(taskId: string, after: Date | null, limit: number) {
    return this.db
      .select()
      .from(taskMessages)
      .where(
        and(eq(taskMessages.taskId, taskId), after ? gt(taskMessages.createdAt, after) : undefined),
      )
      .orderBy(asc(taskMessages.createdAt))
      .limit(limit);
  }
}
