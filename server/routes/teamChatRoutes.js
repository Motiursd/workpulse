import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const channelsStore = [
  {
    id: 'ch_general',
    workspaceId: 'default',
    projectId: null,
    name: 'general',
    channelType: 'team',
    createdBy: 'system',
    createdAt: new Date().toISOString(),
  },
];

const membersStore = new Map([
  ['ch_general', new Set(['system'])],
]);

const messagesStore = [
  {
    id: 'msg_welcome',
    channelId: 'ch_general',
    senderId: 'system',
    body: 'Welcome to the WorkPulse team chat channel.',
    mentions: [],
    parentMessageId: null,
    createdAt: new Date().toISOString(),
    editedAt: null,
  },
];

function extractMentions(body) {
  const matches = String(body || '').match(/@([a-zA-Z0-9._-]+)/g) || [];
  return [...new Set(matches.map((m) => m.slice(1).toLowerCase()))];
}

function ensureChannelAccess(channelId, userId) {
  const channel = channelsStore.find((c) => c.id === channelId);
  if (!channel) {
    return { error: 'Channel not found.', status: 404 };
  }
  const members = membersStore.get(channelId);
  if (channel.channelType === 'private' && members && userId && !members.has(String(userId))) {
    return { error: 'Forbidden.', status: 403 };
  }
  return { channel };
}

router.get('/channels', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const projectId = String(req.params?.projectId || req.query?.projectId || '').trim();
  const userId = String(req.user?.id || '');

  const list = channelsStore.filter((c) => {
    if (workspaceId && String(c.workspaceId || '') !== workspaceId) return false;
    if (projectId && String(c.projectId || '') !== projectId) return false;
    if (c.channelType === 'private') {
      const members = membersStore.get(c.id);
      return members ? members.has(userId) : false;
    }
    return true;
  });

  return res.json({ data: list });
});

router.post('/channels', requireAuth, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const channelType = String(req.body?.channelType || req.body?.channel_type || 'team')
    .trim()
    .toLowerCase();
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();
  const projectId = req.params?.projectId ?? req.body?.projectId ?? null;
  const userId = String(req.user?.id || 'anonymous');

  if (!name) {
    return res.status(400).json({ error: 'Channel name is required.' });
  }

  const validTypes = new Set(['team', 'group', 'private', 'dm']);
  const safeType = validTypes.has(channelType) ? channelType : 'team';

  const id = `ch_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const channel = {
    id,
    workspaceId,
    projectId,
    name,
    channelType: safeType,
    createdBy: userId,
    createdAt: new Date().toISOString(),
  };

  channelsStore.push(channel);

  const memberSet = new Set([userId]);
  const initialMembers = Array.isArray(req.body?.memberIds) ? req.body.memberIds : [];
  for (const m of initialMembers) {
    if (String(m || '').trim()) memberSet.add(String(m).trim());
  }
  membersStore.set(id, memberSet);

  return res.status(201).json({ data: channel });
});

router.post('/channels/:channelId/members', requireAuth, (req, res) => {
  const channelId = String(req.params.channelId || '').trim();
  const check = ensureChannelAccess(channelId, req.user?.id);
  if (check.error) {
    return res.status(check.status).json({ error: check.error });
  }

  const memberIds = Array.isArray(req.body?.memberIds)
    ? req.body.memberIds
    : req.body?.userId
      ? [req.body.userId]
      : [];

  const set = membersStore.get(channelId) || new Set();
  for (const m of memberIds) {
    const clean = String(m || '').trim();
    if (clean) set.add(clean);
  }
  membersStore.set(channelId, set);

  return res.status(200).json({ data: { channelId, members: [...set] } });
});

router.get('/channels/:channelId/messages', requireAuth, (req, res) => {
  const channelId = String(req.params.channelId || '').trim();
  const check = ensureChannelAccess(channelId, req.user?.id);
  if (check.error) {
    return res.status(check.status).json({ error: check.error });
  }

  const limit = Math.min(200, Math.max(1, Number.parseInt(req.query?.limit || '50', 10) || 50));
  const list = messagesStore
    .filter((m) => m.channelId === channelId)
    .slice(-limit);

  return res.json({ data: list });
});

router.post('/channels/:channelId/messages', requireAuth, (req, res) => {
  const channelId = String(req.params.channelId || '').trim();
  const check = ensureChannelAccess(channelId, req.user?.id);
  if (check.error) {
    return res.status(check.status).json({ error: check.error });
  }

  const body = String(req.body?.body || req.body?.message || '').trim();
  if (!body) {
    return res.status(400).json({ error: 'Message body is required.' });
  }

  const senderId = String(req.user?.id || 'anonymous');
  const parentMessageId = req.body?.parentMessageId ? String(req.body.parentMessageId) : null;
  const mentions = extractMentions(body);

  const record = {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    channelId,
    senderId,
    body,
    mentions,
    parentMessageId,
    createdAt: new Date().toISOString(),
    editedAt: null,
  };

  messagesStore.push(record);
  return res.status(201).json({ data: record });
});

router.patch('/messages/:messageId', requireAuth, (req, res) => {
  const messageId = String(req.params.messageId || '').trim();
  const msg = messagesStore.find((m) => m.id === messageId);
  if (!msg) {
    return res.status(404).json({ error: 'Message not found.' });
  }

  const userId = String(req.user?.id || '');
  const isOwner = String(msg.senderId) === userId;
  const isAdmin = String(req.user?.role || '').toLowerCase() === 'admin';
  if (!isOwner && !isAdmin) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const nextBody = String(req.body?.body || '').trim();
  if (!nextBody) {
    return res.status(400).json({ error: 'Message body is required.' });
  }

  msg.body = nextBody;
  msg.mentions = extractMentions(nextBody);
  msg.editedAt = new Date().toISOString();

  return res.json({ data: msg });
});

router.delete('/messages/:messageId', requireAuth, (req, res) => {
  const messageId = String(req.params.messageId || '').trim();
  const idx = messagesStore.findIndex((m) => m.id === messageId);
  if (idx === -1) {
    return res.status(404).json({ error: 'Message not found.' });
  }

  const msg = messagesStore[idx];
  const userId = String(req.user?.id || '');
  const isOwner = String(msg.senderId) === userId;
  const isAdmin = String(req.user?.role || '').toLowerCase() === 'admin';
  if (!isOwner && !isAdmin) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const [removed] = messagesStore.splice(idx, 1);
  return res.json({ data: removed });
});

export default router;
