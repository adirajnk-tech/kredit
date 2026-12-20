import { BusinessRuleError } from '../../../shared/domain/errors.js';

/**
 * Task lifecycle (see docs/product/task-lifecycle.md):
 *
 *   open -> offered -> assigned -> in_progress -> completed -> paid -> closed
 *     \________\__________\  cancelled       (customer, before work starts)
 *   assigned -> open                          (no-show: worker removed, task re-opened)
 *   completed | paid -> disputed -> paid | closed | cancelled   (admin resolution)
 */
export const TASK_STATUSES = [
  'open',
  'offered',
  'assigned',
  'in_progress',
  'completed',
  'paid',
  'closed',
  'cancelled',
  'disputed',
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

const TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  open: ['offered', 'cancelled'],
  offered: ['offered', 'assigned', 'open', 'cancelled'],
  assigned: ['in_progress', 'open', 'cancelled'],
  in_progress: ['completed', 'disputed'],
  completed: ['paid', 'disputed'],
  paid: ['closed', 'disputed'],
  disputed: ['paid', 'closed', 'cancelled'],
  closed: [],
  cancelled: [],
};

export function canTransition(from: TaskStatus, to: TaskStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: TaskStatus, to: TaskStatus): void {
  if (!canTransition(from, to)) {
    throw new BusinessRuleError('task_state', `A task that is ${from} cannot become ${to}`, {
      from,
      to,
    });
  }
}

export const TASK_POLICY = {
  maxOffersPerRound: 3,
  offerTtlMinutes: 15,
  maxOtpAttempts: 5,
  /** A customer can report a no-show this long after the scheduled time. */
  noShowAfterMinutes: 30,
  /** Disputes can be raised up to this long after completion. */
  disputeWindowHours: 48,
  maxBudgetPaise: 10_000_000, // Rs 1 lakh
  minBudgetPaise: 5_000, // Rs 50
} as const;

export interface Task {
  id: string;
  customerId: string;
  categorySlug: string;
  title: string;
  description: string | null;
  lat: number;
  lng: number;
  addressText: string | null;
  budgetPaise: number;
  photoUrls: string[];
  scheduledFor: Date;
  status: TaskStatus;
  assignedWorkerId: string | null;
  assignedAt: Date | null;
  otpFailedAttempts: number;
  startedAt: Date | null;
  startDistanceM: number | null;
  completedAt: Date | null;
  completeDistanceM: number | null;
  closedAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type TaskParty = 'customer' | 'worker' | 'none';

export function partyOf(task: Task, userId: string): TaskParty {
  if (task.customerId === userId) return 'customer';
  if (task.assignedWorkerId === userId) return 'worker';
  return 'none';
}
