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
const fallbackPreferencesStore = new Map();

const DEFAULT_PREFERENCES = {
  task_assigned: true,
  task_status: true,
  project_updates: true,
  mentions: true,
  system: true,
};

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
  if (!itemWs) return false;
  return String(itemWs) === String(workspaceId);
}

function mapNotificationRow(row) {
  if (!row) return null;
  const payload = parsePayload(row.payload);
  return {
    id: row.id,
    userId: row.user_id ?? row.userId,
    workspaceId:
      row.workspace_id ?? payload.workspaceId ?? payload.workspace_id ?? null,
    type: row.type ?? 'general',
    title: row.title ?? '',
    payload,
    isRead: Boolean(row.is_read ?? row.isRead ?? false),
    isArchived: Boolean(row.is_archived ?? row.isArchived ?? false),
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

function normalizePreferences(raw) {
  const parsed = parsePayload(raw);
  return {
    task_assigned:
      parsed.task_assigned === undefined ? DEFAULT_PREFERENCES.task_assigned : Boolean(parsed.task_assigned),
    task_status:
      parsed.task_status === undefined ? DEFAULT_PREFERENCES.task_status : Boolean(parsed.task_status),
    project_updates:
      parsed.project_updates === undefined ? DEFAULT_PREFERENCES.project_updates : Boolean(parsed.project_updates),
    mentions:
      parsed.mentions === undefined ? DEFAULT_PREFERENCES.mentions : Boolean(parsed.mentions),
    system:
      parsed.system === undefined ? DEFAULT_PREFERENCES.system : Boolean(parsed.system),
  };
}

router.use(requireAuth, optionalWorkspaceGuard);

// GET /api/notifications?filter=all|unread|archived&limit=50
router.get('/', async (req, res) => {
  try {
    const userId = getUserId(req.user);
    if (!userId) return fail(res, 401, 'Authentication required');

    const workspaceId = req.workspaceId || getRequestedWorkspaceId(req);
    const rawFilter = String(req.query?.filter || '').toLowerCase();
    const unreadOnly =
      rawFilter === 'unread' ||
      String(req.query?.unread ?? '').toLowerCase() === 'true';
    const archivedOnly = rawFilter === 'archived';
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query?.limit ?? '50', 10) || 50)
    );

    if (!hasDatabasePool()) {
      const store = getNotificationsMap(req);
      const allForUser = Array.from(store.values())
        .filter(
          (n) =>
            String(n.userId) === String(userId) &&
            matchesWorkspaceFilter(n, workspaceId)
        )
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

      const unreadCount = allForUser.filter((n) => !n.isRead && !n.isArchived).length;
      const filtered = allForUser.filter((n) => {
        if (archivedOnly) return Boolean(n.isArchived);
        if (unreadOnly) return !n.isRead && !n.isArchived;
        return !n.isArchived;
      });

      return ok(res, 'Notifications fetched', {
        items: filtered.slice(0, limit),
        unreadCount,
        workspaceId,
      });
    }

    const params = [String(userId)];
    const whereParts = [`user_id::text = $1::text`];

    if (workspaceId) {
      params.push(String(workspaceId));
      const idx = params.length;
      whereParts.push(
        `COALESCE(workspace_id::text, payload->>'workspaceId', payload->>'workspace_id') = $${idx}`
      );
    }

    const countWhere = [...whereParts, `is_archived = FALSE`, `is_read = FALSE`];
    const listWhere = [...whereParts];

    if (archivedOnly) {
      listWhere.push(`is_archived = TRUE`);
    } else if (unreadOnly) {
      listWhere.push(`is_archived = FALSE`, `is_read = FALSE`);
    } else {
      listWhere.push(`is_archived = FALSE`);
    }

    const listParams = [...params, limit];
    const limitIdx = listParams.length;

    const [itemsRes, countRes] = await Promise.all([
      pool.query(
        `SELECT id, user_id, workspace_id, type, title, payload, is_read, is_archived, created_at
         FROM notifications
         WHERE ${listWhere.join(' AND ')}
         ORDER BY created_at DESC
         LIMIT $${limitIdx}`,
        listParams
      ),
      pool.query(
        `SELECT COUNT(*)::int AS unread_count
         FROM notifications
         WHERE ${countWhere.join(' AND ')}`,
        params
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

router.get('/preferences', async (req, res) => {
  try {
    const userId = getUserId(req.user);
    if (!userId) return fail(res, 401, 'Authentication required');

    const workspaceId = req.workspaceId || getRequestedWorkspaceId(req) || 'global';
    const key = `${userId}:${workspaceId}`;

    if (!hasDatabasePool()) {
      const prefs = normalizePreferences(fallbackPreferencesStore.get(key));
      return ok(res, 'Preferences fetched', { workspaceId, preferences: prefs });
    }

    const result = await pool.query(
      `SELECT preferences
       FROM notification_preferences
       WHERE user_id::text = $1::text AND workspace_id = $2
       LIMIT 1`,
      [String(userId), workspaceId]
    );

    const prefs = normalizePreferences(result.rows[0]?.preferences);
    return ok(res, 'Preferences fetched', { workspaceId, preferences: prefs });
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to load notification preferences');
  }
});

router.put('/preferences', async (req, res) => {
  try {
    const userId = getUserId(req.user);
    if (!userId) return fail(res, 401, 'Authentication required');

    const workspaceId = req.workspaceId || getRequestedWorkspaceId(req) || 'global';
    const nextPrefs = normalizePreferences(req.body?.preferences ?? req.body);
    const key = `${userId}:${workspaceId}`;

    if (!hasDatabasePool()) {
      fallbackPreferencesStore.set(key, nextPrefs);
      return ok(res, 'Preferences updated', { workspaceId, preferences: nextPrefs });
    }

    await pool.query(
      `INSERT INTO notification_preferences (user_id, workspace_id, preferences, updated_at)
       VALUES ($1, $2, $3::jsonb, NOW())
       ON CONFLICT (user_id, workspace_id)
       DO UPDATE SET preferences = EXCLUDED.preferences, updated_at = NOW()`,
      [String(userId), workspaceId, JSON.stringify(nextPrefs)]
    );

    return ok(res, 'Preferences updated', { workspaceId, preferences: nextPrefs });
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to update notification preferences');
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
        if (
          String(n.userId) === String(userId) &&
          !n.isRead &&
          !n.isArchived &&
          matchesWorkspaceFilter(n, workspaceId)
        ) {
          store.set(id, { ...n, isRead: true });
          updated += 1;
        }
      }
      return ok(res, 'All notifications marked as read', { updated, workspaceId });
    }

    const params = [String(userId)];
    let wsFilterSql = '';
    if (workspaceId) {
      params.push(String(workspaceId));
      wsFilterSql = ` AND COALESCE(workspace_id::text, payload->>'workspaceId', payload->>'workspace_id') = $2`;
    }

    const result = await pool.query(
      `UPDATE notifications
       SET is_read = TRUE
       WHERE user_id::text = $1::text
         AND is_archived = FALSE
         AND is_read = FALSE${wsFilterSql}`,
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
      if (
        !existing ||
        String(existing.userId) !== String(userId) ||
        !matchesWorkspaceFilter(existing, workspaceId)
      ) {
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
       RETURNING id, user_id, workspace_id, type, title, payload, is_read, is_archived, created_at`,
      [isRead, id, String(userId)]
    );

    if (!result.rows.length) {
      return fail(res, 404, 'Notification not found');
    }

    const mapped = mapNotificationRow(result.rows[0]);
    if (
      workspaceId &&
      mapped.workspaceId &&
      String(mapped.workspaceId) !== String(workspaceId)
    ) {
      return fail(res, 403, 'Notification does not belong to this workspace');
    }

    return ok(res, 'Notification updated', mapped);
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to update notification');
  }
});

router.patch('/:id/archive', validateNotificationId, async (req, res) => {
  try {
    const userId = getUserId(req.user);
    if (!userId) return fail(res, 401, 'Authentication required');

    const workspaceId = req.workspaceId || getRequestedWorkspaceId(req);
    const id = String(req.params.id).trim();
    const isArchived =
      req.body?.isArchived === undefined ? true : Boolean(req.body.isArchived);

    if (!hasDatabasePool()) {
      const store = getNotificationsMap(req);
      const existing = store.get(id);
      if (
        !existing ||
        String(existing.userId) !== String(userId) ||
        !matchesWorkspaceFilter(existing, workspaceId)
      ) {
        return fail(res, 404, 'Notification not found');
      }
      const updated = { ...existing, isArchived };
      store.set(id, updated);
      return ok(res, 'Notification archive state updated', updated);
    }

    const result = await pool.query(
      `UPDATE notifications
       SET is_archived = $1
       WHERE id::text = $2::text AND user_id::text = $3::text
       RETURNING id, user_id, workspace_id, type, title, payload, is_read, is_archived, created_at`,
      [isArchived, id, String(userId)]
    );

    if (!result.rows.length) {
      return fail(res, 404, 'Notification not found');
    }

    const mapped = mapNotificationRow(result.rows[0]);
    if (
      workspaceId &&
      mapped.workspaceId &&
      String(mapped.workspaceId) !== String(workspaceId)
    ) {
      return fail(res, 403, 'Notification does not belong to this workspace');
    }

    return ok(res, 'Notification archive state updated', mapped);
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to archive notification');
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
      if (
        !existing ||
        String(existing.userId) !== String(userId) ||
        !matchesWorkspaceFilter(existing, workspaceId)
      ) {
        return fail(res, 404, 'Notification not found');
      }
      store.delete(id);
      return ok(res, 'Notification deleted', { id });
    }

    if (workspaceId) {
      const existingRes = await pool.query(
        `SELECT id, workspace_id, payload
         FROM notifications
         WHERE id::text = $1::text AND user_id::text = $2::text
         LIMIT 1`,
        [id, String(userId)]
      );
      if (!existingRes.rows.length) {
        return fail(res, 404, 'Notification not found');
      }
      const row = existingRes.rows[0];
      const existingPayload = parsePayload(row.payload);
      const existingWs =
        row.workspace_id ??
        existingPayload.workspaceId ??
        existingPayload.workspace_id ??
        null;
      if (existingWs && String(existingWs) !== String(workspaceId)) {
        return fail(res, 403, 'Notification does not belong to this workspace');
      }
    }

    const result = await pool.query(
      `DELETE FROM notifications WHERE id::text = $1::text AND user_id::text = $2::text RETURNING id`,
      [id, String(userId)]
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
    isArchived: false,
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
    `INSERT INTO notifications (id, user_id, workspace_id, type, title, payload, is_read, is_archived, created_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, FALSE, FALSE, $7)`,
    [
      id,
      item.userId,
      item.workspaceId,
      item.type,
      item.title,
      JSON.stringify(item.payload),
      nowIso,
    ]
  );

  return item;
}

export default router;
