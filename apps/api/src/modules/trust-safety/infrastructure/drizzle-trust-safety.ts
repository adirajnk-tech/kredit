import { and, desc, eq } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import { auditLog, disputes, flags } from '../../../infrastructure/database/schema/index.js';
import type {
  AuditRepository,
  Dispute,
  DisputeRepository,
  Flag,
  FlagRepository,
  FlagStatus,
} from '../application/ports.js';

const toDispute = (row: typeof disputes.$inferSelect): Dispute => ({
  ...row,
  kind: row.kind as Dispute['kind'],
  status: row.status as Dispute['status'],
  outcome: row.outcome as Dispute['outcome'],
});

export class DrizzleDisputeRepository implements DisputeRepository {
  constructor(private readonly db: Db) {}

  async create(dispute: Parameters<DisputeRepository['create']>[0]) {
    const [row] = await this.db.insert(disputes).values(dispute).returning();
    return toDispute(row!);
  }

  async findById(id: string) {
    const [row] = await this.db.select().from(disputes).where(eq(disputes.id, id)).limit(1);
    return row ? toDispute(row) : null;
  }

  async findOpenForTask(taskId: string) {
    const [row] = await this.db
      .select()
      .from(disputes)
      .where(and(eq(disputes.taskId, taskId), eq(disputes.status, 'open')))
      .limit(1);
    return row ? toDispute(row) : null;
  }

  async listByStatus(status: Dispute['status'], limit: number) {
    const rows = await this.db
      .select()
      .from(disputes)
      .where(eq(disputes.status, status))
      .orderBy(desc(disputes.createdAt))
      .limit(limit);
    return rows.map(toDispute);
  }

  async resolve(id: string, input: Parameters<DisputeRepository['resolve']>[1]) {
    const [row] = await this.db
      .update(disputes)
      .set({
        status: 'resolved',
        outcome: input.outcome,
        resolvedBy: input.resolvedBy,
        resolutionNote: input.note,
        resolvedAt: input.now,
      })
      .where(eq(disputes.id, id))
      .returning();
    return toDispute(row!);
  }
}

const toFlag = (row: typeof flags.$inferSelect): Flag => ({
  ...row,
  status: row.status as FlagStatus,
});

export class DrizzleFlagRepository implements FlagRepository {
  constructor(private readonly db: Db) {}

  async raise(flag: Parameters<FlagRepository['raise']>[0]) {
    await this.db.insert(flags).values(flag);
  }

  async findById(id: string) {
    const [row] = await this.db.select().from(flags).where(eq(flags.id, id)).limit(1);
    return row ? toFlag(row) : null;
  }

  async listByStatus(status: FlagStatus, limit: number) {
    const rows = await this.db
      .select()
      .from(flags)
      .where(eq(flags.status, status))
      .orderBy(desc(flags.createdAt))
      .limit(limit);
    return rows.map(toFlag);
  }

  async review(id: string, status: Exclude<FlagStatus, 'open'>, reviewerId: string, now: Date) {
    const [row] = await this.db
      .update(flags)
      .set({ status, reviewedBy: reviewerId, reviewedAt: now })
      .where(eq(flags.id, id))
      .returning();
    return toFlag(row!);
  }
}

export class DrizzleAuditRepository implements AuditRepository {
  constructor(private readonly db: Db) {}

  async record(entry: Parameters<AuditRepository['record']>[0]) {
    const { now, ...rest } = entry;
    await this.db.insert(auditLog).values({ ...rest, createdAt: now });
  }
}
