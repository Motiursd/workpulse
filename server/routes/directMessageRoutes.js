import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const threadsStore = [];
const directMessagesStore = [];

function buildThreadKey(workspaceId, userA, userB) {
  const pair = [String(userA).trim(), String(userB).trim()].sort();
  return `${String(workspaceId || 'default').trim()}::${pair[0]}::${pair[1]}`;
}

function findOrCreateThread(workspaceId, currentUserId, recipientId) {
  const key = buildThreadKey(workspaceId, currentUserId, recipientId);
  let thread = threadsStore.find((t) => t.threadKey === key);
  if (!thread) {
    const pair = [String(currentUserId).trim(), String(recipientId).trim()].sort();
    thread = {
      id: `dm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      workspaceId: String(workspaceId || 'default').trim(),
      threadKey: key,
      userAId: pair[0],
      userBId: pair[1],
      lastMessageAt: null,
      createdAt: new Date().toISOString(),
    };
    threadsStore.push(thread);
  }
  return thread;
}

function isThreadParticipant(thread, userId) {
  const uid = String(userId || '').trim();
  return thread.userAId === uid || thread.userBId === uid;
}

router.get('/threads', requireAuth, (req, res) => {
  const userId = String(req.user?.id || '').trim();
  const workspaceId = String(req.query?.workspaceId || '').trim();

  const list = threadsStore
    .filter((t) => {
      if (!isThreadParticipant(t, userId)) return false;
      if (workspaceId && t.workspaceId !== workspaceId) return false;
      return true;
    })
    .map((t) => {
      const unreadCount = directMessagesStore.filter(
        (m) => m.threadId === t.id && m.recipientId === userId && !m.readAt
      ).length;
      const peerId = t.userAId === userId ? t.userBId : t.userAId;
      return { ...t, peerId, unreadCount };
    });

  return res.json({ data: list });
});

router.post('/threads', requireAuth, (req, res) => {
  const currentUserId = String(req.user?.id || '').trim();
  const recipientId = String(req.body?.recipientId || req.body?.userId || '').trim();
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();

  if (!recipientId) {
    return res.status(400).json({ error: 'Recipient user ID is required.' });
  }
  if (recipientId === currentUserId) {
    return res.status(400).json({ error: 'Cannot create a direct thread with yourself.' });
  }

  const thread = findOrCreateThread(workspaceId, currentUserId, recipientId);
  return res.status(201).json({ data: { ...thread, peerId: recipientId, unreadCount: 0 } });
});

router.get('/threads/:threadId/messages', requireAuth, (req, res) => {
  const userId = String(req.user?.id || '').trim();
  const threadId = String(req.params.threadId || '').trim();
  const thread = threadsStore.find((t) => t.id === threadId);

  if (!thread) {
    return res.status(404).json({ error: 'Thread not found.' });
  }
  if (!isThreadParticipant(thread, userId)) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const limit = Math.min(200, Math.max(1, Number.parseInt(req.query?.limit || '50', 10) || 50));
  const messages = directMessagesStore
    .filter((m) => m.threadId === threadId)
    .slice(-limit);

  return res.json({ data: messages });
});

router.post('/messages', requireAuth, (req, res) => {
  const senderId = String(req.user?.id || '').trim();
  const recipientId = String(req.body?.recipientId || req.body?.userId || '').trim();
  const body = String(req.body?.body || req.body?.message || '').trim();
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();

  if (!recipientId) {
    return res.status(400).json({ error: 'Recipient user ID is required.' });
  }
  if (!body) {
    return res.status(400).json({ error: 'Message body is required.' });
  }

  const thread = findOrCreateThread(workspaceId, senderId, recipientId);
  const now = new Date().toISOString();

  const record = {
    id: `dm_msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    threadId: thread.id,
    senderId,
    recipientId,
    body,
    readAt: null,
    createdAt: now,
    editedAt: null,
  };

  directMessagesStore.push(record);
  thread.lastMessageAt = now;

  return res.status(201).json({ data: record });
});

router.patch('/threads/:threadId/read', requireAuth, (req, res) => {
  const userId = String(req.user?.id || '').trim();
  const threadId = String(req.params.threadId || '').trim();
  const thread = threadsStore.find((t) => t.id === threadId);

  if (!thread) {
    return res.status(404).json({ error: 'Thread not found.' });
  }
  if (!isThreadParticipant(thread, userId)) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const now = new Date().toISOString();
  let updatedCount = 0;

  for (const msg of directMessagesStore) {
    if (msg.threadId === threadId && msg.recipientId === userId && !msg.readAt) {
      msg.readAt = now;
      updatedCount += 1;
    }
  }

  return res.json({ data: { threadId, updatedCount, readAt: now } });
});

router.patch('/messages/:messageId', requireAuth, (req, res) => {
  const userId = String(req.user?.id || '').trim();
  const messageId = String(req.params.messageId || '').trim();
  const msg = directMessagesStore.find((m) => m.id === messageId);

  if (!msg) {
    return res.status(404).json({ error: 'Message not found.' });
  }
  if (msg.senderId !== userId) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const body = String(req.body?.body || '').trim();
  if (!body) {
    return res.status(400).json({ error: 'Message body is required.' });
  }

  msg.body = body;
  msg.editedAt = new Date().toISOString();
  return res.json({ data: msg });
});

router.delete('/messages/:messageId', requireAuth, (req, res) => {
  const userId = String(req.user?.id || '').trim();
  const messageId = String(req.params.messageId || '').trim();
  const idx = directMessagesStore.findIndex((m) => m.id === messageId);

  if (idx === -1) {
    return res.status(404).json({ error: 'Message not found.' });
  }
  if (directMessagesStore[idx].senderId !== userId) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const [removed] = directMessagesStore.splice(idx, 1);
  return res.json({ data: removed });
});

export default router;
