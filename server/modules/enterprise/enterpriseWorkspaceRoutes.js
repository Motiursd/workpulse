import { Router } from 'express';
import { query } from '../../db.js';
import {
  getUserId,
  normalizeRole,
  requireAuth,
  requireWorkspaceMember,
  requireWorkspacePermission,
} from '../../middleware/rbac.js';

const router = Router({ mergeParams: true });

const defaultWorkspaces = [
  { id: 1, name: 'WorkPulse HQ', slug: 'workpulse-hq', plan: 'enterprise', isDefault: true },
];
const activeWorkspaceByUser = new Map();
const extraWorkspacesByUser = new Map();
let nextWorkspaceId = 2;

function getUserWorkspaces(userId) {
  const key = String(userId);
  const extras = extraWorkspacesByUser.get(key) || [];
  return [...defaultWorkspaces, ...extras];
}

function getActiveWorkspaceId(userId, fallbackId = 1) {
  const key = String(userId);
  if (activeWorkspaceByUser.has(key)) {
    return activeWorkspaceByUser.get(key);
  }
  return Number(fallbackId) || 1;
}

async function verifyDbWorkspaceMembership(workspaceId, userId, email) {
  try {
    const res = await query(
      `SELECT workspace_id, role
       FROM workspace_members
       WHERE workspace_id::text = $1::text
         AND (
           ($2::text IS NOT NULL AND user_id::text = $2::text)
           OR ($3::text IS NOT NULL AND LOWER(email) = $3::text)
         )
         AND COALESCE(status, 'active') IN ('active', 'Active')
       LIMIT 1`,
      [String(workspaceId), userId ? String(userId) : null, email || null]
    );
    return res.rowCount > 0 ? res.rows[0] : null;
  } catch (err) {
    if (err?.code === '42P01' || err?.code === '42703') {
      return null;
    }
    throw err;
  }
}

router.use(requireAuth);

// 44. Multi-Workspace Support - list & active workspace
router.get('/workspaces', async (req, res, next) => {
  try {
    const userId = getUserId(req.user);
    const workspaces = getUserWorkspaces(userId);
    const activeWorkspaceId = getActiveWorkspaceId(
      userId,
      req.headers?.['x-workspace-id'] || req.user?.workspaceId || req.user?.workspace_id || 1
    );

    return res.json({ activeWorkspaceId, workspaces });
  } catch (err) {
    return next(err);
  }
});

// 44. Multi-Workspace Support - create workspace
router.post('/workspaces', async (req, res, next) => {
  try {
    const name = String(req.body?.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'Workspace name is required' });
    }

    const userId = getUserId(req.user);
    const key = String(userId);
    const currentExtras = extraWorkspacesByUser.get(key) || [];
    const id = nextWorkspaceId++;

    const slug =
      String(req.body?.slug || name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `workspace-${id}`;

    const workspace = {
      id,
      ownerId: userId,
      name,
      slug,
      plan: String(req.body?.plan || 'pro'),
      isDefault: false,
    };

    extraWorkspacesByUser.set(key, [...currentExtras, workspace]);
    activeWorkspaceByUser.set(key, id);

    return res.status(201).json({ workspace, activeWorkspaceId: id });
  } catch (err) {
    return next(err);
  }
});

// 44. Multi-Workspace Support - switch active workspace
router.post(
  '/workspaces/:id/switch',
  requireWorkspaceMember({ minRole: 'viewer' }),
  requireWorkspacePermission('projects:read'),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid workspace id' });
      }

      const userId = getUserId(req.user);
      const email = String(req.user?.email || '').trim().toLowerCase() || null;
      const workspaces = getUserWorkspaces(userId);
      let found = workspaces.find((w) => Number(w.id) === id);

      const dbMember = await verifyDbWorkspaceMembership(id, userId, email);
      if (!found && !dbMember) {
        return res.status(404).json({ error: 'Workspace not found or access denied' });
      }

      if (!found && dbMember) {
        found = {
          id,
          name: `Workspace ${id}`,
          slug: `workspace-${id}`,
          plan: 'enterprise',
          isDefault: false,
          role: normalizeRole(dbMember.role),
        };
      }

      activeWorkspaceByUser.set(String(userId), id);
      return res.json({
        activeWorkspaceId: id,
        workspaceRole: req.workspaceRole,
        workspace: found,
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
