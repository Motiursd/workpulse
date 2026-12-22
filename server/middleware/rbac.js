import { forbidden, unauthorized } from '../errors.js';

export function requireAuth(req, _res, next) {
  if (!req.user) {
    return next(unauthorized('Authentication required.'));
  }
  return next();
}

export function requireRole(...allowedRoles) {
  const normalized = allowedRoles.map((r) => String(r).toLowerCase());
  return (req, _res, next) => {
    if (!req.user) {
      return next(unauthorized('Authentication required.'));
    }
    const userRole = String(req.user.role || 'member').toLowerCase();
    if (!normalized.includes(userRole)) {
      return next(forbidden('You do not have permission for this action.'));
    }
    return next();
  };
}

export function requireAdmin(req, _res, next) {
  if (!req.user) {
    return next(unauthorized('Authentication required.'));
  }
  const userRole = String(req.user.role || 'member').toLowerCase();
  if (userRole !== 'admin') {
    return next(forbidden('Admin access required.'));
  }
  return next();
}

/**
 * Object-Level Authorization:
 * Admin সবসময় পাবে; বাকিরা ownerId বা workspace member তালিকায় থাকতে হবে।
 */
export function canAccessResource({ ownerId, memberIds = [], user }) {
  if (!user) return false;
  if (String(user.role || '').toLowerCase() === 'admin') return true;
  if (ownerId && String(ownerId) === String(user.id)) return true;
  return memberIds.some((id) => String(id) === String(user.id));
}

export function filterItemsForUser(items = [], user) {
  if (!Array.isArray(items) || !user) return [];
  if (String(user.role || '').toLowerCase() === 'admin') return items;
  return items.filter((item) =>
    canAccessResource({
      ownerId: item?.ownerId ?? item?.owner_id ?? item?.createdBy,
      memberIds: Array.isArray(item?.memberIds) ? item.memberIds : [],
      user,
    })
  );
}

export function assertObjectAccess(resource, user) {
  const memberIds = Array.isArray(resource?.memberIds) ? resource.memberIds : [];
  const ownerId = resource?.ownerId ?? resource?.owner_id ?? resource?.createdBy;
  if (!canAccessResource({ ownerId, memberIds, user })) {
    throw forbidden('Access denied for this workspace resource.');
  }
}
