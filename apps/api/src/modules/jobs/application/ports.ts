import type { Task, TaskStatus } from '../domain/task.js';

export type NewTask = Pick<
  Task,
  | 'id'
  | 'customerId'
  | 'categorySlug'
  | 'title'
  | 'description'
  | 'lat'
  | 'lng'
  | 'addressText'
  | 'budgetPaise'
  | 'scheduledFor'
  | 'photoUrls'
>;

export type TaskPatch = Partial<
  Pick<
    Task,
    | 'status'
    | 'assignedWorkerId'
    | 'assignedAt'
    | 'otpFailedAttempts'
    | 'startedAt'
    | 'startDistanceM'
    | 'completedAt'
    | 'completeDistanceM'
    | 'closedAt'
    | 'cancelledAt'
    | 'cancelReason'
  >
>;

export interface TaskListQuery {
  userId: string;
  as: 'customer' | 'worker';
  statuses?: TaskStatus[];
  limit: number;
  before?: Date;
}

export interface TaskRepository {
  create(task: NewTask, now: Date): Promise<Task>;
  findById(id: string): Promise<Task | null>;
  /** Locks the row for the rest of the transaction (SELECT ... FOR UPDATE). */
  findByIdForUpdate(id: string): Promise<Task | null>;
  update(id: string, patch: TaskPatch, now: Date): Promise<Task>;
  list(query: TaskListQuery): Promise<Task[]>;
  /** How many jobs this worker has ever been assigned (any status except cancelled before start). */
  countAssignedTo(workerId: string): Promise<number>;
}

export type OfferStatus =
  'pending' | 'accepted' | 'declined' | 'expired' | 'superseded' | 'withdrawn';

export interface TaskOffer {
  id: string;
  taskId: string;
  workerId: string;
  matchScore: number | null;
  status: OfferStatus;
  sentAt: Date;
  expiresAt: Date;
  respondedAt: Date | null;
}

export interface OfferRepository {
  createMany(offers: Omit<TaskOffer, 'respondedAt' | 'status'>[]): Promise<void>;
  findById(id: string): Promise<TaskOffer | null>;
  listForTask(taskId: string): Promise<TaskOffer[]>;
  listPendingForWorker(workerId: string, now: Date): Promise<TaskOffer[]>;
  setStatus(id: string, status: OfferStatus, now: Date): Promise<void>;
  /** Moves every other pending offer of the task to `status`. */
  closeOthers(
    taskId: string,
    keepOfferId: string | null,
    status: OfferStatus,
    now: Date,
  ): Promise<void>;
  countPending(taskId: string, now: Date): Promise<number>;
  /** Marks offers past their expiry as expired and returns the task ids touched. */
  expireDue(now: Date): Promise<string[]>;
}

export interface TaskMessage {
  id: string;
  taskId: string;
  senderId: string;
  body: string;
  /** Safety warning shown with the message, or null. */
  warning: string | null;
  createdAt: Date;
}

export interface MessageRepository {
  create(message: TaskMessage): Promise<TaskMessage>;
  list(taskId: string, after: Date | null, limit: number): Promise<TaskMessage[]>;
}
