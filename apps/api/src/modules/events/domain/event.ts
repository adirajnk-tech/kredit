import { hmacHex, safeEqual } from '../../../shared/security/crypto.js';

export type EventStatus = 'scheduled' | 'completed' | 'cancelled';

export interface CommunityEvent {
  id: string;
  leaderId: string;
  title: string;
  description: string | null;
  lat: number;
  lng: number;
  addressText: string | null;
  startsAt: Date;
  endsAt: Date;
  capacity: number;
  karmaPerPerson: number;
  status: EventStatus;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface Attendance {
  eventId: string;
  userId: string;
  joinedAt: Date;
  checkedInAt: Date | null;
  checkInDistanceM: number | null;
  checkedOutAt: Date | null;
  confirmed: boolean | null;
}

export const EVENT_POLICY = {
  /** Event Karma per person over 30 days is capped, so events cannot outweigh paid work. */
  maxEventKarmaPer30Days: 50,
  checkInRadiusMeters: 200,
  /** Check-in opens this long before the start. */
  checkInOpensMinutes: 30,
  /** The QR code rotates every window; the previous window is still accepted for slow scans. */
  codeWindowSeconds: 60,
  maxDurationHours: 12,
} as const;

/**
 * Rotating check-in code shown as a QR by the leader. Derived from the event id and the current
 * time window, so a screenshot shared on WhatsApp stops working within two minutes.
 */
export function checkInCode(
  pepper: string,
  eventId: string,
  at: Date,
  purpose: 'in' | 'out' = 'in',
): string {
  const window = Math.floor(at.getTime() / (EVENT_POLICY.codeWindowSeconds * 1000));
  return hmacHex(pepper, `event:${purpose}:${eventId}:${window}`).slice(0, 10).toUpperCase();
}

export function verifyCheckInCode(
  pepper: string,
  eventId: string,
  at: Date,
  code: string,
  purpose: 'in' | 'out' = 'in',
): boolean {
  const previous = new Date(at.getTime() - EVENT_POLICY.codeWindowSeconds * 1000);
  const candidate = code.trim().toUpperCase();
  return (
    safeEqual(checkInCode(pepper, eventId, at, purpose), candidate) ||
    safeEqual(checkInCode(pepper, eventId, previous, purpose), candidate)
  );
}

/** Points for one attendee, respecting the 30-day cap on event Karma. */
export function eventKarmaFor(karmaPerPerson: number, eventKarmaLast30Days: number): number {
  return Math.max(
    0,
    Math.min(karmaPerPerson, EVENT_POLICY.maxEventKarmaPer30Days - eventKarmaLast30Days),
  );
}
