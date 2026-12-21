import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const ALLOWED_PERMISSIONS = [
  'team.view',
  'team.manage',
  'workload.edit',
  'capacity.edit',
  'skills.assign',
  'availability.edit',
  'performance.view',
  'roles.manage',
];

const rolesStore = [];
const assignmentsStore = [];

function normalizeRoleKey(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function sanitizePermissions(list) {
  if (!Array.isArray(list)) return [];
  const allowedSet = new Set(ALLOWED_PERMISSIONS);
  const unique = new Set();
  for (const item of list) {
    const key = String(item || '').trim().toLowerCase();
    if (allowedSet.has(key)) unique.add(key);
  }
  return [...unique];
}

function attachAssignments(role) {
  const assignedUsers = assignmentsStore
    .filter((a) => a.workspaceId === role.workspaceId && a.roleId === role.id)
    .map((a) => a.userId);
  return {
    ...role,
    assignedUsers,
  };
}

router.get('/', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();

  const data = rolesStore
    .filter((r) => (!workspaceId ? true : r.workspaceId === workspaceId))
    .map(attachAssignments);

  return res.json({
    data,
    availablePermissions: ALLOWED_PERMISSIONS,
  });
});

router.post('/', requireAuth, (req, res) => {
  const createdBy = String(req.user?.id || 'anonymous').trim();
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();
  const name = String(req.body?.name || '').trim();
  const description = String(req.body?.description || '').trim();
  const roleKey = normalizeRoleKey(req.body?.roleKey || name);
  const permissions = sanitizePermissions(req.body?.permissions);

  if (!name || !roleKey) {
    return res.status(400).json({ error: 'name is required.' });
  }

  const duplicate = rolesStore.find(
    (r) => r.workspaceId === workspaceId && r.roleKey === roleKey
  );
  if (duplicate) {
    return res.status(409).json({ error: 'A role with this key already exists.' });
  }

  const now = new Date().toISOString();
  const record = {
    id: `role_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId,
    roleKey,
    name,
    description,
    permissions,
    isSystem: false,
    createdBy,
    createdAt: now,
    updatedAt: now,
  };

  rolesStore.push(record);
  return res.status(201).json({ data: attachAssignments(record) });
});

router.patch('/:roleId', requireAuth, (req, res) => {
  const roleId = String(req.params.roleId || '').trim();
  const role = rolesStore.find((r) => r.id === roleId);
  if (!role) {
    return res.status(404).json({ error: 'Custom role not found.' });
  }

  if (typeof req.body?.name === 'string' && req.body.name.trim()) {
    role.name = req.body.name.trim();
  }
  if (typeof req.body?.description === 'string') {
    role.description = req.body.description.trim();
  }
  if (Array.isArray(req.body?.permissions)) {
    role.permissions = sanitizePermissions(req.body.permissions);
  }

  role.updatedAt = new Date().toISOString();
  return res.json({ data: attachAssignments(role) });
});

router.post('/:roleId/assignments', requireAuth, (req, res) => {
  const roleId = String(req.params.roleId || '').trim();
  const role = rolesStore.find((r) => r.id === roleId);
  if (!role) {
    return res.status(404).json({ error: 'Custom role not found.' });
  }

  const userId = String(req.body?.userId || '').trim();
  if (!userId) {
    return res.status(400).json({ error: 'userId is required.' });
  }

  const exists = assignmentsStore.some(
    (a) => a.workspaceId === role.workspaceId && a.roleId === roleId && a.userId === userId
  );
  if (!exists) {
    assignmentsStore.push({
      workspaceId: role.workspaceId,
      roleId,
      userId,
      assignedBy: String(req.user?.id || 'anonymous').trim(),
      assignedAt: new Date().toISOString(),
    });
  }

  return res.status(201).json({ data: attachAssignments(role) });
});

router.delete('/:roleId', requireAuth, (req, res) => {
  const roleId = String(req.params.roleId || '').trim();
  const idx = rolesStore.findIndex((r) => r.id === roleId);
  if (idx === -1) {
    return res.status(404).json({ error: 'Custom role not found.' });
  }

  const [removed] = rolesStore.splice(idx, 1);
  for (let i = assignmentsStore.length - 1; i >= 0; i -= 1) {
    if (assignmentsStore[i].roleId === roleId) {
      assignmentsStore.splice(i, 1);
    }
  }
  return res.json({ data: removed });
});

export default router;
