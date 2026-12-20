import { describe, expect, it } from 'vitest';
import { humanize, percent, relative, rupees } from './format';

describe('format', () => {
  it('formats rupees in the Indian style', () => {
    expect(rupees(12_345_600)).toBe('₹1,23,456');
    expect(rupees(null)).toBe('—');
  });
  it('describes time relative to now', () => {
    const now = Date.parse('2026-12-21T10:00:00Z');
    expect(relative('2026-12-21T13:00:00Z', now)).toBe('in 3 hours');
    expect(relative('2026-12-19T10:00:00Z', now)).toBe('2 days ago');
    expect(relative('2026-12-21T10:00:20Z', now)).toBe('just now');
  });
  it('humanizes codes and ratios', () => {
    expect(humanize('payment_not_received')).toBe('Payment not received');
    expect(humanize('user.unmask')).toBe('User unmask');
    expect(percent(0.416)).toBe('42%');
  });
});
