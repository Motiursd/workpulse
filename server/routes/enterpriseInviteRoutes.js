import { Router } from 'express';

const router = Router({ mergeParams: true });

const ALLOWED_ROLES = new Set(['owner', 'admin', 'member', 'viewer']);

const invitations = [
  {
    id: 1,
    workspaceId: 1,
    email: 'qa@workpulse.io',
    role: 'member',
    status: 'pending',
    invitedBy: 'Motiur',
    createdAt: '2026-12-21T08:00:00.000Z',
  },
];
let nextInviteId = 2;

// 47. Workspace Invitation System - list invitations
router.get('/invitations', (req, res) => {
  const workspaceId = req.query.workspaceId ? Number(req.query.workspaceId) : null;
  const status = req.query.status ? String(req.query.status) : null;

  let items = [...invitations];
  if (workspaceId && Number.isInteger(workspaceId) && workspaceId > 0) {
    items = items.filter((item) => item.workspaceId === workspaceId);
  }
  if (status) {
    items = items.filter((item) => item.status === status);
  }

  return res.json({ invitations: items });
});

// 47. Workspace Invitation System - send invitation
router.post('/invitations', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const role = String(req.body.role || 'member').trim().toLowerCase();
  const workspaceId = Number(req.body.workspaceId || req.params.projectId || 1);
  const invitedBy = String(req.body.invitedBy || 'Motiur').trim();

  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Valid email is required' });
  }
  if (!ALLOWED_ROLES.has(role)) {
    return res.status(400).json({ error: 'Invalid role' });
  }
  if (!Number.isInteger(workspaceId) || workspaceId <= 0) {
    return res.status(400).json({ error: 'Valid workspaceId is required' });
  }

  const invite = {
    id: nextInviteId++,
    workspaceId,
    email,
    role,
    status: 'pending',
    invitedBy,
    createdAt: new Date().toISOString(),
  };

  invitations.push(invite);
  return res.status(201).json({ invitation: invite });
});

// 47. Workspace Invitation System - accept invitation
router.post('/invitations/:id/accept', (req, res) => {
  const id = Number(req.params.id);
  const invite = invitations.find((item) => item.id === id);
  if (!invite) {
    return res.status(404).json({ error: 'Invitation not found' });
  }
  if (invite.status === 'revoked') {
    return res.status(400).json({ error: 'Revoked invitation cannot be accepted' });
  }

  invite.status = 'accepted';
  invite.acceptedAt = new Date().toISOString();
  return res.json({ invitation: invite });
});

// 47. Workspace Invitation System - revoke invitation
router.post('/invitations/:id/revoke', (req, res) => {
  const id = Number(req.params.id);
  const invite = invitations.find((item) => item.id === id);
  if (!invite) {
    return res.status(404).json({ error: 'Invitation not found' });
  }

  invite.status = 'revoked';
  invite.revokedAt = new Date().toISOString();
  return res.json({ invitation: invite });
});

export default router;
