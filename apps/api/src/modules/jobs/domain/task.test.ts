import { describe, expect, it } from 'vitest';
import { deriveJobCode, verifyJobCode } from './job-codes.js';
import { assertTransition, canTransition } from './task.js';

describe('task state machine', () => {
  it('follows the happy path', () => {
    const path = [
      'open',
      'offered',
      'assigned',
      'in_progress',
      'completed',
      'paid',
      'closed',
    ] as const;
    for (let i = 0; i < path.length - 1; i++) {
      expect(canTransition(path[i]!, path[i + 1]!)).toBe(true);
    }
  });

  it('refuses to skip steps or reopen closed tasks', () => {
    expect(canTransition('open', 'completed')).toBe(false);
    expect(canTransition('closed', 'open')).toBe(false);
    expect(() => assertTransition('in_progress', 'cancelled')).toThrow(/cannot become/);
  });
});

describe('job codes', () => {
  const pepper = 'p'.repeat(32);
  it('derives stable 4-digit codes per task, worker and purpose', () => {
    const start = deriveJobCode(pepper, 't1', 'w1', 'start');
    expect(start).toMatch(/^\d{4}$/);
    expect(deriveJobCode(pepper, 't1', 'w1', 'start')).toBe(start);
    expect(verifyJobCode(pepper, 't1', 'w1', 'start', start)).toBe(true);
    expect(verifyJobCode(pepper, 't1', 'w2', 'start', start)).toBe(
      deriveJobCode(pepper, 't1', 'w2', 'start') === start,
    );
  });
});
