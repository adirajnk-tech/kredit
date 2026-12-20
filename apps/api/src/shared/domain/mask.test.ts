import { describe, expect, it } from 'vitest';
import { maskEmail, maskPhone, maskUpi } from './mask.js';

describe('masking', () => {
  it('keeps only the first and last two digits of a phone number', () => {
    expect(maskPhone('+919812345621')).toBe('98xxxxxx21');
    expect(maskPhone(null)).toBeNull();
  });
  it('masks the name part of an email and a UPI ID', () => {
    expect(maskEmail('asha@example.com')).toBe('axxx@example.com');
    expect(maskUpi('ramesh.k@okhdfc')).toBe('raxxxxxx@okhdfc');
  });
});
