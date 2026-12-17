function normalizeValue(val) {
  return String(val || '').trim().toLowerCase();
}

export function isAdminUser(user) {
  return normalizeValue(user?.role) === 'admin';
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required. Please sign in first.',
    });
  }
  return next();
}

export function requireRole(...allowedRoles) {
  const normalizedAllowed = allowedRoles.map((r) => normalizeValue(r));

  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required. Please sign in first.',
      });
    }

    const userRole = normalizeValue(req.user.role || 'member');
    if (!normalizedAllowed.includes(userRole)) {
      return res.status(403).json({
        success: false,
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }

    return next();
  };
}

export function requireAdmin(req, res, next) {
  return requireRole('admin')(req, res, next);
}

export function itemBelongsToMember(item, user) {
  if (!item || !user) return false;
  if (isAdminUser(user)) return true;

  const userId = normalizeValue(user.id);
  const userEmail = normalizeValue(user.email);
  const userName = normalizeValue(user.name);
  const emailPrefix = normalizeValue(userEmail.split('@')[0]);

  const ownerCandidates = [
    item.userId,
    item.user_id,
    item.createdBy,
    item.created_by,
    item.ownerId,
    item.owner_id,
  ]
    .map(normalizeValue)
    .filter(Boolean);

  if (userId && ownerCandidates.includes(userId)) {
    return true;
  }

  const emailCandidates = [
    item.userEmail,
    item.user_email,
    item.email,
    item.assigneeEmail,
    item.assignee_email,
  ]
    .map(normalizeValue)
    .filter(Boolean);

  if (userEmail && emailCandidates.includes(userEmail)) {
    return true;
  }

  const labelCandidates = [
    item.assignee,
    item.lead,
    item.ownerName,
    item.owner_name,
    item.userName,
    item.user_name,
  ]
    .map(normalizeValue)
    .filter(Boolean);

  return labelCandidates.some(
    (label) =>
      (userName && label === userName) ||
      (userEmail && label === userEmail) ||
      (emailPrefix && label === emailPrefix)
  );
}

export function filterItemsForUser(items, user) {
  if (!Array.isArray(items)) return [];
  if (isAdminUser(user)) return items;
  return items.filter((item) => itemBelongsToMember(item, user));
}
