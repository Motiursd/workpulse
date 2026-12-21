import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const mentionsStore = [];

function parseHandles(text) {
  const matches = String(text || '').match(/@([a-zA-Z0-9._-]+)/g) || [];
  return [...new Set(matches.map((m) => m.slice(1).toLowerCase()))];
}

router.post('/parse', requireAuth, (req, res) => {
  const text = String(req.body?.text || req.body?.body || '');
  const handles = parseHandles(text);
  return res.json({ data: { handles, count: handles.length } });
});

router.get('/', requireAuth, (req, res) => {
  const userId = String(req.user?.id || '').trim();
  const handle = String(req.query?.handle || '').trim().toLowerCase();
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const unreadOnly = String(req.query?.unreadOnly || '').toLowerCase() === 'true';

  const list = mentionsStore.filter((item) => {
    if (workspaceId && item.workspaceId !== workspaceId) return false;
    if (unreadOnly && item.isRead) return false;
    if (handle) {
      return item.mentionedHandle === handle;
    }
    return item.mentionedUserId === userId || item.mentionedHandle === userId.toLowerCase();
  });

  return res.json({ data: list });
});

router.post('/', requireAuth, (req, res) => {
  const actorId = String(req.user?.id || 'anonymous').trim();
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();
  const sourceType = String(req.body?.sourceType || 'message').trim();
  const sourceId = String(req.body?.sourceId || `src_${Date.now()}`).trim();
  const contextLabel = String(req.body?.contextLabel || '').trim();
  const excerpt = String(req.body?.excerpt || req.body?.text || '').trim();

  const rawHandles = Array.isArray(req.body?.handles) && req.body.handles.length > 0
    ? req.body.handles.map((h) => String(h).replace(/^@/, '').trim().toLowerCase()).filter(Boolean)
    : parseHandles(excerpt);

  if (rawHandles.length === 0) {
    return res.status(400).json({ error: 'At least one @mention handle is required.' });
  }

  const userMap = req.body?.userMap && typeof req.body.userMap === 'object' ? req.body.userMap : {};
  const now = new Date().toISOString();

  const created = rawHandles.map((mentionedHandle) => {
    const record = {
      id: `mnt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      workspaceId,
      mentionedUserId: String(userMap[mentionedHandle] || req.body?.mentionedUserId || mentionedHandle),
      mentionedHandle,
      actorId,
      sourceType,
      sourceId,
      contextLabel,
      excerpt: excerpt.slice(0, 240),
      isRead: false,
      readAt: null,
      createdAt: now,
    };
    mentionsStore.push(record);
    return record;
  });

  return res.status(201).json({ data: created });
});

router.patch('/:mentionId/read', requireAuth, (req, res) => {
  const mentionId = String(req.params.mentionId || '').trim();
  const item = mentionsStore.find((m) => m.id === mentionId);
  if (!item) {
    return res.status(404).json({ error: 'Mention notification not found.' });
  }

  const userId = String(req.user?.id || '').trim().toLowerCase();
  const isTarget =
    String(item.mentionedUserId).toLowerCase() === userId ||
    String(item.mentionedHandle).toLowerCase() === userId ||
    String(req.user?.role || '').toLowerCase() === 'admin';

  if (!isTarget) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  item.isRead = true;
  item.readAt = new Date().toISOString();
  return res.json({ data: item });
});

router.post('/read-all', requireAuth, (req, res) => {
  const userId = String(req.user?.id || '').trim().toLowerCase();
  const now = new Date().toISOString();
  let updatedCount = 0;

  for (const item of mentionsStore) {
    const isTarget =
      String(item.mentionedUserId).toLowerCase() === userId ||
      String(item.mentionedHandle).toLowerCase() === userId;
    if (isTarget && !item.isRead) {
      item.isRead = true;
      item.readAt = now;
      updatedCount += 1;
    }
  }

  return res.json({ data: { updatedCount, readAt: now } });
});

export default router;
