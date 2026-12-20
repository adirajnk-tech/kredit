import { describe, expect, it } from 'vitest';
import { FieldCipher } from './field-crypto.js';
import { hashPassword, passwordProblem, verifyPassword } from './password.js';

describe('FieldCipher', () => {
  it('round-trips and uses a fresh IV every time', () => {
    const cipher = new FieldCipher('k'.repeat(40));
    const a = cipher.encrypt('JBSWY3DPEHPK3PXP');
    const b = cipher.encrypt('JBSWY3DPEHPK3PXP');
    expect(a).not.toBe(b);
    expect(cipher.decrypt(a)).toBe('JBSWY3DPEHPK3PXP');
  });
  it('refuses tampered data and the wrong key', () => {
    const cipher = new FieldCipher('k'.repeat(40));
    const sealed = cipher.encrypt('secret');
    expect(() => new FieldCipher('x'.repeat(40)).decrypt(sealed)).toThrow();
    const parts = sealed.split('.');
    parts[3] = Buffer.from('other').toString('base64url');
    expect(() => cipher.decrypt(parts.join('.'))).toThrow();
  });
});

describe('passwords', () => {
  it('verifies the right password only', async () => {
    const stored = await hashPassword('correct horse battery');
    expect(stored.startsWith('scrypt$')).toBe(true);
    expect(await verifyPassword('correct horse battery', stored)).toBe(true);
    expect(await verifyPassword('wrong horse battery', stored)).toBe(false);
    expect(await verifyPassword('x', 'garbage')).toBe(false);
  });
  it('rejects short and obvious passwords', () => {
    expect(passwordProblem('short', 'a@b.c')).toMatch(/12/);
    expect(passwordProblem('password12345', 'a@b.c')).toMatch(/easy/);
    expect(passwordProblem('asha-loves-goa-2027', 'asha@x.in')).toMatch(/email/);
    expect(passwordProblem('monsoon tea at panjim', 'asha@x.in')).toBeNull();
  });
});
