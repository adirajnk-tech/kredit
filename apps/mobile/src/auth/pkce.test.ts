import { createHash, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { bytesToBase64Url, toBase64Url } from './pkce';

describe('PKCE encoding', () => {
  it('matches Node base64url for every length', () => {
    for (let n = 0; n < 40; n++) {
      const bytes = randomBytes(n);
      expect(bytesToBase64Url(new Uint8Array(bytes))).toBe(bytes.toString('base64url'));
    }
  });

  it('gives a 43-character verifier and the challenge the server expects', () => {
    const verifier = bytesToBase64Url(new Uint8Array(randomBytes(32)));
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const challenge = toBase64Url(createHash('sha256').update(verifier).digest('base64'));
    expect(challenge).toBe(createHash('sha256').update(verifier).digest('base64url'));
    expect(challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});
