import { describe, expect, it } from 'vitest';
import { checkInCode, eventKarmaFor, verifyCheckInCode } from './event.js';

const pepper = 'p'.repeat(32);
const t = new Date('2026-12-27T04:00:10Z');

describe('event check-in codes', () => {
  it('accepts the current and previous window only', () => {
    const code = checkInCode(pepper, 'e1', t);
    expect(code).toMatch(/^[0-9A-F]{10}$/);
    expect(verifyCheckInCode(pepper, 'e1', new Date(t.getTime() + 60_000), code)).toBe(true);
    expect(verifyCheckInCode(pepper, 'e1', new Date(t.getTime() + 125_000), code)).toBe(false);
    expect(verifyCheckInCode(pepper, 'e2', t, code)).toBe(false);
    expect(verifyCheckInCode(pepper, 'e1', t, code, 'out')).toBe(false);
  });
});

describe('event Karma cap', () => {
  it('caps event Karma at 50 per 30 days', () => {
    expect(eventKarmaFor(20, 0)).toBe(20);
    expect(eventKarmaFor(20, 40)).toBe(10);
    expect(eventKarmaFor(20, 60)).toBe(0);
  });
});
