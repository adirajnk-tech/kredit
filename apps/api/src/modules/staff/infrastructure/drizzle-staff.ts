import { and, count, desc, eq, gt, ilike, isNull, lt, or, sql } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import {
  auditLog,
  disputes,
  flags,
  payments,
  staffAccounts,
  staffInvites,
  staffSessions,
  supportTickets,
  tasks,
  users,
} from '../../../infrastructure/database/schema/index.js';
import { DAY_MS } from '../../../shared/domain/clock.js';
import { normalizeIndianMobile } from '../../../shared/domain/phone.js';
import type {
  DashboardStats,
  OpsQueries,
  StaffAccount,
  StaffInvite,
  StaffInviteRepository,
  StaffRepository,
  StaffSessionRepository,
  UserSearchRow,
} from '../application/ports.js';
import type { StaffRole } from '../domain/permissions.js';

const toAccount = (row: typeof staffAccounts.$inferSelect): StaffAccount => ({
  ...row,
  role: row.role as StaffRole,
  status: row.status as StaffAccount['status'],
});

export class DrizzleStaffRepository implements StaffRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string) {
    const [row] = await this.db
      .select()
      .from(staffAccounts)
      .where(eq(staffAccounts.id, id))
      .limit(1);
    return row ? toAccount(row) : null;
  }

  async findByEmail(email: string) {
    const [row] = await this.db
      .select()
      .from(staffAccounts)
      .where(eq(staffAccounts.email, email))
      .limit(1);
    return row ? toAccount(row) : null;
  }

  async create(account: Parameters<StaffRepository['create']>[0]) {
    const [row] = await this.db
      .insert(staffAccounts)
      .values({ ...account, updatedAt: account.createdAt })
      .returning();
    return toAccount(row!);
  }

  async update(id: string, patch: Parameters<StaffRepository['update']>[1], now: Date) {
    const [row] = await this.db
      .update(staffAccounts)
      .set({ ...patch, updatedAt: now })
      .where(eq(staffAccounts.id, id))
      .returning();
    return toAccount(row!);
  }

  async list() {
    const rows = await this.db.select().from(staffAccounts).orderBy(staffAccounts.createdAt);
    return rows.map(toAccount);
  }

  async countActiveOwners() {
    const [row] = await this.db
      .select({ n: count() })
      .from(staffAccounts)
      .where(and(eq(staffAccounts.role, 'owner'), eq(staffAccounts.status, 'active')));
    return Number(row?.n ?? 0);
  }
}

const toInvite = (row: typeof staffInvites.$inferSelect): StaffInvite => ({
  ...row,
  role: row.role as StaffRole,
});

export class DrizzleStaffInviteRepository implements StaffInviteRepository {
  constructor(private readonly db: Db) {}

  async create(invite: Parameters<StaffInviteRepository['create']>[0]) {
    const [row] = await this.db.insert(staffInvites).values(invite).returning();
    return toInvite(row!);
  }

  async findByTokenHash(tokenHash: string) {
    const [row] = await this.db
      .select()
      .from(staffInvites)
      .where(eq(staffInvites.tokenHash, tokenHash))
      .limit(1);
    return row ? toInvite(row) : null;
  }

  async findById(id: string) {
    const [row] = await this.db.select().from(staffInvites).where(eq(staffInvites.id, id)).limit(1);
    return row ? toInvite(row) : null;
  }

  async markUsed(id: string, now: Date) {
    const rows = await this.db
      .update(staffInvites)
      .set({ usedAt: now })
      .where(
        and(eq(staffInvites.id, id), isNull(staffInvites.usedAt), isNull(staffInvites.revokedAt)),
      )
      .returning({ id: staffInvites.id });
    return rows.length === 1;
  }

  async revoke(id: string, now: Date) {
    await this.db
      .update(staffInvites)
      .set({ revokedAt: now })
      .where(and(eq(staffInvites.id, id), isNull(staffInvites.usedAt)));
  }

  async revokeOpenFor(email: string, now: Date) {
    await this.db
      .update(staffInvites)
      .set({ revokedAt: now })
      .where(
        and(
          eq(staffInvites.email, email),
          isNull(staffInvites.usedAt),
          isNull(staffInvites.revokedAt),
        ),
      );
  }

  async listOpen(now: Date) {
    const rows = await this.db
      .select()
      .from(staffInvites)
      .where(
        and(
          isNull(staffInvites.usedAt),
          isNull(staffInvites.revokedAt),
          gt(staffInvites.expiresAt, now),
        ),
      )
      .orderBy(desc(staffInvites.createdAt));
    return rows.map(toInvite);
  }
}

export class DrizzleStaffSessionRepository implements StaffSessionRepository {
  constructor(private readonly db: Db) {}

  async create(session: Parameters<StaffSessionRepository['create']>[0]) {
    const { now, ...rest } = session;
    await this.db.insert(staffSessions).values({ ...rest, createdAt: now });
  }

  async findById(id: string) {
    const [row] = await this.db
      .select({
        id: staffSessions.id,
        staffId: staffSessions.staffId,
        expiresAt: staffSessions.expiresAt,
        revokedAt: staffSessions.revokedAt,
      })
      .from(staffSessions)
      .where(eq(staffSessions.id, id))
      .limit(1);
    return row ?? null;
  }

  async revoke(id: string, now: Date) {
    await this.db
      .update(staffSessions)
      .set({ revokedAt: now })
      .where(and(eq(staffSessions.id, id), isNull(staffSessions.revokedAt)));
  }

  async revokeAllFor(staffId: string, now: Date) {
    await this.db
      .update(staffSessions)
      .set({ revokedAt: now })
      .where(and(eq(staffSessions.staffId, staffId), isNull(staffSessions.revokedAt)));
  }
}

const n = (value: unknown) => Number(value ?? 0);
const hasRole = (role: string) => sql`${role} = any(${users.roles})`;

const userColumns = {
  id: users.id,
  displayName: users.displayName,
  phoneE164: users.phoneE164,
  email: users.email,
  area: users.area,
  roles: users.roles,
  status: users.status,
  karmaFrozen: users.karmaFrozen,
  createdAt: users.createdAt,
};

export class DrizzleOpsQueries implements OpsQueries {
  constructor(private readonly db: Db) {}

  async dashboard(now: Date): Promise<DashboardStats> {
    const d30 = new Date(now.getTime() - 30 * DAY_MS);
    const d7 = new Date(now.getTime() - 7 * DAY_MS);
    const live = sql`${users.status} <> 'deleted'`;

    const [userRow] = await this.db
      .select({
        total: count(),
        workers: sql<number>`count(*) filter (where ${hasRole('worker')})`,
        customers: sql<number>`count(*) filter (where ${hasRole('customer')})`,
        leaders: sql<number>`count(*) filter (where ${hasRole('leader')})`,
        suspended: sql<number>`count(*) filter (where ${users.status} = 'suspended')`,
        frozen: sql<number>`count(*) filter (where ${users.karmaFrozen})`,
        newLast7Days: sql<number>`count(*) filter (where ${users.createdAt} >= ${d7.toISOString()}::timestamptz)`,
      })
      .from(users)
      .where(live);

    const [taskRow] = await this.db
      .select({
        open: sql<number>`count(*) filter (where ${tasks.status} in ('open','offered'))`,
        inProgress: sql<number>`count(*) filter (where ${tasks.status} in ('assigned','in_progress','completed','disputed'))`,
      })
      .from(tasks);

    const [payRow] = await this.db
      .select({
        paid: count(),
        paise: sql<number>`coalesce(sum(${payments.amountPaise}), 0)`,
        workers: sql<number>`count(distinct ${payments.payeeId})`,
        customers: sql<number>`count(distinct ${payments.payerId})`,
      })
      .from(payments)
      .where(and(eq(payments.status, 'confirmed'), gt(payments.confirmedAt, d30)));

    // Repeat hire rate: share of customer-worker pairs (30 days) that worked together more than once.
    const pairs = this.db
      .select({ c: payments.payerId, w: payments.payeeId, jobs: sql<number>`count(*)`.as('jobs') })
      .from(payments)
      .where(and(eq(payments.status, 'confirmed'), gt(payments.confirmedAt, d30)))
      .groupBy(payments.payerId, payments.payeeId)
      .as('pairs');
    const [repeatRow] = await this.db
      .select({
        pairs: count(),
        repeat: sql<number>`count(*) filter (where ${pairs.jobs} > 1)`,
      })
      .from(pairs);

    const [flagRow] = await this.db
      .select({
        open: count(),
        high: sql<number>`count(*) filter (where ${flags.severity} = 'high')`,
      })
      .from(flags)
      .where(eq(flags.status, 'open'));
    const [disputeRow] = await this.db
      .select({ open: count() })
      .from(disputes)
      .where(eq(disputes.status, 'open'));
    const [ticketRow] = await this.db
      .select({
        open: count(),
        overdue: sql<number>`count(*) filter (where ${supportTickets.dueAt} < ${now.toISOString()}::timestamptz)`,
      })
      .from(supportTickets)
      .where(sql`${supportTickets.status} <> 'resolved'`);

    const day = sql<string>`to_char(date_trunc('day', ${users.createdAt} at time zone 'Asia/Kolkata'), 'YYYY-MM-DD')`;
    const signups = await this.db
      .select({ day, count: count() })
      .from(users)
      .where(and(live, gt(users.createdAt, d30)))
      .groupBy(day)
      .orderBy(day);

    const byCategory = await this.db
      .select({ category: tasks.categorySlug, count: count() })
      .from(tasks)
      .where(gt(tasks.createdAt, d30))
      .groupBy(tasks.categorySlug)
      .orderBy(desc(count()))
      .limit(12);

    const area = sql<string>`coalesce(${users.area}, 'Not set')`;
    const byArea = await this.db
      .select({ area, count: count() })
      .from(tasks)
      .innerJoin(users, eq(users.id, tasks.customerId))
      .where(gt(tasks.createdAt, d30))
      .groupBy(area)
      .orderBy(desc(count()))
      .limit(12);

    const pairCount = n(repeatRow?.pairs);
    return {
      generatedAt: now,
      users: {
        total: n(userRow?.total),
        workers: n(userRow?.workers),
        customers: n(userRow?.customers),
        leaders: n(userRow?.leaders),
        suspended: n(userRow?.suspended),
        newLast7Days: n(userRow?.newLast7Days),
      },
      activity: {
        activeWorkers30d: n(payRow?.workers),
        activeCustomers30d: n(payRow?.customers),
        tasksOpen: n(taskRow?.open),
        tasksInProgress: n(taskRow?.inProgress),
        tasksPaid30d: n(payRow?.paid),
        paidPaise30d: n(payRow?.paise),
        repeatHireRate30d: pairCount
          ? Math.round((n(repeatRow?.repeat) / pairCount) * 1000) / 1000
          : null,
      },
      trust: {
        openFlags: n(flagRow?.open),
        highFlags: n(flagRow?.high),
        openDisputes: n(disputeRow?.open),
        frozenKarma: n(userRow?.frozen),
        openTickets: n(ticketRow?.open),
        overdueTickets: n(ticketRow?.overdue),
      },
      signupsByDay: signups.map((r) => ({ day: String(r.day), count: n(r.count) })),
      jobsByCategory: byCategory.map((r) => ({ category: r.category, count: n(r.count) })),
      jobsByArea: byArea.map((r) => ({ area: String(r.area), count: n(r.count) })),
    };
  }

  async searchUsers(query: string, limit: number): Promise<UserSearchRow[]> {
    const conditions = [ilike(users.displayName, `%${query.replace(/[%_\\]/g, '\\$&')}%`)];
    const phone = normalizeIndianMobile(query);
    if (phone) conditions.push(eq(users.phoneE164, phone));
    if (query.includes('@')) conditions.push(eq(users.email, query.toLowerCase()));
    if (/^[0-9a-f-]{36}$/i.test(query)) conditions.push(eq(users.id, query.toLowerCase()));
    const rows = await this.db
      .select(userColumns)
      .from(users)
      .where(or(...conditions))
      .orderBy(desc(users.createdAt))
      .limit(limit);
    return rows;
  }

  async recentUsers(limit: number) {
    return this.db.select(userColumns).from(users).orderBy(desc(users.createdAt)).limit(limit);
  }

  async tasksForUser(userId: string, limit: number) {
    const rows = await this.db
      .select({
        id: tasks.id,
        title: tasks.title,
        categorySlug: tasks.categorySlug,
        status: tasks.status,
        customerId: tasks.customerId,
        budgetPaise: tasks.budgetPaise,
        createdAt: tasks.createdAt,
      })
      .from(tasks)
      .where(or(eq(tasks.customerId, userId), eq(tasks.assignedWorkerId, userId)))
      .orderBy(desc(tasks.createdAt))
      .limit(limit);
    return rows.map(({ customerId, ...r }) => ({
      ...r,
      role: customerId === userId ? ('customer' as const) : ('worker' as const),
    }));
  }

  async auditLog(filter: { targetId?: string; limit: number; before?: Date }) {
    const conditions = [];
    if (filter.targetId) conditions.push(eq(auditLog.targetId, filter.targetId));
    if (filter.before) conditions.push(lt(auditLog.createdAt, filter.before));
    const rows = await this.db
      .select({
        id: auditLog.id,
        actorId: auditLog.actorId,
        staffId: auditLog.staffId,
        staffName: staffAccounts.name,
        action: auditLog.action,
        targetType: auditLog.targetType,
        targetId: auditLog.targetId,
        details: auditLog.details,
        createdAt: auditLog.createdAt,
      })
      .from(auditLog)
      .leftJoin(staffAccounts, eq(staffAccounts.id, auditLog.staffId))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(auditLog.createdAt))
      .limit(filter.limit);
    return rows;
  }
}
