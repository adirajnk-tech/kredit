import { and, desc, eq, gte, isNull, sql } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import {
  auditLog,
  disputes,
  flags,
  locationPings,
  payments,
} from '../../../infrastructure/database/schema/index.js';
import type {
  AuditRepository,
  Dispute,
  DisputeRepository,
  Flag,
  FlagRepository,
  FlagStatus,
  LocationPing,
  LocationRepository,
  RiskQueries,
} from '../application/ports.js';
import type { Severity } from '../domain/risk-rules.js';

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
  severity: row.severity as Severity,
});

export class DrizzleFlagRepository implements FlagRepository {
  constructor(private readonly db: Db) {}

  async raise(flag: Parameters<FlagRepository['raise']>[0]) {
    await this.db.insert(flags).values(flag);
  }

  async exists(userId: string, rule: string, sourceId: string | null) {
    const [row] = await this.db
      .select({ id: flags.id })
      .from(flags)
      .where(
        and(
          eq(flags.userId, userId),
          eq(flags.rule, rule),
          sourceId === null ? isNull(flags.sourceId) : eq(flags.sourceId, sourceId),
        ),
      )
      .limit(1);
    return !!row;
  }

  async openSeverities(userId: string) {
    const rows = await this.db
      .select({ severity: flags.severity })
      .from(flags)
      .where(and(eq(flags.userId, userId), eq(flags.status, 'open')));
    return rows.map((r) => r.severity as Severity);
  }

  async listForUser(userId: string, limit: number) {
    const rows = await this.db
      .select()
      .from(flags)
      .where(eq(flags.userId, userId))
      .orderBy(desc(flags.createdAt))
      .limit(limit);
    return rows.map(toFlag);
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

export class DrizzleLocationRepository implements LocationRepository {
  constructor(private readonly db: Db) {}

  async record(ping: LocationPing) {
    await this.db.insert(locationPings).values(ping);
  }

  async latest(userId: string) {
    const [row] = await this.db
      .select()
      .from(locationPings)
      .where(eq(locationPings.userId, userId))
      .orderBy(desc(locationPings.recordedAt))
      .limit(1);
    return row ? { ...row, source: row.source as LocationPing['source'] } : null;
  }
}

export class DrizzleRiskQueries implements RiskQueries {
  constructor(private readonly db: Db) {}

  paidEdgesSince(since: Date) {
    return this.db
      .select({ customerId: payments.payerId, workerId: payments.payeeId })
      .from(payments)
      .where(and(eq(payments.status, 'confirmed'), gte(payments.confirmedAt, since)));
  }

  async dailyPaidCounts(since: Date, days: number) {
    const rows = await this.db
      .select({
        workerId: payments.payeeId,
        day: sql<number>`floor(extract(epoch from (${payments.confirmedAt} - ${since.toISOString()}::timestamptz)) / 86400)::int`,
        n: sql<number>`count(*)::int`,
      })
      .from(payments)
      .where(and(eq(payments.status, 'confirmed'), gte(payments.confirmedAt, since)))
      .groupBy(sql`1, 2`);
    const result = new Map<string, number[]>();
    for (const r of rows) {
      const series = result.get(r.workerId) ?? Array.from({ length: days }, () => 0);
      const index = Math.min(days - 1, Math.max(0, Number(r.day)));
      series[index] = (series[index] ?? 0) + Number(r.n);
      result.set(r.workerId, series);
    }
    return result;
  }
}
