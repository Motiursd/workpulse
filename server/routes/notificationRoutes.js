import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { ok, fail } from '../management.js';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/rbac.js';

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

function mapNotificationRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id ?? row.userId,
    type: row.type ?? 'general',
    title: row.title ?? '',
    payload: parsePayload(row.payload),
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

router.get('/', requireAuth, async (req, res) => {
  try {
    const userId = String(req.user?.id || '').trim();
    const unreadOnly = String(req.query?.unread ?? '').toLowerCase() === 'true';
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query?.limit ?? '50', 10) || 50)
    );

    if (!hasDatabasePool()) {
      const store = getNotificationsMap(req);
      const allForUser = Array.from(store.values())
        .filter((n) => n.userId === userId)
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      const unreadCount = allForUser.filter((n) => !n.isRead).length;
      const items = (unreadOnly ? allForUser.filter((n) => !n.isRead) : allForUser).slice(
        0,
        limit
      );
      return ok(res, 'Notifications fetched', { items, unreadCount });
    }

    const whereSql = unreadOnly
      ? `WHERE user_id = $1 AND is_read = FALSE`
      : `WHERE user_id = $1`;

    const [itemsRes, countRes] = await Promise.all([
      pool.query(
        `SELECT id, user_id, type, title, payload, is_read, created_at
         FROM notifications
         ${whereSql}
         ORDER BY created_at DESC
         LIMIT $2`,
        [userId, limit]
      ),
      pool.query(
        `SELECT COUNT(*)::int AS unread_count
         FROM notifications
         WHERE user_id = $1 AND is_read = FALSE`,
        [userId]
      ),
    ]);

    return ok(res, 'Notifications fetched', {
      items: itemsRes.rows.map(mapNotificationRow),
      unreadCount: countRes.rows[0]?.unread_count ?? 0,
    });
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to fetch notifications');
  }
});

router.patch('/read-all', requireAuth, async (req, res) => {
  try {
    const userId = String(req.user?.id || '').trim();

    if (!hasDatabasePool()) {
      const store = getNotificationsMap(req);
      let updated = 0;
      for (const [id, n] of store.entries()) {
        if (n.userId === userId && !n.isRead) {
          store.set(id, { ...n, isRead: true });
          updated += 1;
        }
      }
      return ok(res, 'All notifications marked as read', { updated });
    }

    const result = await pool.query(
      `UPDATE notifications
       SET is_read = TRUE
       WHERE user_id = $1 AND is_read = FALSE`,
      [userId]
    );

    return ok(res, 'All notifications marked as read', {
      updated: result.rowCount ?? 0,
    });
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to update notifications');
  }
});

router.patch('/:id/read', requireAuth, validateNotificationId, async (req, res) => {
  try {
    const userId = String(req.user?.id || '').trim();
    const id = String(req.params.id).trim();
    const isRead = req.body?.isRead === undefined ? true : Boolean(req.body.isRead);

    if (!hasDatabasePool()) {
      const store = getNotificationsMap(req);
      const existing = store.get(id);
      if (!existing || existing.userId !== userId) {
        return fail(res, 404, 'Notification not found');
      }
      const updated = { ...existing, isRead };
      store.set(id, updated);
      return ok(res, 'Notification updated', updated);
    }

    const result = await pool.query(
      `UPDATE notifications
       SET is_read = $1
       WHERE id = $2 AND user_id = $3
       RETURNING id, user_id, type, title, payload, is_read, created_at`,
      [isRead, id, userId]
    );

    if (!result.rows.length) {
      return fail(res, 404, 'Notification not found');
    }

    return ok(res, 'Notification updated', mapNotificationRow(result.rows[0]));
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to update notification');
  }
});

router.delete('/:id', requireAuth, validateNotificationId, async (req, res) => {
  try {
    const userId = String(req.user?.id || '').trim();
    const id = String(req.params.id).trim();

    if (!hasDatabasePool()) {
      const store = getNotificationsMap(req);
      const existing = store.get(id);
      if (!existing || existing.userId !== userId) {
        return fail(res, 404, 'Notification not found');
      }
      store.delete(id);
      return ok(res, 'Notification deleted', { id });
    }

    const result = await pool.query(
      `DELETE FROM notifications WHERE id = $1 AND user_id = $2 RETURNING id`,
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
  type = 'system',
  title = '',
  payload = {},
  app = null,
}) {
  if (!userId || !title) return null;
  const id = randomUUID();
  const nowIso = new Date().toISOString();
  const item = {
    id,
    userId: String(userId),
    type: String(type),
    title: String(title),
    payload: payload && typeof payload === 'object' ? payload : {},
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
