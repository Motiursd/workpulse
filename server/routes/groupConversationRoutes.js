import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const groupsStore = [];
const groupMembersStore = new Map();
const groupMessagesStore = [];

function extractMentions(body) {
  const matches = String(body || '').match(/@([a-zA-Z0-9._-]+)/g) || [];
  return [...new Set(matches.map((m) => m.slice(1).toLowerCase()))];
}

function getGroupMember(groupId, userId) {
  const list = groupMembersStore.get(groupId) || [];
  return list.find((m) => m.userId === String(userId)) || null;
}

router.get('/', requireAuth, (req, res) => {
  const userId = String(req.user?.id || '').trim();
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const includeArchived = String(req.query?.includeArchived || '').toLowerCase() === 'true';

  const data = groupsStore
    .filter((g) => {
      if (!includeArchived && g.isArchived) return false;
      if (workspaceId && g.workspaceId !== workspaceId) return false;
      return Boolean(getGroupMember(g.id, userId));
    })
    .map((g) => {
      const members = groupMembersStore.get(g.id) || [];
      const me = members.find((m) => m.userId === userId);
      return {
        ...g,
        memberCount: members.length,
        muted: Boolean(me?.muted),
        myRole: me?.role || 'member',
      };
    });

  return res.json({ data });
});

router.post('/', requireAuth, (req, res) => {
  const creatorId = String(req.user?.id || '').trim();
  const title = String(req.body?.title || req.body?.name || '').trim();
  const description = String(req.body?.description || '').trim();
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();

  if (!title) {
    return res.status(400).json({ error: 'Group title is required.' });
  }

  const now = new Date().toISOString();
  const id = `grp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const group = {
    id,
    workspaceId,
    title,
    description,
    createdBy: creatorId,
    isArchived: false,
    createdAt: now,
    updatedAt: now,
  };

  groupsStore.push(group);

  const memberMap = new Map();
  memberMap.set(creatorId, { userId: creatorId, role: 'owner', muted: false, joinedAt: now });

  const initialIds = Array.isArray(req.body?.memberIds) ? req.body.memberIds : [];
  for (const rawId of initialIds) {
    const uid = String(rawId || '').trim();
    if (uid && !memberMap.has(uid)) {
      memberMap.set(uid, { userId: uid, role: 'member', muted: false, joinedAt: now });
    }
  }

  groupMembersStore.set(id, [...memberMap.values()]);
  return res.status(201).json({ data: group });
});

router.get('/:groupId', requireAuth, (req, res) => {
  const userId = String(req.user?.id || '').trim();
  const groupId = String(req.params.groupId || '').trim();
  const group = groupsStore.find((g) => g.id === groupId);

  if (!group) {
    return res.status(404).json({ error: 'Group not found.' });
  }

  const me = getGroupMember(groupId, userId);
  if (!me && String(req.user?.role || '').toLowerCase() !== 'admin') {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  return res.json({
    data: {
      ...group,
      members: groupMembersStore.get(groupId) || [],
    },
  });
});

router.patch('/:groupId', requireAuth, (req, res) => {
  const userId = String(req.user?.id || '').trim();
  const groupId = String(req.params.groupId || '').trim();
  const group = groupsStore.find((g) => g.id === groupId);

  if (!group) {
    return res.status(404).json({ error: 'Group not found.' });
  }

  const me = getGroupMember(groupId, userId);
  const canManage =
    me && (me.role === 'owner' || me.role === 'admin') ||
    String(req.user?.role || '').toLowerCase() === 'admin';

  if (!canManage) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  if (typeof req.body?.title === 'string' && req.body.title.trim()) {
    group.title = req.body.title.trim();
  }
  if (typeof req.body?.description === 'string') {
    group.description = req.body.description.trim();
  }
  if (typeof req.body?.isArchived === 'boolean') {
    group.isArchived = req.body.isArchived;
  }
  group.updatedAt = new Date().toISOString();

  return res.json({ data: group });
});

router.post('/:groupId/members', requireAuth, (req, res) => {
  const userId = String(req.user?.id || '').trim();
  const groupId = String(req.params.groupId || '').trim();
  const group = groupsStore.find((g) => g.id === groupId);

  if (!group) {
    return res.status(404).json({ error: 'Group not found.' });
  }

  const me = getGroupMember(groupId, userId);
  if (!me) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const memberIds = Array.isArray(req.body?.memberIds)
    ? req.body.memberIds
    : req.body?.userId
      ? [req.body.userId]
      : [];

  const members = groupMembersStore.get(groupId) || [];
  const now = new Date().toISOString();

  for (const rawId of memberIds) {
    const uid = String(rawId || '').trim();
    if (uid && !members.some((m) => m.userId === uid)) {
      members.push({ userId: uid, role: 'member', muted: false, joinedAt: now });
    }
  }

  groupMembersStore.set(groupId, members);
  return res.status(200).json({ data: { groupId, members } });
});

router.delete('/:groupId/members/:memberId', requireAuth, (req, res) => {
  const userId = String(req.user?.id || '').trim();
  const groupId = String(req.params.groupId || '').trim();
  const targetId = String(req.params.memberId || '').trim();
  const group = groupsStore.find((g) => g.id === groupId);

  if (!group) {
    return res.status(404).json({ error: 'Group not found.' });
  }

  const me = getGroupMember(groupId, userId);
  const isSelfLeave = userId === targetId;
  const isAdmin = me && (me.role === 'owner' || me.role === 'admin');

  if (!isSelfLeave && !isAdmin) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const members = groupMembersStore.get(groupId) || [];
  const next = members.filter((m) => m.userId !== targetId);
  groupMembersStore.set(groupId, next);

  return res.json({ data: { groupId, removedUserId: targetId, members: next } });
});

router.patch('/:groupId/mute', requireAuth, (req, res) => {
  const userId = String(req.user?.id || '').trim();
  const groupId = String(req.params.groupId || '').trim();
  const me = getGroupMember(groupId, userId);

  if (!me) {
    return res.status(404).json({ error: 'Group membership not found.' });
  }

  me.muted = typeof req.body?.muted === 'boolean' ? req.body.muted : !me.muted;
  return res.json({ data: { groupId, userId, muted: me.muted } });
});

router.get('/:groupId/messages', requireAuth, (req, res) => {
  const userId = String(req.user?.id || '').trim();
  const groupId = String(req.params.groupId || '').trim();
  const group = groupsStore.find((g) => g.id === groupId);

  if (!group) {
    return res.status(404).json({ error: 'Group not found.' });
  }
  if (!getGroupMember(groupId, userId)) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const limit = Math.min(200, Math.max(1, Number.parseInt(req.query?.limit || '50', 10) || 50));
  const messages = groupMessagesStore.filter((m) => m.groupId === groupId).slice(-limit);
  return res.json({ data: messages });
});

router.post('/:groupId/messages', requireAuth, (req, res) => {
  const senderId = String(req.user?.id || '').trim();
  const groupId = String(req.params.groupId || '').trim();
  const group = groupsStore.find((g) => g.id === groupId);

  if (!group) {
    return res.status(404).json({ error: 'Group not found.' });
  }
  if (!getGroupMember(groupId, senderId)) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const body = String(req.body?.body || req.body?.message || '').trim();
  if (!body) {
    return res.status(400).json({ error: 'Message body is required.' });
  }

  const now = new Date().toISOString();
  const record = {
    id: `grp_msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    groupId,
    senderId,
    body,
    mentions: extractMentions(body),
    createdAt: now,
    editedAt: null,
  };

  groupMessagesStore.push(record);
  group.updatedAt = now;

  return res.status(201).json({ data: record });
});

export default router;
