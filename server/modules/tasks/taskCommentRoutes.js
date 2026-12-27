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

const fallbackCommentsStore = new Map();

function hasDatabasePool() {
  return Boolean(
    pool &&
      typeof pool.connect === 'function' &&
      typeof pool.query === 'function'
  );
}

function getCommentsMap(req) {
  if (req?.app?.locals?.taskComments instanceof Map) {
    return req.app.locals.taskComments;
  }
  return fallbackCommentsStore;
}

function mapCommentRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    taskId: row.task_id ?? row.taskId,
    workspaceId: row.workspace_id ?? row.workspaceId ?? null,
    authorId: row.author_id ?? row.authorId,
    authorName: row.author_name ?? row.authorName ?? '',
    authorAvatar: row.author_avatar ?? row.authorAvatar ?? '',
    body: row.body ?? '',
    createdAt: row.created_at ?? row.createdAt ?? null,
    updatedAt: row.updated_at ?? row.updatedAt ?? null,
  };
}

const createCommentCheck = validate(
  {
    body: (v) => text(4000)(v) && String(v).trim().length > 0,
  },
  ['body']
);

const patchCommentCheck = validate(
  {
    body: (v) => text(4000)(v) && String(v).trim().length > 0,
  },
  ['body']
);

function validateTaskId(req, res, next) {
  const taskId = String(req.params?.id || '').trim();
  if (!taskId || taskId.length > 120) {
    return fail(res, 400, 'Invalid task id');
  }
  return next();
}

function validateCommentId(req, res, next) {
  const commentId = String(req.params?.commentId || '').trim();
  if (!commentId || commentId.length > 120) {
    return fail(res, 400, 'Invalid comment id');
  }
  return next();
}

async function resolveAndVerifyTaskWorkspace(req, taskId) {
  if (!hasDatabasePool()) {
    return { ok: true, task: { id: taskId, workspace_id: req.workspaceId } };
  }

  try {
    const res = await pool.query(
      `SELECT t.id, t.title, t.assignee_id, p.workspace_id
       FROM tasks t
       LEFT JOIN projects p ON p.id = t.project_id
       WHERE t.id = $1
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
        `SELECT id, title, assignee_id FROM tasks WHERE id = $1 LIMIT 1`,
        [taskId]
      );
      if (!fallback.rows.length) {
        return { ok: false, status: 404, message: 'Task not found' };
      }
      return { ok: true, task: { ...fallback.rows[0], workspace_id: req.workspaceId } };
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
        const store = getCommentsMap(req);
        const list = Array.from(store.values())
          .filter(
            (c) =>
              c.taskId === taskId &&
              String(c.workspaceId || req.workspaceId) === String(req.workspaceId)
          )
          .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
        return ok(res, 'Task comments fetched', list);
      }

      const result = await pool.query(
        `SELECT c.id,
                c.task_id,
                c.author_id,
                c.body,
                c.created_at,
                c.updated_at,
                p.workspace_id,
                u.name AS author_name,
                u.avatar AS author_avatar
         FROM task_comments c
         LEFT JOIN tasks t ON t.id = c.task_id
         LEFT JOIN projects p ON p.id = t.project_id
         LEFT JOIN users u ON u.id = c.author_id
         WHERE c.task_id = $1
           AND (p.workspace_id::text = $2::text OR p.workspace_id IS NULL)
         ORDER BY c.created_at ASC`,
        [taskId, String(req.workspaceId)]
      );

      return ok(res, 'Task comments fetched', result.rows.map(mapCommentRow));
    } catch (err) {
      return fail(res, 500, err?.message || 'Failed to fetch task comments');
    }
  }
);

router.post(
  '/',
  requireWorkspacePermission('tasks:write'),
  validateTaskId,
  createCommentCheck,
  async (req, res) => {
    try {
      const taskId = String(req.params.id).trim();
      const authorId = getUserId(req.user);
      const body = String(req.body.body).trim();
      const commentId = randomUUID();
      const nowIso = new Date().toISOString();

      const taskCheck = await resolveAndVerifyTaskWorkspace(req, taskId);
      if (!taskCheck.ok) {
        return fail(res, taskCheck.status, taskCheck.message);
      }

      if (!hasDatabasePool()) {
        const store = getCommentsMap(req);
        const comment = {
          id: commentId,
          taskId,
          workspaceId: String(req.workspaceId),
          authorId,
          authorName: req.user?.name || req.user?.email || '',
          authorAvatar: req.user?.avatar || '',
          body,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        store.set(commentId, comment);
        return ok(res, 'Comment added', comment, 201);
      }

      const inserted = await pool.query(
        `INSERT INTO task_comments (id, task_id, author_id, body, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, task_id, author_id, body, created_at, updated_at`,
        [commentId, taskId, authorId, body, nowIso, nowIso]
      );

      const task = taskCheck.task;
      if (task.assignee_id && String(task.assignee_id) !== String(authorId)) {
        await pool
          .query(
            `INSERT INTO notifications (id, user_id, type, title, payload, is_read, created_at)
             VALUES ($1, $2, $3, $4, $5::jsonb, FALSE, $6)`,
            [
              randomUUID(),
              task.assignee_id,
              'task_comment',
              `New comment on "${task.title}"`,
              JSON.stringify({
                taskId,
                commentId,
                authorId,
                workspaceId: String(req.workspaceId),
              }),
              nowIso,
            ]
          )
          .catch(() => {});
      }

      const comment = mapCommentRow({
        ...inserted.rows[0],
        workspace_id: String(req.workspaceId),
        author_name: req.user?.name || req.user?.email || '',
        author_avatar: req.user?.avatar || '',
      });

      return ok(res, 'Comment added', comment, 201);
    } catch (err) {
      return fail(res, 500, err?.message || 'Failed to add comment');
    }
  }
);

router.patch(
  '/:commentId',
  requireWorkspacePermission('tasks:write'),
  validateTaskId,
  validateCommentId,
  patchCommentCheck,
  async (req, res) => {
    try {
      const taskId = String(req.params.id).trim();
      const commentId = String(req.params.commentId).trim();
      const body = String(req.body.body).trim();
      const nowIso = new Date().toISOString();
      const actorId = getUserId(req.user);

      const taskCheck = await resolveAndVerifyTaskWorkspace(req, taskId);
      if (!taskCheck.ok) {
        return fail(res, taskCheck.status, taskCheck.message);
      }

      if (!hasDatabasePool()) {
        const store = getCommentsMap(req);
        const existing = store.get(commentId);
        if (
          !existing ||
          existing.taskId !== taskId ||
          String(existing.workspaceId || req.workspaceId) !== String(req.workspaceId)
        ) {
          return fail(res, 404, 'Comment not found');
        }
        assertObjectAccess(
          { ownerId: existing.authorId },
          req.user,
          req.workspaceRole
        );

        const updated = { ...existing, body, updatedAt: nowIso };
        store.set(commentId, updated);
        return ok(res, 'Comment updated', updated);
      }

      const existingRes = await pool.query(
        `SELECT c.id, c.task_id, c.author_id, p.workspace_id
         FROM task_comments c
         LEFT JOIN tasks t ON t.id = c.task_id
         LEFT JOIN projects p ON p.id = t.project_id
         WHERE c.id = $1 AND c.task_id = $2
         LIMIT 1`,
        [commentId, taskId]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        return fail(res, 404, 'Comment not found');
      }
      if (
        existing.workspace_id &&
        String(existing.workspace_id) !== String(req.workspaceId)
      ) {
        return fail(res, 403, 'Comment does not belong to this workspace');
      }

      assertObjectAccess(
        { ownerId: existing.author_id },
        { ...req.user, id: actorId },
        req.workspaceRole
      );

      const updatedRes = await pool.query(
        `UPDATE task_comments
         SET body = $1, updated_at = $2
         WHERE id = $3 AND task_id = $4
         RETURNING id, task_id, author_id, body, created_at, updated_at`,
        [body, nowIso, commentId, taskId]
      );

      return ok(
        res,
        'Comment updated',
        mapCommentRow({ ...updatedRes.rows[0], workspace_id: String(req.workspaceId) })
      );
    } catch (err) {
      if (err?.statusCode === 403 || err?.status === 403) {
        return fail(res, 403, err.message || 'Forbidden');
      }
      return fail(res, 500, err?.message || 'Failed to update comment');
    }
  }
);

router.delete(
  '/:commentId',
  requireWorkspacePermission('tasks:write'),
  validateTaskId,
  validateCommentId,
  async (req, res) => {
    try {
      const taskId = String(req.params.id).trim();
      const commentId = String(req.params.commentId).trim();
      const actorId = getUserId(req.user);

      const taskCheck = await resolveAndVerifyTaskWorkspace(req, taskId);
      if (!taskCheck.ok) {
        return fail(res, taskCheck.status, taskCheck.message);
      }

      if (!hasDatabasePool()) {
        const store = getCommentsMap(req);
        const existing = store.get(commentId);
        if (
          !existing ||
          existing.taskId !== taskId ||
          String(existing.workspaceId || req.workspaceId) !== String(req.workspaceId)
        ) {
          return fail(res, 404, 'Comment not found');
        }
        assertObjectAccess(
          { ownerId: existing.authorId },
          req.user,
          req.workspaceRole
        );

        store.delete(commentId);
        return ok(res, 'Comment deleted', { id: commentId });
      }

      const existingRes = await pool.query(
        `SELECT c.id, c.author_id, p.workspace_id
         FROM task_comments c
         LEFT JOIN tasks t ON t.id = c.task_id
         LEFT JOIN projects p ON p.id = t.project_id
         WHERE c.id = $1 AND c.task_id = $2
         LIMIT 1`,
        [commentId, taskId]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        return fail(res, 404, 'Comment not found');
      }
      if (
        existing.workspace_id &&
        String(existing.workspace_id) !== String(req.workspaceId)
      ) {
        return fail(res, 403, 'Comment does not belong to this workspace');
      }

      assertObjectAccess(
        { ownerId: existing.author_id },
        { ...req.user, id: actorId },
        req.workspaceRole
      );

      await pool.query(`DELETE FROM task_comments WHERE id = $1 AND task_id = $2`, [
        commentId,
        taskId,
      ]);
      return ok(res, 'Comment deleted', { id: commentId });
    } catch (err) {
      if (err?.statusCode === 403 || err?.status === 403) {
        return fail(res, 403, err.message || 'Forbidden');
      }
      return fail(res, 500, err?.message || 'Failed to delete comment');
    }
  }
);

export default router;
