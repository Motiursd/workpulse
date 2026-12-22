import { forbidden, unauthorized } from '../errors.js';

const ROLE_RANK = {
  viewer: 1,
  member: 2,
  lead: 3,
  admin: 4,
};

export const ROLE_PERMISSIONS = {
  admin: new Set([
    'projects:read',
    'projects:write',
    'projects:delete',
    'tasks:read',
    'tasks:write',
    'tasks:delete',
    'team:read',
    'team:manage',
    'audit:read',
  ]),
  lead: new Set([
    'projects:read',
    'projects:write',
    'tasks:read',
    'tasks:write',
    'tasks:delete',
    'team:read',
  ]),
  member: new Set([
    'projects:read',
    'tasks:read',
    'tasks:write',
    'team:read',
  ]),
  viewer: new Set([
    'projects:read',
    'tasks:read',
    'team:read',
  ]),
};

export function normalizeRole(role) {
  return String(role || 'viewer').toLowerCase().trim();
}

export function hasMinimumRole(role, minRole) {
  return (ROLE_RANK[normalizeRole(role)] || 0) >= (ROLE_RANK[normalizeRole(minRole)] || 0);
}

export function hasPermission(role, permission) {
  const perms = ROLE_PERMISSIONS[normalizeRole(role)];
  return perms ? perms.has(permission) : false;
}

export function requireAuth(req, _res, next) {
  if (!req.user) {
    return next(unauthorized('Authentication required.'));
  }
  return next();
}

export function requireRole(...allowedRoles) {
  const normalized = allowedRoles.map((r) => normalizeRole(r));
  return (req, _res, next) => {
    if (!req.user) {
      return next(unauthorized('Authentication required.'));
    }
    const userRole = normalizeRole(req.user.role || 'member');
    if (!normalized.includes(userRole)) {
      return next(forbidden('You do not have permission for this action.'));
    }
    return next();
  };
}

export function requirePermission(permission) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(unauthorized('Authentication required.'));
    }
    const userRole = normalizeRole(req.user.role || 'member');
    if (!hasPermission(userRole, permission)) {
      return next(forbidden('You do not have permission for this action.'));
    }
    return next();
  };
}

export function requireAdmin(req, _res, next) {
  if (!req.user) {
    return next(unauthorized('Authentication required.'));
  }
  const userRole = normalizeRole(req.user.role || 'member');
  if (userRole !== 'admin') {
    return next(forbidden('Admin access required.'));
  }
  return next();
}

/**
 * Object-Level Authorization:
 * Admin সবসময় পাবে; বাকিরা ownerId, assignee/member তালিকায় থাকতে হবে।
 */
export function canAccessResource({ ownerId, memberIds = [], user }) {
  if (!user) return false;
  const userRole = normalizeRole(user.role);
  if (userRole === 'admin') return true;
  if (ownerId && String(ownerId) === String(user.id)) return true;
  return memberIds.some((id) => String(id) === String(user.id));
}

export function filterItemsForUser(items = [], user) {
  if (!Array.isArray(items) || !user) return [];
  if (normalizeRole(user.role) === 'admin') return items;

  return items.filter((item) => {
    const memberIds = [
      ...(Array.isArray(item?.memberIds) ? item.memberIds : []),
      ...(Array.isArray(item?.member_ids) ? item.member_ids : []),
      ...(item?.assigneeId ? [item.assigneeId] : []),
      ...(item?.assignee_id ? [item.assignee_id] : []),
    ];

    return canAccessResource({
      ownerId: item?.ownerId ?? item?.owner_id ?? item?.createdBy ?? item?.created_by,
      memberIds,
      user,
    });
  });
}

export function assertObjectAccess(resource, user) {
  const memberIds = [
    ...(Array.isArray(resource?.memberIds) ? resource.memberIds : []),
    ...(Array.isArray(resource?.member_ids) ? resource.member_ids : []),
    ...(resource?.assigneeId ? [resource.assigneeId] : []),
    ...(resource?.assignee_id ? [resource.assignee_id] : []),
  ];
  const ownerId =
    resource?.ownerId ?? resource?.owner_id ?? resource?.createdBy ?? resource?.created_by;

  if (!canAccessResource({ ownerId, memberIds, user })) {
    throw forbidden('Access denied for this workspace resource.');
  }
}
