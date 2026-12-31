import { Router } from 'express';
import { query } from '../../db.js';
import {
  getUserId,
  normalizeRole,
  requireAuth,
  requireWorkspaceMember,
  requireWorkspacePermission,
} from '../../middleware/rbac.js';

const router = Router({ mergeParams: true });

const ALLOWED_ROLES = new Set(['owner', 'admin', 'member', 'viewer']);

const invitationsByWorkspace = new Map([
  [
    '1',
    [
      {
        id: 1,
        workspaceId: 1,
        email: 'qa@workpulse.io',
        role: 'member',
        status: 'pending',
        invitedBy: 'Motiur',
        createdAt: '2026-12-21T08:00:00.000Z',
      },
    ],
  ],
]);
let nextInviteId = 2;

function getWorkspaceInvites(workspaceId) {
  const key = String(workspaceId);
  if (!invitationsByWorkspace.has(key)) {
    invitationsByWorkspace.set(key, []);
  }
  return invitationsByWorkspace.get(key);
}

async function upsertWorkspaceMember(workspaceId, email, role, userId = null) {
  const normalizedRole = normalizeRole(role);
  const normalizedEmail = String(email || '').trim().toLowerCase();

  try {
    const existing = await query(
      `SELECT id FROM workspace_members
       WHERE workspace_id::text = $1::text
         AND (
           ($2::text IS NOT NULL AND user_id::text = $2::text)
           OR ($3::text IS NOT NULL AND LOWER(email) = $3::text)
         )
       LIMIT 1`,
      [String(workspaceId), userId ? String(userId) : null, normalizedEmail || null]
    );

    if (existing.rowCount > 0) {
      await query(
        `UPDATE workspace_members
         SET role = $1, status = 'active', user_id = COALESCE(user_id, $2)
         WHERE id = $3`,
        [normalizedRole, userId ? String(userId) : null, existing.rows[0].id]
      );
      return;
    }

    await query(
      `INSERT INTO workspace_members (workspace_id, user_id, email, role, status)
       VALUES ($1, $2, $3, $4, 'active')`,
      [String(workspaceId), userId ? String(userId) : null, normalizedEmail, normalizedRole]
    );
  } catch (err) {
    if (err?.code === '42P01' || err?.code === '42703') {
      return;
    }
    throw err;
  }
}

router.use(requireAuth, requireWorkspaceMember({ minRole: 'viewer' }));

// 47. Workspace Invitation System - list invitations
router.get('/invitations', requireWorkspacePermission('team:read'), (req, res) => {
  const workspaceId = String(req.workspaceId);
  const status = req.query.status ? String(req.query.status).trim().toLowerCase() : null;

  let items = [...getWorkspaceInvites(workspaceId)];
  if (status) {
    items = items.filter((item) => item.status === status);
  }

  return res.json({ invitations: items });
});

// 47. Workspace Invitation System - send invitation
router.post('/invitations', requireWorkspacePermission('invites:manage'), (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const role = String(req.body?.role || 'member').trim().toLowerCase();
  const workspaceId = String(req.workspaceId);
  const invitedBy = String(req.user?.name || req.user?.email || 'Member').trim();

  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Valid email is required' });
  }
  if (!ALLOWED_ROLES.has(role)) {
    return res.status(400).json({ error: 'Invalid role' });
  }
  if (role === 'owner' && req.workspaceRole !== 'owner') {
    return res.status(403).json({ error: 'Only workspace owner can invite an owner' });
  }

  const invites = getWorkspaceInvites(workspaceId);
  const invite = {
    id: nextInviteId++,
    workspaceId: Number.isNaN(Number(workspaceId)) ? workspaceId : Number(workspaceId),
    email,
    role,
    status: 'pending',
    invitedBy,
    createdAt: new Date().toISOString(),
  };

  invites.push(invite);
  return res.status(201).json({ invitation: invite });
});

// 47. Workspace Invitation System - accept invitation
router.post('/invitations/:id/accept', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid invitation id' });
    }

    const invites = getWorkspaceInvites(req.workspaceId);
    const invite = invites.find((item) => item.id === id);
    if (!invite) {
      return res.status(404).json({ error: 'Invitation not found' });
    }

    const actorEmail = String(req.user?.email || '').trim().toLowerCase();
    const isAdminOrOwner = req.workspaceRole === 'admin' || req.workspaceRole === 'owner';
    if (!isAdminOrOwner && actorEmail && invite.email !== actorEmail) {
      return res.status(403).json({ error: 'Invitation belongs to a different email' });
    }

    if (invite.status === 'revoked') {
      return res.status(400).json({ error: 'Revoked invitation cannot be accepted' });
    }

    invite.status = 'accepted';
    invite.acceptedAt = new Date().toISOString();

    await upsertWorkspaceMember(
      req.workspaceId,
      invite.email,
      invite.role,
      actorEmail === invite.email ? getUserId(req.user) : null
    );

    return res.json({ invitation: invite });
  } catch (err) {
    return next(err);
  }
});

// 47. Workspace Invitation System - revoke invitation
router.post(
  '/invitations/:id/revoke',
  requireWorkspacePermission('invites:manage'),
  (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid invitation id' });
    }

    const invites = getWorkspaceInvites(req.workspaceId);
    const invite = invites.find((item) => item.id === id);
    if (!invite) {
      return res.status(404).json({ error: 'Invitation not found' });
    }

    invite.status = 'revoked';
    invite.revokedAt = new Date().toISOString();
    return res.json({ invitation: invite });
  }
);

export default router;
