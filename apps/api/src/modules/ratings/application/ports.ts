export type RatingDirection = 'customer_to_worker' | 'worker_to_customer';

export interface Rating {
  id: string;
  taskId: string;
  raterId: string;
  rateeId: string;
  direction: RatingDirection;
  stars: number;
  tags: string[];
  comment: string | null;
  createdAt: Date;
}

export interface RatingRepository {
  create(rating: Rating): Promise<Rating>;
  listForTask(taskId: string): Promise<Rating[]>;
  listReceived(userId: string, limit: number): Promise<Rating[]>;
  /** Star values this user gave, newest first. */
  recentStarsGiven(raterId: string, limit: number): Promise<number[]>;
}
