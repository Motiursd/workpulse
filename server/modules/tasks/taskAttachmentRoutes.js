import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { ok, fail, text, validate } from '../../management.js';
import { pool } from '../../db.js';
import {
  assertObjectAccess,
  getUserId,
  requireAuth,
  requireWorkspaceMember,
  requireWorkspacePermission,
} from '../../middleware/rbac.js';

const router = Router({ mergeParams: true });

const fallbackAttachmentsStore = new Map();

function hasDatabasePool() {
  return Boolean(
    pool &&
      typeof pool.connect === 'function' &&
      typeof pool.query === 'function'
  );
}

function getAttachmentsMap(req) {
  if (req?.app?.locals?.taskAttachments instanceof Map) {
    return req.app.locals.taskAttachments;
  }
  return fallbackAttachmentsStore;
}

function isSafeAttachmentUrl(rawUrl) {
  const val = String(rawUrl || '').trim();
  if (!val || val.length > 2048) return false;
  if (val.startsWith('/')) return true;
  if (!URL.canParse(val)) return false;
  const parsed = new URL(val);
  return parsed.protocol === 'https:' || parsed.protocol === 'http:';
}

function mapAttachmentRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    taskId: row.task_id ?? row.taskId,
    workspaceId: row.workspace_id ?? row.workspaceId ?? null,
    uploadedBy: row.uploaded_by ?? row.uploadedBy,
    uploaderName: row.uploader_name ?? row.uploaderName ?? '',
    fileName: row.file_name ?? row.fileName ?? '',
    fileUrl: row.file_url ?? row.fileUrl ?? '',
    mimeType: row.mime_type ?? row.mimeType ?? 'application/octet-stream',
    sizeBytes: Number(row.size_bytes ?? row.sizeBytes ?? 0) || 0,
    createdAt: row.created_at ?? row.createdAt ?? null,
  };
}

const createAttachmentCheck = validate(
  {
    fileName: (v) => text(255)(v) && String(v).trim().length > 0,
    fileUrl: (v) => isSafeAttachmentUrl(v),
    mimeType: text(128),
    sizeBytes: (v) =>
      v === undefined ||
      v === null ||
      (Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 500_000_000),
  },
  ['fileName', 'fileUrl']
);

function validateTaskId(req, res, next) {
  const taskId = String(req.params?.id || '').trim();
  if (!taskId || taskId.length > 120) {
    return fail(res, 400, 'Invalid task id');
  }
  return next();
}

function validateAttachmentId(req, res, next) {
  const attachmentId = String(req.params?.attachmentId || '').trim();
  if (!attachmentId || attachmentId.length > 120) {
    return fail(res, 400, 'Invalid attachment id');
  }
  return next();
}

async function resolveAndVerifyTaskWorkspace(req, taskId) {
  if (!hasDatabasePool()) {
    return { ok: true, task: { id: taskId, workspace_id: req.workspaceId } };
  }

  try {
    const res = await pool.query(
      `SELECT t.id, p.workspace_id
       FROM tasks t
       LEFT JOIN projects p ON p.id = t.project_id
       WHERE t.id::text = $1::text
       LIMIT 1`,
      [taskId]
    );
    if (!res.rows.length) {
      return { ok: false, status: 404, message: 'Task not found' };
    }

    const task = res.rows[0];
    if (task.workspace_id && String(task.workspace_id) !== String(req.workspaceId)) {
      return { ok: false, status: 403, message: 'Task does not belong to this workspace' };
    }

    return { ok: true, task };
  } catch (err) {
    if (err?.code === '42703') {
      const fallback = await pool.query(
        `SELECT id FROM tasks WHERE id::text = $1::text LIMIT 1`,
        [taskId]
      );
      if (!fallback.rows.length) {
        return { ok: false, status: 404, message: 'Task not found' };
      }
      return { ok: true, task: { id: fallback.rows[0].id, workspace_id: req.workspaceId } };
    }
    throw err;
  }
}

router.use(requireAuth, requireWorkspaceMember({ minRole: 'viewer' }));

router.get(
  '/',
  requireWorkspacePermission('tasks:read'),
  validateTaskId,
  async (req, res) => {
    try {
      const taskId = String(req.params.id).trim();
      const taskCheck = await resolveAndVerifyTaskWorkspace(req, taskId);
      if (!taskCheck.ok) {
        return fail(res, taskCheck.status, taskCheck.message);
      }

      if (!hasDatabasePool()) {
        const store = getAttachmentsMap(req);
        const list = Array.from(store.values())
          .filter(
            (a) =>
              a.taskId === taskId &&
              String(a.workspaceId || req.workspaceId) === String(req.workspaceId)
          )
          .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
        return ok(res, 'Task attachments fetched', list);
      }

      const result = await pool.query(
        `SELECT a.id,
                a.task_id,
                a.uploaded_by,
                a.file_name,
                a.file_url,
                a.mime_type,
                a.size_bytes,
                a.created_at,
                p.workspace_id,
                u.name AS uploader_name
         FROM task_attachments a
         LEFT JOIN tasks t ON t.id = a.task_id
         LEFT JOIN projects p ON p.id = t.project_id
         LEFT JOIN users u ON u.id = a.uploaded_by
         WHERE a.task_id::text = $1::text
           AND (p.workspace_id::text = $2::text OR p.workspace_id IS NULL)
         ORDER BY a.created_at DESC`,
        [taskId, String(req.workspaceId)]
      );

      return ok(res, 'Task attachments fetched', result.rows.map(mapAttachmentRow));
    } catch (err) {
      return fail(res, 500, err?.message || 'Failed to fetch task attachments');
    }
  }
);

router.post(
  '/',
  requireWorkspacePermission('tasks:write'),
  validateTaskId,
  createAttachmentCheck,
  async (req, res) => {
    try {
      const taskId = String(req.params.id).trim();
      const uploadedBy = getUserId(req.user);
      const fileName = String(req.body.fileName).trim();
      const fileUrl = String(req.body.fileUrl).trim();
      const mimeType = String(req.body.mimeType || 'application/octet-stream').trim();
      const sizeBytes = Math.max(0, Number.parseInt(req.body.sizeBytes ?? '0', 10) || 0);
      const attachmentId = randomUUID();
      const nowIso = new Date().toISOString();

      const taskCheck = await resolveAndVerifyTaskWorkspace(req, taskId);
      if (!taskCheck.ok) {
        return fail(res, taskCheck.status, taskCheck.message);
      }

      if (!hasDatabasePool()) {
        const store = getAttachmentsMap(req);
        const item = {
          id: attachmentId,
          taskId,
          workspaceId: String(req.workspaceId),
          uploadedBy,
          uploaderName: req.user?.name || req.user?.email || '',
          fileName,
          fileUrl,
          mimeType,
          sizeBytes,
          createdAt: nowIso,
        };
        store.set(attachmentId, item);
        return ok(res, 'Attachment added', item, 201);
      }

      const inserted = await pool.query(
        `INSERT INTO task_attachments (
           id, task_id, uploaded_by, file_name, file_url, mime_type, size_bytes, created_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, task_id, uploaded_by, file_name, file_url, mime_type, size_bytes, created_at`,
        [attachmentId, taskId, uploadedBy, fileName, fileUrl, mimeType, sizeBytes, nowIso]
      );

      const item = mapAttachmentRow({
        ...inserted.rows[0],
        workspace_id: String(req.workspaceId),
        uploader_name: req.user?.name || req.user?.email || '',
      });

      return ok(res, 'Attachment added', item, 201);
    } catch (err) {
      return fail(res, 500, err?.message || 'Failed to add attachment');
    }
  }
);

router.delete(
  '/:attachmentId',
  requireWorkspacePermission('tasks:delete'),
  validateTaskId,
  validateAttachmentId,
  async (req, res) => {
    try {
      const taskId = String(req.params.id).trim();
      const attachmentId = String(req.params.attachmentId).trim();
      const actorId = getUserId(req.user);

      const taskCheck = await resolveAndVerifyTaskWorkspace(req, taskId);
      if (!taskCheck.ok) {
        return fail(res, taskCheck.status, taskCheck.message);
      }

      if (!hasDatabasePool()) {
        const store = getAttachmentsMap(req);
        const existing = store.get(attachmentId);
        if (
          !existing ||
          existing.taskId !== taskId ||
          String(existing.workspaceId || req.workspaceId) !== String(req.workspaceId)
        ) {
          return fail(res, 404, 'Attachment not found');
        }
        assertObjectAccess(
          { ownerId: existing.uploadedBy },
          { ...req.user, id: actorId },
          req.workspaceRole
        );

        store.delete(attachmentId);
        return ok(res, 'Attachment deleted', { id: attachmentId });
      }

      const existingRes = await pool.query(
        `SELECT a.id, a.uploaded_by, p.workspace_id
         FROM task_attachments a
         LEFT JOIN tasks t ON t.id = a.task_id
         LEFT JOIN projects p ON p.id = t.project_id
         WHERE a.id::text = $1::text AND a.task_id::text = $2::text
         LIMIT 1`,
        [attachmentId, taskId]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        return fail(res, 404, 'Attachment not found');
      }
      if (
        existing.workspace_id &&
        String(existing.workspace_id) !== String(req.workspaceId)
      ) {
        return fail(res, 403, 'Attachment does not belong to this workspace');
      }

      assertObjectAccess(
        { ownerId: existing.uploaded_by },
        { ...req.user, id: actorId },
        req.workspaceRole
      );

      await pool.query(
        `DELETE FROM task_attachments WHERE id::text = $1::text AND task_id::text = $2::text`,
        [attachmentId, taskId]
      );
      return ok(res, 'Attachment deleted', { id: attachmentId });
    } catch (err) {
      if (err?.statusCode === 403 || err?.status === 403) {
        return fail(res, 403, err.message || 'Forbidden');
      }
      return fail(res, 500, err?.message || 'Failed to delete attachment');
    }
  }
);

export default router;
