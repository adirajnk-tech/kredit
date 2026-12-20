import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import { verifications, vouches } from '../../../infrastructure/database/schema/index.js';
import type {
  Verification,
  VerificationRepository,
  VouchRepository,
} from '../application/ports.js';
import type { VerificationKind, VerificationStatus } from '../domain/verification.js';

const toVerification = (row: typeof verifications.$inferSelect): Verification => ({
  ...row,
  kind: row.kind as VerificationKind,
  status: row.status as VerificationStatus,
});

export class DrizzleVerificationRepository implements VerificationRepository {
  constructor(private readonly db: Db) {}

  async create(row: Parameters<VerificationRepository['create']>[0]) {
    const [created] = await this.db.insert(verifications).values(row).returning();
    return toVerification(created!);
  }

  async findById(id: string) {
    const [row] = await this.db
      .select()
      .from(verifications)
      .where(eq(verifications.id, id))
      .limit(1);
    return row ? toVerification(row) : null;
  }

  async listForUser(userId: string) {
    const rows = await this.db
      .select()
      .from(verifications)
      .where(eq(verifications.userId, userId))
      .orderBy(desc(verifications.createdAt));
    return rows.map(toVerification);
  }

  async listForUsers(userIds: string[]) {
    if (!userIds.length) return [];
    const rows = await this.db
      .select()
      .from(verifications)
      .where(inArray(verifications.userId, userIds));
    return rows.map(toVerification);
  }

  async listByStatus(status: VerificationStatus, limit: number) {
    const rows = await this.db
      .select()
      .from(verifications)
      .where(eq(verifications.status, status))
      .orderBy(verifications.createdAt)
      .limit(limit);
    return rows.map(toVerification);
  }

  async hasPending(userId: string, kind: VerificationKind) {
    const [row] = await this.db
      .select({ id: verifications.id })
      .from(verifications)
      .where(
        and(
          eq(verifications.userId, userId),
          eq(verifications.kind, kind),
          eq(verifications.status, 'pending'),
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  async review(id: string, input: Parameters<VerificationRepository['review']>[1]) {
    const [row] = await this.db
      .update(verifications)
      .set({
        status: input.status,
        reviewedBy: input.reviewedBy,
        reviewedAt: input.now,
        note: input.note,
        expiresAt: input.expiresAt,
      })
      .where(eq(verifications.id, id))
      .returning();
    return toVerification(row!);
  }
}

export class DrizzleVouchRepository implements VouchRepository {
  constructor(private readonly db: Db) {}

  async create(vouch: { id: string; voucherId: string; workerId: string; now: Date }) {
    await this.db.insert(vouches).values({
      id: vouch.id,
      voucherId: vouch.voucherId,
      workerId: vouch.workerId,
      createdAt: vouch.now,
    });
  }

  async find(voucherId: string, workerId: string) {
    const [row] = await this.db
      .select({ id: vouches.id, revokedAt: vouches.revokedAt })
      .from(vouches)
      .where(and(eq(vouches.voucherId, voucherId), eq(vouches.workerId, workerId)))
      .limit(1);
    return row ?? null;
  }

  async reactivate(id: string) {
    await this.db.update(vouches).set({ revokedAt: null }).where(eq(vouches.id, id));
  }

  async revoke(voucherId: string, workerId: string, now: Date) {
    const rows = await this.db
      .update(vouches)
      .set({ revokedAt: now })
      .where(
        and(
          eq(vouches.voucherId, voucherId),
          eq(vouches.workerId, workerId),
          isNull(vouches.revokedAt),
        ),
      )
      .returning({ id: vouches.id });
    return rows.length > 0;
  }

  async countActiveFor(workerIds: string[]) {
    const result = new Map<string, number>();
    if (!workerIds.length) return result;
    const rows = await this.db
      .select({ workerId: vouches.workerId, n: count() })
      .from(vouches)
      .where(and(inArray(vouches.workerId, workerIds), isNull(vouches.revokedAt)))
      .groupBy(vouches.workerId);
    for (const r of rows) result.set(r.workerId, Number(r.n));
    return result;
  }

  async countActiveBy(voucherId: string) {
    const [row] = await this.db
      .select({ n: count() })
      .from(vouches)
      .where(and(eq(vouches.voucherId, voucherId), isNull(vouches.revokedAt)));
    return Number(row?.n ?? 0);
  }

  async activeVouchersOf(workerId: string) {
    const rows = await this.db
      .select({ voucherId: vouches.voucherId })
      .from(vouches)
      .where(and(eq(vouches.workerId, workerId), isNull(vouches.revokedAt)));
    return rows.map((r) => r.voucherId);
  }
}
