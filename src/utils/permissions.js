export const ROLES = {
  ADMIN: 'admin',
  MEMBER: 'member',
};

const ALL_PERMISSIONS = [
  'project:create',
  'project:edit',
  'project:delete',
  'task:create',
  'task:edit',
  'task:delete',
  'team:manage',
];

const ROLE_PERMISSIONS = {
  [ROLES.ADMIN]: ALL_PERMISSIONS,
  [ROLES.MEMBER]: [
    'task:create',
    'task:edit',
  ],
};

export function hasPermission(role, permission) {
  if (!role || !permission) return false;
  const normalizedRole = String(role).toLowerCase();
  if (normalizedRole === ROLES.ADMIN) return true;
  const allowed = ROLE_PERMISSIONS[normalizedRole] || [];
  return allowed.includes(permission);
}