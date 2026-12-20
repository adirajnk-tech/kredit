export type PaymentStatus = 'reported' | 'confirmed' | 'disputed' | 'rejected';

export interface Payment {
  id: string;
  taskId: string;
  payerId: string;
  payeeId: string;
  amountPaise: number;
  method: 'upi_direct' | 'gateway';
  upiReference: string;
  payerVpa: string | null;
  status: PaymentStatus;
  reportedAt: Date;
  confirmedAt: Date | null;
}

export interface PaymentRepository {
  create(payment: Omit<Payment, 'status' | 'confirmedAt'>): Promise<Payment>;
  findByTaskId(taskId: string): Promise<Payment | null>;
  findByUpiReference(ref: string): Promise<Payment | null>;
  setStatus(id: string, status: PaymentStatus, now: Date): Promise<Payment>;
  /** Confirmed paid jobs between a customer and worker since `since`. */
  countConfirmedBetween(payerId: string, payeeId: string, since: Date): Promise<number>;
  countConfirmedAsPayer(payerId: string): Promise<number>;
}
