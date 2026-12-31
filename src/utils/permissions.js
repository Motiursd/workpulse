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
    'project:create',
    'project:edit',
    'task:create',
    'task:edit',
  ],
};

export function normalizeRole(role) {
  return String(role || ROLES.MEMBER).trim().toLowerCase();
}

export function isAdminRole(role) {
  return normalizeRole(role) === ROLES.ADMIN;
}

export function hasPermission(role, permission) {
  if (!role || !permission) return false;
  const normalizedRole = normalizeRole(role);
  if (normalizedRole === ROLES.ADMIN) return true;
  const allowed = ROLE_PERMISSIONS[normalizedRole] || [];
  return allowed.includes(permission);
}

export function canPerformAction(user, permission) {
  return hasPermission(user?.role, permission);
}