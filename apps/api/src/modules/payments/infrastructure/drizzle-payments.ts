import { and, count, eq, gte } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import { payments } from '../../../infrastructure/database/schema/index.js';
import type { Payment, PaymentRepository, PaymentStatus } from '../application/ports.js';

const toPayment = (row: typeof payments.$inferSelect): Payment => ({
  id: row.id,
  taskId: row.taskId,
  payerId: row.payerId,
  payeeId: row.payeeId,
  amountPaise: row.amountPaise,
  method: row.method as Payment['method'],
  upiReference: row.upiReference,
  payerVpa: row.payerVpa,
  status: row.status as PaymentStatus,
  reportedAt: row.reportedAt,
  confirmedAt: row.confirmedAt,
});

export class DrizzlePaymentRepository implements PaymentRepository {
  constructor(private readonly db: Db) {}

  async create(payment: Omit<Payment, 'status' | 'confirmedAt'>) {
    const [row] = await this.db
      .insert(payments)
      .values({ ...payment, createdAt: payment.reportedAt, updatedAt: payment.reportedAt })
      .returning();
    return toPayment(row!);
  }

  async findByTaskId(taskId: string) {
    const [row] = await this.db.select().from(payments).where(eq(payments.taskId, taskId)).limit(1);
    return row ? toPayment(row) : null;
  }

  async findByUpiReference(ref: string) {
    const [row] = await this.db
      .select()
      .from(payments)
      .where(eq(payments.upiReference, ref))
      .limit(1);
    return row ? toPayment(row) : null;
  }

  async setStatus(id: string, status: PaymentStatus, now: Date) {
    const [row] = await this.db
      .update(payments)
      .set({ status, updatedAt: now, ...(status === 'confirmed' ? { confirmedAt: now } : {}) })
      .where(eq(payments.id, id))
      .returning();
    return toPayment(row!);
  }

  async countConfirmedBetween(payerId: string, payeeId: string, since: Date) {
    const [row] = await this.db
      .select({ n: count() })
      .from(payments)
      .where(
        and(
          eq(payments.payerId, payerId),
          eq(payments.payeeId, payeeId),
          eq(payments.status, 'confirmed'),
          gte(payments.confirmedAt, since),
        ),
      );
    return row?.n ?? 0;
  }

  async countConfirmedAsPayer(payerId: string) {
    const [row] = await this.db
      .select({ n: count() })
      .from(payments)
      .where(and(eq(payments.payerId, payerId), eq(payments.status, 'confirmed')));
    return row?.n ?? 0;
  }
}
