import type { Attendance, CommunityEvent, EventStatus } from '../domain/event.js';

export interface EventRepository {
  create(
    event: Omit<CommunityEvent, 'status' | 'completedAt' | 'updatedAt'>,
  ): Promise<CommunityEvent>;
  findById(id: string): Promise<CommunityEvent | null>;
  findByIdForUpdate(id: string): Promise<CommunityEvent | null>;
  setStatus(id: string, status: EventStatus, now: Date): Promise<CommunityEvent>;
  listUpcomingNear(input: {
    lat: number;
    lng: number;
    radiusMeters: number;
    from: Date;
    limit: number;
  }): Promise<CommunityEvent[]>;
  listByLeader(leaderId: string, limit: number): Promise<CommunityEvent[]>;
  listAttendance(eventId: string): Promise<Attendance[]>;
  findAttendance(eventId: string, userId: string): Promise<Attendance | null>;
  countAttendees(eventId: string): Promise<number>;
  join(attendance: Pick<Attendance, 'eventId' | 'userId' | 'joinedAt'>): Promise<void>;
  leave(eventId: string, userId: string): Promise<void>;
  updateAttendance(
    eventId: string,
    userId: string,
    patch: Partial<Omit<Attendance, 'eventId' | 'userId'>>,
  ): Promise<void>;
  listJoinedBy(userId: string, limit: number): Promise<CommunityEvent[]>;
}
