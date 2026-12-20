import { describe, expect, it } from 'vitest';
import {
  base32Decode,
  base32Encode,
  hotp,
  newTotpSecret,
  otpauthUri,
  totp,
  verifyTotp,
} from './totp.js';

// RFC 6238 appendix B test secret ("12345678901234567890") and SHA1 vectors (8 digits).
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'));

describe('TOTP (RFC 6238)', () => {
  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
  ])('matches the RFC vector at t=%i', (seconds, expected) => {
    expect(totp(RFC_SECRET, new Date(seconds * 1000), 8)).toBe(expected);
  });

  it('matches the RFC 4226 HOTP vectors', () => {
    const secret = Buffer.from('12345678901234567890');
    expect([0, 1, 2, 9].map((c) => hotp(secret, c))).toEqual([
      '755224',
      '287082',
      '359152',
      '520489',
    ]);
  });

  it('round-trips base32 and makes 32-character secrets', () => {
    const secret = newTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Encode(base32Decode(secret))).toBe(secret);
  });

  it('accepts one step of drift and refuses replays', () => {
    const secret = newTotpSecret();
    const at = new Date('2026-12-21T10:00:10Z');
    const code = totp(secret, at);
    const used = verifyTotp(secret, code, new Date(at.getTime() + 30_000), null);
    expect(used).not.toBeNull();
    expect(verifyTotp(secret, code, at, used)).toBeNull();
    expect(verifyTotp(secret, code, new Date(at.getTime() + 120_000), null)).toBeNull();
    expect(verifyTotp(secret, '12345', at, null)).toBeNull();
  });

  it('builds an authenticator link', () => {
    expect(otpauthUri('ABC', 'asha@kredit.app')).toContain(
      'otpauth://totp/KREDIT%20Admin%3Aasha%40kredit.app?secret=ABC',
    );
  });
});
