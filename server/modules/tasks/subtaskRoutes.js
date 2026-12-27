import { Router } from 'express';
import { query } from '../../db.js';
import {
  getUserId,
  requireAuth,
  requireWorkspaceMember,
  requireWorkspacePermission,
} from '../../middleware/rbac.js';

const router = Router({ mergeParams: true });

const ALLOWED_STATUSES = ['Todo', 'In Progress', 'Completed'];
const subtaskStore = new Map();

function getStoreKey(workspaceId, parentTaskId) {
  return `${String(workspaceId)}::${String(parentTaskId)}`;
}

function getSubtasksForParent(workspaceId, parentTaskId) {
  const key = getStoreKey(workspaceId, parentTaskId);
  if (!subtaskStore.has(key)) {
    subtaskStore.set(key, []);
  }
  return subtaskStore.get(key);
}

function validateIds(req, res, next) {
  const parentTaskId = String(req.params?.taskId || '').trim();
  if (!parentTaskId || parentTaskId.length > 120) {
    return res.status(400).json({ error: 'Invalid parent task id.' });
  }
  if (req.params?.subtaskId !== undefined) {
    const subtaskId = String(req.params.subtaskId || '').trim();
    if (!subtaskId || subtaskId.length > 120) {
      return res.status(400).json({ error: 'Invalid subtask id.' });
    }
  }
  return next();
}

async function verifyParentTaskWorkspace(req, parentTaskId) {
  try {
    const res = await query(
      `SELECT t.id, p.workspace_id
       FROM tasks t
       LEFT JOIN projects p ON p.id = t.project_id
       WHERE t.id::text = $1::text
       LIMIT 1`,
      [String(parentTaskId)]
    );

    if (res.rowCount === 0) {
      return { ok: true, missingInDb: true };
    }

    const row = res.rows[0];
    if (row.workspace_id && String(row.workspace_id) !== String(req.workspaceId)) {
      return { ok: false, status: 403, error: 'Parent task does not belong to this workspace.' };
    }

    return { ok: true, missingInDb: false };
  } catch (err) {
    if (err?.code === '42P01' || err?.code === '42703') {
      return { ok: true, missingInDb: true };
    }
    throw err;
  }
}

router.use(requireAuth, requireWorkspaceMember({ minRole: 'viewer' }), validateIds);

router.get('/', requireWorkspacePermission('tasks:read'), async (req, res, next) => {
  try {
    const parentTaskId = String(req.params.taskId).trim();
    const parentCheck = await verifyParentTaskWorkspace(req, parentTaskId);
    if (!parentCheck.ok) {
      return res.status(parentCheck.status).json({ error: parentCheck.error });
    }

    const list = getSubtasksForParent(req.workspaceId, parentTaskId)
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder);

    return res.json({ workspaceId: req.workspaceId, data: list });
  } catch (err) {
    return next(err);
  }
});

router.post('/', requireWorkspacePermission('tasks:write'), async (req, res, next) => {
  try {
    const parentTaskId = String(req.params.taskId).trim();
    const title = String(req.body?.title || '').trim();
    const status = String(req.body?.status || 'Todo').trim();
    const depth = Math.min(5, Math.max(1, Number.parseInt(req.body?.depth ?? '1', 10) || 1));

    if (!title) {
      return res.status(400).json({ error: 'Parent task id and title are required.' });
    }
    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid subtask status.' });
    }

    const parentCheck = await verifyParentTaskWorkspace(req, parentTaskId);
    if (!parentCheck.ok) {
      return res.status(parentCheck.status).json({ error: parentCheck.error });
    }

    const list = getSubtasksForParent(req.workspaceId, parentTaskId);
    const nowIso = new Date().toISOString();
    const record = {
      id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      workspaceId: String(req.workspaceId),
      parentTaskId,
      createdBy: getUserId(req.user),
      title,
      status,
      depth,
      sortOrder: list.length,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    list.push(record);
    return res.status(201).json({ data: record });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:subtaskId', requireWorkspacePermission('tasks:write'), async (req, res, next) => {
  try {
    const parentTaskId = String(req.params.taskId).trim();
    const subtaskId = String(req.params.subtaskId).trim();

    const parentCheck = await verifyParentTaskWorkspace(req, parentTaskId);
    if (!parentCheck.ok) {
      return res.status(parentCheck.status).json({ error: parentCheck.error });
    }

    const list = getSubtasksForParent(req.workspaceId, parentTaskId);
    const target = list.find((s) => s.id === subtaskId);

    if (!target) {
      return res.status(404).json({ error: 'Subtask not found.' });
    }

    if (req.body?.title !== undefined) {
      const nextTitle = String(req.body.title).trim();
      if (!nextTitle) {
        return res.status(400).json({ error: 'Title cannot be empty.' });
      }
      target.title = nextTitle;
    }

    if (req.body?.status !== undefined) {
      const nextStatus = String(req.body.status).trim();
      if (!ALLOWED_STATUSES.includes(nextStatus)) {
        return res.status(400).json({ error: 'Invalid subtask status.' });
      }
      target.status = nextStatus;
    }

    if (req.body?.sortOrder !== undefined) {
      const nextOrder = Number.parseInt(req.body.sortOrder, 10);
      if (!Number.isNaN(nextOrder) && nextOrder >= 0) {
        target.sortOrder = nextOrder;
      }
    }

    target.updatedAt = new Date().toISOString();
    return res.json({ data: target });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:subtaskId', requireWorkspacePermission('tasks:delete'), async (req, res, next) => {
  try {
    const parentTaskId = String(req.params.taskId).trim();
    const subtaskId = String(req.params.subtaskId).trim();

    const parentCheck = await verifyParentTaskWorkspace(req, parentTaskId);
    if (!parentCheck.ok) {
      return res.status(parentCheck.status).json({ error: parentCheck.error });
    }

    const list = getSubtasksForParent(req.workspaceId, parentTaskId);
    const idx = list.findIndex((s) => s.id === subtaskId);

    if (idx === -1) {
      return res.status(404).json({ error: 'Subtask not found.' });
    }

    const [removed] = list.splice(idx, 1);
    return res.json({ data: removed });
  } catch (err) {
    return next(err);
  }
});

export default router;
