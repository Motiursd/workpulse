import { Router } from 'express';
import { query } from './db.js';
import {
  requireAuth,
  requireWorkspaceMember,
  requireWorkspacePermission,
} from './middleware/rbac.js';
import { ok, fail, validate, text } from './validation.js';

const router = Router();

function resolveWorkspaceId(req) {
  const headerWs = req.headers?.['x-workspace-id']
    ? String(req.headers['x-workspace-id']).trim()
    : '';
  const queryWs = req.query?.workspaceId
    ? String(req.query.workspaceId).trim()
    : '';
  const bodyWs = req.body?.workspaceId ?? req.body?.workspace_id ?? '';
  const bodyWsTrimmed = String(bodyWs || '').trim();

  if (req.workspaceId) {
    const verified = String(req.workspaceId).trim();
    if (
      (headerWs && headerWs !== verified) ||
      (queryWs && queryWs !== verified) ||
      (bodyWsTrimmed && bodyWsTrimmed !== verified)
    ) {
      return { conflict: true, workspaceId: null };
    }
    return { conflict: false, workspaceId: verified };
  }

  const candidates = [headerWs, queryWs, bodyWsTrimmed].filter(Boolean);
  const unique = new Set(candidates);
  if (unique.size > 1) {
    return { conflict: true, workspaceId: null };
  }

  const fallback =
    candidates[0] ||
    String(req.user?.workspaceId || req.user?.workspace_id || '').trim();

  return { conflict: false, workspaceId: fallback || null };
}

async function safeCount(sql, workspaceId) {
  try {
    const res = await query(sql, [workspaceId]);
    return { count: res.rows?.[0]?.total ?? 0, missingTable: false };
  } catch (err) {
    if (err?.code === '42P01') {
      return { count: 0, missingTable: true };
    }
    throw err;
  }
}

function normalizeOptionalText(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

router.use(requireAuth);

// GET /api/management/overview
router.get(
  '/overview',
  requireWorkspaceMember({ minRole: 'viewer' }),
  requireWorkspacePermission('projects:read'),
  async (req, res, next) => {
    try {
      const { conflict, workspaceId } = resolveWorkspaceId(req);
      if (conflict) {
        return fail(res, 403, 'Workspace ID mismatch across request sources');
      }
      if (!workspaceId) {
        return fail(res, 400, 'Workspace context is required');
      }

      const [projects, tasks, members] = await Promise.all([
        safeCount(
          `SELECT COUNT(*)::int AS total
           FROM projects
           WHERE workspace_id::text = $1::text`,
          workspaceId
        ),
        safeCount(
          `SELECT COUNT(*)::int AS total
           FROM tasks
           WHERE workspace_id::text = $1::text`,
          workspaceId
        ),
        safeCount(
          `SELECT COUNT(*)::int AS total
           FROM workspace_members
           WHERE workspace_id::text = $1::text
             AND COALESCE(status, 'active') IN ('active', 'Active')`,
          workspaceId
        ),
      ]);

      return ok(res, 'Workspace management overview', {
        workspaceId,
        projects: projects.count,
        tasks: tasks.count,
        members: members.count,
      });
    } catch (err) {
      return next(err);
    }
  }
);

// PATCH /api/management/workspace-settings
router.patch(
  '/workspace-settings',
  requireWorkspaceMember({ minRole: 'admin' }),
  requireWorkspacePermission('settings:manage'),
  validate(
    {
      name: text(120),
      description: text(500),
    },
    []
  ),
  async (req, res, next) => {
    try {
      const { conflict, workspaceId } = resolveWorkspaceId(req);
      if (conflict) {
        return fail(res, 403, 'Workspace ID mismatch across request sources');
      }
      if (!workspaceId) {
        return fail(res, 400, 'Workspace context is required');
      }

      const name = normalizeOptionalText(req.body?.name);
      const description = normalizeOptionalText(req.body?.description);

      let updated;
      try {
        updated = await query(
          `UPDATE workspaces
           SET name = COALESCE($2, name),
               description = COALESCE($3, description),
               updated_at = NOW()
           WHERE id::text = $1::text
           RETURNING id, name, description, updated_at`,
          [workspaceId, name, description]
        );
      } catch (err) {
        if (err?.code === '42703') {
          updated = await query(
            `UPDATE workspaces
             SET name = COALESCE($2, name),
                 description = COALESCE($3, description)
             WHERE id::text = $1::text
             RETURNING id, name, description`,
            [workspaceId, name, description]
          );
        } else {
          throw err;
        }
      }

      if (updated.rowCount === 0) {
        return fail(res, 404, 'Workspace not found');
      }

      return ok(res, 'Workspace settings updated', updated.rows[0]);
    } catch (err) {
      if (err?.code === '42P01') {
        return fail(res, 501, 'Workspaces table is not configured');
      }
      return next(err);
    }
  }
);

export default router;
