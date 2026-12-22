import { Router } from 'express';
import { recordSecurityEvent, securityStore } from '../services/securityStore.js';

const router = Router({ mergeParams: true });

function hasPermission(role, permission) {
  const perms = securityStore.permissions[role];
  if (!Array.isArray(perms)) return false;
  if (perms.includes('*')) return true;
  if (perms.includes(permission)) return true;
  const [resource] = permission.split('.');
  return perms.includes(`${resource}.*`);
}

// 55. Permissions - get matrix
router.get('/permissions/matrix', (req, res) => {
  return res.json({ roles: securityStore.permissions });
});

// 55. Permissions - update role permissions
router.put('/permissions/roles/:role', (req, res) => {
  const role = String(req.params.role || '').trim().toLowerCase();
  const permissions = Array.isArray(req.body?.permissions) ? req.body.permissions : null;

  if (!role || !permissions || permissions.some((p) => typeof p !== 'string' || !p.trim())) {
    return res.status(400).json({ error: 'Valid role and non-empty permissions array are required' });
  }

  securityStore.permissions[role] = [...new Set(permissions.map((p) => p.trim()))];
  recordSecurityEvent({
    severity: 'warning',
    category: 'rbac',
    message: `Updated permissions for role ${role}`,
    actor: String(req.body?.actor || 'admin'),
  });

  return res.json({ role, permissions: securityStore.permissions[role] });
});

// 55. Permissions - evaluate access check
router.post('/permissions/check', (req, res) => {
  const role = String(req.body?.role || '').trim().toLowerCase();
  const permission = String(req.body?.permission || '').trim();
  if (!role || !permission) {
    return res.status(400).json({ error: 'role and permission are required' });
  }

  return res.json({ role, permission, allowed: hasPermission(role, permission) });
});

export default router;
