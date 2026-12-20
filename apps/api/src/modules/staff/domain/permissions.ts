/**
 * Staff roles for the admin portal. Staff accounts are separate from app users: a staff member
 * cannot use their staff login in the app, and an app user can never call the admin API.
 */
export const STAFF_ROLES = ['owner', 'ops', 'support', 'viewer'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const PERMISSIONS = [
  'dashboard.read',
  'users.read',
  'users.unmask',
  'users.moderate',
  'users.grant_leader',
  'karma.adjust',
  'flags.review',
  'disputes.read',
  'disputes.resolve',
  'verification.review',
  'tickets.read',
  'tickets.reply',
  'tickets.resolve',
  'catalog.manage',
  'settings.manage',
  'team.manage',
  'audit.read',
  'exports.read',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const VIEWER: Permission[] = ['dashboard.read'];
const SUPPORT: Permission[] = [
  ...VIEWER,
  'users.read',
  'disputes.read',
  'tickets.read',
  'tickets.reply',
];
const OPS: Permission[] = [
  ...SUPPORT,
  'users.unmask',
  'users.moderate',
  'users.grant_leader',
  'flags.review',
  'disputes.resolve',
  'verification.review',
  'tickets.resolve',
  'catalog.manage',
];

export const ROLE_PERMISSIONS: Record<StaffRole, ReadonlySet<Permission>> = {
  viewer: new Set(VIEWER),
  support: new Set(SUPPORT),
  ops: new Set(OPS),
  owner: new Set(PERMISSIONS),
};

export const can = (role: StaffRole, permission: Permission) =>
  ROLE_PERMISSIONS[role].has(permission);

export const permissionsOf = (role: StaffRole): Permission[] => [...ROLE_PERMISSIONS[role]];
