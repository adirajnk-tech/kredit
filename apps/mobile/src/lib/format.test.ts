import { describe, expect, it } from 'vitest';
import { initials, km, normalizeIndianPhone, relative, rupees, toPaise } from './format';

describe('format', () => {
  it('formats rupees with Indian grouping', () => {
    expect(rupees(80_000)).toBe('₹800');
    expect(rupees(10_000_000)).toBe('₹1,00,000');
  });

  it('parses rupees typed by people into paise', () => {
    expect(toPaise('800')).toBe(80_000);
    expect(toPaise('₹1,200')).toBe(120_000);
    expect(toPaise('')).toBeNull();
    expect(toPaise('abc')).toBeNull();
  });

  it('normalises Indian mobile numbers', () => {
    expect(normalizeIndianPhone('98765 43210')).toBe('+919876543210');
    expect(normalizeIndianPhone('+91 98765-43210')).toBe('+919876543210');
    expect(normalizeIndianPhone('098765 43210')).toBe('+919876543210');
    expect(normalizeIndianPhone('12345 67890')).toBeNull();
    expect(normalizeIndianPhone('98765')).toBeNull();
  });

  it('describes times relative to now', () => {
    const now = Date.parse('2026-12-20T10:00:00Z');
    expect(relative('2026-12-20T10:05:00Z', now)).toBe('in 5 min');
    expect(relative('2026-12-20T08:00:00Z', now)).toBe('2 h ago');
    expect(relative('2026-12-23T10:00:00Z', now)).toBe('in 3 days');
  });

  it('formats distances and initials', () => {
    expect(km(0.45)).toBe('450 m');
    expect(km(3.21)).toBe('3.2 km');
    expect(initials('Ramesh Naik')).toBe('RN');
    expect(initials(null)).toBe('?');
  });
});
