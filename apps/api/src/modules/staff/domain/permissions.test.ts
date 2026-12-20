import { describe, expect, it } from 'vitest';
import { can, PERMISSIONS, permissionsOf } from './permissions.js';

describe('staff permissions', () => {
  it('gives the owner everything', () => {
    expect(permissionsOf('owner')).toEqual([...PERMISSIONS]);
  });
  it('keeps team management and Karma edits with owners only', () => {
    for (const role of ['ops', 'support', 'viewer'] as const) {
      expect(can(role, 'team.manage')).toBe(false);
      expect(can(role, 'karma.adjust')).toBe(false);
      expect(can(role, 'audit.read')).toBe(false);
    }
  });
  it('lets support read and reply but never unmask or moderate', () => {
    expect(can('support', 'tickets.reply')).toBe(true);
    expect(can('support', 'users.unmask')).toBe(false);
    expect(can('support', 'users.moderate')).toBe(false);
  });
  it('limits viewers to the dashboard', () => {
    expect(permissionsOf('viewer')).toEqual(['dashboard.read']);
  });
});
