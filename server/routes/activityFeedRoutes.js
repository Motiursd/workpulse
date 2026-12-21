import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const eventsStore = [
  {
    id: 'act_init',
    workspaceId: 'default',
    projectId: null,
    actorId: 'system',
    verb: 'initialized',
    entityType: 'workspace',
    entityId: 'default',
    summary: 'Real-time activity feed initialized.',
    metadata: {},
    createdAt: new Date().toISOString(),
  },
];

const sseClients = new Set();

function broadcastActivity(event) {
  const payload = `event: activity\ndata: ${JSON.stringify(event)}\n\n`;
  for (const res of sseClients) {
    res.write(payload);
  }
}

router.get('/', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const projectId = String(req.params?.projectId || req.query?.projectId || '').trim();
  const entityType = String(req.query?.entityType || '').trim().toLowerCase();
  const actorId = String(req.query?.actorId || '').trim();
  const limit = Math.min(200, Math.max(1, Number.parseInt(req.query?.limit || '50', 10) || 50));

  const list = eventsStore
    .filter((ev) => {
      if (workspaceId && String(ev.workspaceId || '') !== workspaceId) return false;
      if (projectId && String(ev.projectId || '') !== projectId) return false;
      if (entityType && String(ev.entityType || '').toLowerCase() !== entityType) return false;
      if (actorId && String(ev.actorId || '') !== actorId) return false;
      return true;
    })
    .slice(-limit)
    .reverse();

  return res.json({ data: list });
});

router.get('/stream', requireAuth, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
  sseClients.add(res);

  const heartbeat = setInterval(() => {
    res.write(': ping\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
});

router.post('/', requireAuth, (req, res) => {
  const actorId = String(req.user?.id || req.body?.actorId || 'anonymous').trim();
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();
  const projectId = req.params?.projectId ?? req.body?.projectId ?? null;
  const verb = String(req.body?.verb || '').trim();
  const entityType = String(req.body?.entityType || req.body?.entity_type || '').trim();
  const entityId = String(req.body?.entityId || req.body?.entity_id || '').trim();
  const summary = String(req.body?.summary || '').trim();
  const metadata =
    req.body?.metadata && typeof req.body.metadata === 'object' ? req.body.metadata : {};

  if (!verb || !entityType || !entityId || !summary) {
    return res
      .status(400)
      .json({ error: 'verb, entityType, entityId, and summary are required.' });
  }

  const record = {
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId,
    projectId,
    actorId,
    verb,
    entityType,
    entityId,
    summary,
    metadata,
    createdAt: new Date().toISOString(),
  };

  eventsStore.push(record);
  broadcastActivity(record);

  return res.status(201).json({ data: record });
});

export default router;
