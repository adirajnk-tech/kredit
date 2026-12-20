import type { VerificationKind, VerificationStatus } from '../domain/verification.js';

export interface Verification {
  id: string;
  userId: string;
  kind: VerificationKind;
  status: VerificationStatus;
  evidenceUrl: string | null;
  reference: string | null;
  note: string | null;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
}

export interface VerificationRepository {
  create(
    row: Omit<Verification, 'reviewedBy' | 'reviewedAt'> & {
      reviewedBy?: string | null;
      reviewedAt?: Date | null;
    },
  ): Promise<Verification>;
  findById(id: string): Promise<Verification | null>;
  listForUser(userId: string): Promise<Verification[]>;
  listForUsers(userIds: string[]): Promise<Verification[]>;
  listByStatus(status: VerificationStatus, limit: number): Promise<Verification[]>;
  hasPending(userId: string, kind: VerificationKind): Promise<boolean>;
  review(
    id: string,
    input: {
      status: 'approved' | 'rejected';
      reviewedBy: string;
      note: string | null;
      expiresAt: Date | null;
      now: Date;
    },
  ): Promise<Verification>;
}

export interface VouchRepository {
  create(vouch: { id: string; voucherId: string; workerId: string; now: Date }): Promise<void>;
  find(voucherId: string, workerId: string): Promise<{ id: string; revokedAt: Date | null } | null>;
  reactivate(id: string): Promise<void>;
  revoke(voucherId: string, workerId: string, now: Date): Promise<boolean>;
  countActiveFor(workerIds: string[]): Promise<Map<string, number>>;
  countActiveBy(voucherId: string): Promise<number>;
  activeVouchersOf(workerId: string): Promise<string[]>;
}
