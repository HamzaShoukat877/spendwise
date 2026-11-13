export const ROLES = ['OWNER', 'ADMIN', 'MANAGER', 'MEMBER'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  'org:update',
  'member:invite',
  'member:update-role',
  'member:remove',
  'category:manage',
  'expense:create',
  'expense:read-all',
  'expense:approve',
  'expense:approve-over-limit',
  'expense:reimburse',
  'audit:read',
  'report:read',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const MEMBER: Permission[] = ['expense:create'];
const MANAGER: Permission[] = [...MEMBER, 'expense:read-all', 'expense:approve', 'report:read'];
const ADMIN: Permission[] = [
  ...MANAGER,
  'org:update',
  'member:invite',
  'member:update-role',
  'member:remove',
  'category:manage',
  'expense:approve-over-limit',
  'expense:reimburse',
  'audit:read',
];

const MATRIX: Record<Role, ReadonlySet<Permission>> = {
  MEMBER: new Set(MEMBER),
  MANAGER: new Set(MANAGER),
  ADMIN: new Set(ADMIN),
  OWNER: new Set(PERMISSIONS),
};

const RANK: Record<Role, number> = { MEMBER: 0, MANAGER: 1, ADMIN: 2, OWNER: 3 };

export function can(role: Role, permission: Permission): boolean {
  return MATRIX[role].has(permission);
}

export function permissionsFor(role: Role): Permission[] {
  return [...MATRIX[role]];
}

/**
 * Who may grant which role. Owners can grant anything; admins can grant up to MANAGER.
 * Nobody can change the role of someone ranked at or above themselves, except owners.
 */
export function canAssignRole(actor: Role, currentTargetRole: Role, newRole: Role): boolean {
  if (!can(actor, 'member:update-role')) return false;
  if (actor === 'OWNER') return true;
  return RANK[currentTargetRole] < RANK[actor] && RANK[newRole] < RANK[actor];
}

export function outranks(a: Role, b: Role): boolean {
  return RANK[a] > RANK[b];
}
