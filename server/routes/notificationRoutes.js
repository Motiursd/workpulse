import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { ok, fail } from '../management.js';
import { pool } from '../db.js';
import {
  getUserId,
  requireAuth,
  requireWorkspaceMember,
} from '../middleware/rbac.js';

const router = Router();

const fallbackNotificationsStore = new Map();

function hasDatabasePool() {
  return Boolean(
    pool &&
      typeof pool.connect === 'function' &&
      typeof pool.query === 'function'
  );
}

function getNotificationsMap(req) {
  if (req?.app?.locals?.notifications instanceof Map) {
    return req.app.locals.notifications;
  }
  return fallbackNotificationsStore;
}

function parsePayload(raw) {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(String(raw));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function getRequestedWorkspaceId(req) {
  const headerWs = req.headers?.['x-workspace-id'];
  const queryWs = req.query?.workspaceId;
  const candidate = headerWs ?? queryWs ?? null;
  const trimmed = candidate ? String(candidate).trim() : '';
  return trimmed || null;
}

function matchesWorkspaceFilter(item, workspaceId) {
  if (!workspaceId) return true;
  const itemWs =
    item?.workspaceId ??
    item?.workspace_id ??
    item?.payload?.workspaceId ??
    item?.payload?.workspace_id ??
    null;
  if (!itemWs) return true;
  return String(itemWs) === String(workspaceId);
}

function mapNotificationRow(row) {
  if (!row) return null;
  const payload = parsePayload(row.payload);
  return {
    id: row.id,
    userId: row.user_id ?? row.userId,
    workspaceId: row.workspace_id ?? payload.workspaceId ?? payload.workspace_id ?? null,
    type: row.type ?? 'general',
    title: row.title ?? '',
    payload,
    isRead: Boolean(row.is_read ?? row.isRead ?? false),
    createdAt: row.created_at ?? row.createdAt ?? null,
  };
}

function validateNotificationId(req, res, next) {
  const id = String(req.params?.id || '').trim();
  if (!id || id.length > 120) {
    return fail(res, 400, 'Invalid notification id');
  }
  return next();
}

function optionalWorkspaceGuard(req, res, next) {
  const ws = getRequestedWorkspaceId(req);
  if (!ws) return next();
  return requireWorkspaceMember({ minRole: 'viewer' })(req, res, next);
}

router.use(requireAuth, optionalWorkspaceGuard);

router.get('/', async (req, res) => {
  try {
    const userId = getUserId(req.user);
    if (!userId) return fail(res, 401, 'Authentication required');

    const workspaceId = req.workspaceId || getRequestedWorkspaceId(req);
    const unreadOnly = String(req.query?.unread ?? '').toLowerCase() === 'true';
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query?.limit ?? '50', 10) || 50)
    );

    if (!hasDatabasePool()) {
      const store = getNotificationsMap(req);
      const allForUser = Array.from(store.values())
        .filter((n) => String(n.userId) === userId && matchesWorkspaceFilter(n, workspaceId))
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      const unreadCount = allForUser.filter((n) => !n.isRead).length;
      const items = (unreadOnly ? allForUser.filter((n) => !n.isRead) : allForUser).slice(
        0,
        limit
      );
      return ok(res, 'Notifications fetched', { items, unreadCount, workspaceId });
    }

    const params = [userId];
    const whereParts = [`user_id::text = $1::text`];

    if (unreadOnly) {
      whereParts.push(`is_read = FALSE`);
    }
    if (workspaceId) {
      params.push(String(workspaceId));
      const wsIdx = params.length;
      whereParts.push(
        `(COALESCE(payload->>'workspaceId', payload->>'workspace_id') = $${wsIdx} OR COALESCE(payload->>'workspaceId', payload->>'workspace_id') IS NULL)`
      );
    }

    params.push(limit);
    const limitIdx = params.length;

    const countParams = [userId];
    const countParts = [`user_id::text = $1::text`, `is_read = FALSE`];
    if (workspaceId) {
      countParams.push(String(workspaceId));
      countParts.push(
        `(COALESCE(payload->>'workspaceId', payload->>'workspace_id') = $2 OR COALESCE(payload->>'workspaceId', payload->>'workspace_id') IS NULL)`
      );
    }

    const [itemsRes, countRes] = await Promise.all([
      pool.query(
        `SELECT id, user_id, type, title, payload, is_read, created_at
         FROM notifications
         WHERE ${whereParts.join(' AND ')}
         ORDER BY created_at DESC
         LIMIT $${limitIdx}`,
        params
      ),
      pool.query(
        `SELECT COUNT(*)::int AS unread_count
         FROM notifications
         WHERE ${countParts.join(' AND ')}`,
        countParams
      ),
    ]);

    return ok(res, 'Notifications fetched', {
      items: itemsRes.rows.map(mapNotificationRow),
      unreadCount: countRes.rows[0]?.unread_count ?? 0,
      workspaceId,
    });
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to fetch notifications');
  }
});

router.patch('/read-all', async (req, res) => {
  try {
    const userId = getUserId(req.user);
    if (!userId) return fail(res, 401, 'Authentication required');

    const workspaceId = req.workspaceId || getRequestedWorkspaceId(req);

    if (!hasDatabasePool()) {
      const store = getNotificationsMap(req);
      let updated = 0;
      for (const [id, n] of store.entries()) {
        if (String(n.userId) === userId && !n.isRead && matchesWorkspaceFilter(n, workspaceId)) {
          store.set(id, { ...n, isRead: true });
          updated += 1;
        }
      }
      return ok(res, 'All notifications marked as read', { updated, workspaceId });
    }

    const params = [userId];
    let wsFilterSql = '';
    if (workspaceId) {
      params.push(String(workspaceId));
      wsFilterSql = ` AND (COALESCE(payload->>'workspaceId', payload->>'workspace_id') = $2 OR COALESCE(payload->>'workspaceId', payload->>'workspace_id') IS NULL)`;
    }

    const result = await pool.query(
      `UPDATE notifications
       SET is_read = TRUE
       WHERE user_id::text = $1::text AND is_read = FALSE${wsFilterSql}`,
      params
    );

    return ok(res, 'All notifications marked as read', {
      updated: result.rowCount ?? 0,
      workspaceId,
    });
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to update notifications');
  }
});

router.patch('/:id/read', validateNotificationId, async (req, res) => {
  try {
    const userId = getUserId(req.user);
    if (!userId) return fail(res, 401, 'Authentication required');

    const workspaceId = req.workspaceId || getRequestedWorkspaceId(req);
    const id = String(req.params.id).trim();
    const isRead = req.body?.isRead === undefined ? true : Boolean(req.body.isRead);

    if (!hasDatabasePool()) {
      const store = getNotificationsMap(req);
      const existing = store.get(id);
      if (!existing || String(existing.userId) !== userId || !matchesWorkspaceFilter(existing, workspaceId)) {
        return fail(res, 404, 'Notification not found');
      }
      const updated = { ...existing, isRead };
      store.set(id, updated);
      return ok(res, 'Notification updated', updated);
    }

    const result = await pool.query(
      `UPDATE notifications
       SET is_read = $1
       WHERE id::text = $2::text AND user_id::text = $3::text
       RETURNING id, user_id, type, title, payload, is_read, created_at`,
      [isRead, id, userId]
    );

    if (!result.rows.length) {
      return fail(res, 404, 'Notification not found');
    }

    const mapped = mapNotificationRow(result.rows[0]);
    if (workspaceId && mapped.workspaceId && String(mapped.workspaceId) !== String(workspaceId)) {
      return fail(res, 403, 'Notification does not belong to this workspace');
    }

    return ok(res, 'Notification updated', mapped);
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to update notification');
  }
});

router.delete('/:id', validateNotificationId, async (req, res) => {
  try {
    const userId = getUserId(req.user);
    if (!userId) return fail(res, 401, 'Authentication required');

    const workspaceId = req.workspaceId || getRequestedWorkspaceId(req);
    const id = String(req.params.id).trim();

    if (!hasDatabasePool()) {
      const store = getNotificationsMap(req);
      const existing = store.get(id);
      if (!existing || String(existing.userId) !== userId || !matchesWorkspaceFilter(existing, workspaceId)) {
        return fail(res, 404, 'Notification not found');
      }
      store.delete(id);
      return ok(res, 'Notification deleted', { id });
    }

    if (workspaceId) {
      const existingRes = await pool.query(
        `SELECT id, payload
         FROM notifications
         WHERE id::text = $1::text AND user_id::text = $2::text
         LIMIT 1`,
        [id, userId]
      );
      if (!existingRes.rows.length) {
        return fail(res, 404, 'Notification not found');
      }
      const existingPayload = parsePayload(existingRes.rows[0].payload);
      const existingWs = existingPayload.workspaceId ?? existingPayload.workspace_id ?? null;
      if (existingWs && String(existingWs) !== String(workspaceId)) {
        return fail(res, 403, 'Notification does not belong to this workspace');
      }
    }

    const result = await pool.query(
      `DELETE FROM notifications WHERE id::text = $1::text AND user_id::text = $2::text RETURNING id`,
      [id, userId]
    );

    if (!result.rowCount) {
      return fail(res, 404, 'Notification not found');
    }

    return ok(res, 'Notification deleted', { id });
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to delete notification');
  }
});

export async function pushNotification({
  userId,
  workspaceId = null,
  type = 'system',
  title = '',
  payload = {},
  app = null,
}) {
  if (!userId || !title) return null;
  const id = randomUUID();
  const nowIso = new Date().toISOString();
  const normalizedPayload =
    payload && typeof payload === 'object'
      ? {
          ...payload,
          ...(workspaceId ? { workspaceId: String(workspaceId) } : {}),
        }
      : workspaceId
        ? { workspaceId: String(workspaceId) }
        : {};

  const item = {
    id,
    userId: String(userId),
    workspaceId: workspaceId ? String(workspaceId) : null,
    type: String(type),
    title: String(title),
    payload: normalizedPayload,
    isRead: false,
    createdAt: nowIso,
  };

  if (!hasDatabasePool()) {
    const store =
      app?.locals?.notifications instanceof Map
        ? app.locals.notifications
        : fallbackNotificationsStore;
    store.set(id, item);
    return item;
  }

  await pool.query(
    `INSERT INTO notifications (id, user_id, type, title, payload, is_read, created_at)
     VALUES ($1, $2, $3, $4, $5::jsonb, FALSE, $6)`,
    [id, item.userId, item.type, item.title, JSON.stringify(item.payload), nowIso]
  );

  return item;
}

export default router;
