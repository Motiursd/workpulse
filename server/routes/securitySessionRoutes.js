import crypto from 'node:crypto';
import { Router } from 'express';
import { recordSecurityEvent, securityStore } from '../services/securityStore.js';
import { getUserId, normalizeRole, requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

// Seed one active session for demo/testing
securityStore.sessions.set('sess-initial', {
  id: 'sess-initial',
  userId: 'user-1',
  deviceId: 'dev-initial',
  ip: '127.0.0.1',
  userAgent: 'WorkPulse Web Client',
  createdAt: '2026-12-22T06:00:00.000Z',
  lastSeenAt: '2026-12-22T06:30:00.000Z',
  revokedAt: null,
});

function isPrivilegedActor(req) {
  const role = normalizeRole(req.workspaceRole || req.user?.role);
  return role === 'admin' || role === 'owner';
}

router.use(requireAuth);

// 52. Sessions - list active/all sessions for a user
router.get('/sessions', (req, res) => {
  const actorId = getUserId(req.user);
  const privileged = isPrivilegedActor(req);
  const requestedUserId = req.query.userId ? String(req.query.userId).trim() : null;

  if (requestedUserId && requestedUserId !== actorId && !privileged) {
    return res.status(403).json({ error: 'Cannot view sessions for another user' });
  }

  const targetUserId = privileged ? requestedUserId : actorId;
  const includeRevoked = req.query.includeRevoked === 'true';

  const sessions = [...securityStore.sessions.values()].filter((s) => {
    if (targetUserId && String(s.userId) !== String(targetUserId)) return false;
    if (!includeRevoked && s.revokedAt) return false;
    return true;
  });

  return res.json({ count: sessions.length, sessions });
});

// 52. Sessions - create/register session
router.post('/sessions', (req, res) => {
  const actorId = getUserId(req.user);
  const privileged = isPrivilegedActor(req);
  const requestedUserId = req.body?.userId ? String(req.body.userId).trim() : actorId;

  if (requestedUserId !== actorId && !privileged) {
    return res.status(403).json({ error: 'Cannot register session for another user' });
  }

  const userId = requestedUserId || actorId;
  const deviceId = String(req.body?.deviceId || 'dev-unknown').trim();
  const ip = String(req.body?.ip || req.ip || '0.0.0.0').trim();
  const userAgent = String(req.body?.userAgent || req.headers['user-agent'] || 'Unknown').trim();

  const id = `sess-${crypto.randomUUID().slice(0, 8)}`;
  const session = {
    id,
    userId,
    deviceId,
    ip,
    userAgent,
    createdAt: new Date().toISOString(),
    lastSeenAt: new Date().toISOString(),
    revokedAt: null,
  };

  securityStore.sessions.set(id, session);
  return res.status(201).json({ session });
});

// 52. Sessions - revoke specific session
router.post('/sessions/revoke', (req, res) => {
  const actorId = getUserId(req.user);
  const privileged = isPrivilegedActor(req);
  const sessionId = String(req.body?.sessionId || '').trim();
  if (!sessionId) {
    return res.status(400).json({ error: 'sessionId is required' });
  }

  const session = securityStore.sessions.get(sessionId);
  if (!session) {
    return res.status(404).json({ error: 'Session not found' });
  }

  if (String(session.userId) !== String(actorId) && !privileged) {
    return res.status(403).json({ error: 'Cannot revoke another user session' });
  }

  session.revokedAt = new Date().toISOString();
  recordSecurityEvent({
    severity: 'info',
    category: 'session',
    message: `Revoked session ${sessionId}`,
    actor: actorId,
    targetUserId: session.userId,
  });

  return res.json({ session });
});

// 52. Sessions - revoke all sessions for user (optionally except current)
router.post('/sessions/revoke-all', (req, res) => {
  const actorId = getUserId(req.user);
  const privileged = isPrivilegedActor(req);
  const requestedUserId = req.body?.userId ? String(req.body.userId).trim() : actorId;

  if (requestedUserId !== actorId && !privileged) {
    return res.status(403).json({ error: 'Cannot revoke sessions for another user' });
  }

  const userId = requestedUserId || actorId;
  const exceptSessionId = req.body?.exceptSessionId ? String(req.body.exceptSessionId) : null;
  const now = new Date().toISOString();
  let revokedCount = 0;

  for (const session of securityStore.sessions.values()) {
    if (
      String(session.userId) === String(userId) &&
      session.id !== exceptSessionId &&
      !session.revokedAt
    ) {
      session.revokedAt = now;
      revokedCount += 1;
    }
  }

  recordSecurityEvent({
    severity: 'warning',
    category: 'session',
    message: `Revoked ${revokedCount} sessions`,
    actor: actorId,
    targetUserId: userId,
    meta: { exceptSessionId },
  });

  return res.json({ userId, revokedCount });
});

export default router;
