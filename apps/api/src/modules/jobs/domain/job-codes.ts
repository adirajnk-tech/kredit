import { hmacHex, safeEqual } from '../../../shared/security/crypto.js';

/**
 * Start and finish codes. The customer reads a 4-digit code to the worker, which proves the
 * worker was there. Codes are derived (HMAC of task, worker and purpose), so nothing secret is
 * stored, and a new assignment produces new codes.
 */
export type JobCodePurpose = 'start' | 'finish';

export function deriveJobCode(
  pepper: string,
  taskId: string,
  workerId: string,
  purpose: JobCodePurpose,
): string {
  const digest = hmacHex(pepper, `job-code:${purpose}:${taskId}:${workerId}`);
  const n = Number.parseInt(digest.slice(0, 8), 16) % 10_000;
  return n.toString().padStart(4, '0');
}

export function verifyJobCode(
  pepper: string,
  taskId: string,
  workerId: string,
  purpose: JobCodePurpose,
  candidate: string,
): boolean {
  return safeEqual(deriveJobCode(pepper, taskId, workerId, purpose), candidate.trim());
}
