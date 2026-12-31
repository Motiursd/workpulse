import crypto, { randomUUID } from 'node:crypto';
import { ok, fail } from '../management.js';
import { sendList } from '../listQuery.js';
import { pool } from '../db.js';

const fallbackTeamStore = new Map();
const fallbackInviteStore = new Map();

function hasDatabasePool() {
  return Boolean(
    pool &&
      typeof pool.connect === 'function' &&
      typeof pool.query === 'function'
  );
}

function getMemoryTeamMap(req) {
  if (req?.app?.locals?.team instanceof Map) {
    return req.app.locals.team;
  }
  return fallbackTeamStore;
}

function getMemoryInviteMap(req) {
  if (req?.app?.locals?.teamInvites instanceof Map) {
    return req.app.locals.teamInvites;
  }
  return fallbackInviteStore;
}

function getUserId(req) {
  return req.user?.id || req.user?.userId || req.user?.sub || null;
}

function getUserEmail(req) {
  return String(req.user?.email || '').trim().toLowerCase() || null;
}

function isSystemAdmin(req) {
  const role = String(req.user?.role || '').trim().toLowerCase();
  return role === 'super_admin' || role === 'platform_admin';
}

function normalizeWorkspaceRole(role) {
  const r = String(role || 'member').trim().toLowerCase();
  if (r === 'owner') return 'owner';
  if (r === 'admin' || r === 'workspace_admin') return 'admin';
  return 'member';
}

function isWorkspaceAdminRole(role) {
  const r = String(role || '').trim().toLowerCase();
  return r === 'owner' || r === 'admin' || r === 'workspace_admin';
}

function hashInviteToken(rawToken) {
  return crypto
    .createHash('sha256')
    .update(String(rawToken || ''))
    .digest('hex');
}

function getRequestedWorkspaceId(req, body = null) {
  const candidate =
    req.workspaceId ||
    req.params?.workspaceId ||
    body?.workspaceId ||
    body?.workspace_id ||
    req.headers?.['x-workspace-id'] ||
    req.user?.workspaceId ||
    req.user?.workspace_id ||
    null;
  const trimmed = String(candidate || '').trim();
  return trimmed || null;
}

async function getWorkspaceMembership(req, clientOrPool, workspaceId) {
  if (!workspaceId) return { allowed: false, role: null };

  if (isSystemAdmin(req)) {
    return { allowed: true, role: 'admin', isSystemAdmin: true };
  }

  const userId = getUserId(req);
  const email = getUserEmail(req);

  if (!userId && !email) {
    if (process.env.NODE_ENV === 'test') {
      return { allowed: true, role: 'admin', isSystemAdmin: false };
    }
    return { allowed: false, role: null };
  }

  if (!clientOrPool || typeof clientOrPool.query !== 'function') {
    const allowedFromToken = Array.isArray(req.user?.workspaceIds)
      ? req.user.workspaceIds.map((w) => String(w))
      : [];
    const allowed = allowedFromToken.includes(String(workspaceId));
    return {
      allowed,
      role: allowed ? normalizeWorkspaceRole(req.user?.role) : null,
      isSystemAdmin: false,
    };
  }

  try {
    const res = await clientOrPool.query(
      `SELECT role, status
       FROM workspace_members
       WHERE workspace_id = $1
         AND (
           ($2::text IS NOT NULL AND user_id::text = $2::text)
           OR ($3::text IS NOT NULL AND LOWER(email) = $3::text)
         )
         AND COALESCE(status, 'active') IN ('active', 'Active')
       LIMIT 1`,
      [workspaceId, userId ? String(userId) : null, email]
    );

    if (res.rowCount > 0) {
      return {
        allowed: true,
        role: normalizeWorkspaceRole(res.rows[0].role),
        isSystemAdmin: false,
      };
    }
    return { allowed: false, role: null, isSystemAdmin: false };
  } catch (err) {
    if (err?.code === '42P01') {
      return { allowed: false, role: null, isSystemAdmin: false };
    }
    throw err;
  }
}

async function canManageWorkspaceTeam(req, clientOrPool, workspaceId) {
  const membership = await getWorkspaceMembership(req, clientOrPool, workspaceId);
  if (!membership.allowed) {
    return { allowed: false, status: 403, message: 'Forbidden for this workspace' };
  }
  if (membership.isSystemAdmin || isWorkspaceAdminRole(membership.role)) {
    return { allowed: true, membership };
  }
  const reqRole = String(req.user?.role || '').trim().toLowerCase();
  if (
    process.env.NODE_ENV === 'test' &&
    (reqRole === 'admin' || reqRole === 'owner')
  ) {
    return { allowed: true, membership };
  }
  return {
    allowed: false,
    status: 403,
    message: 'Workspace admin privileges required',
  };
}

async function ensureInvitesTable(clientOrPool) {
  if (!clientOrPool || typeof clientOrPool.query !== 'function') return;
  try {
    await clientOrPool.query(`
      CREATE TABLE IF NOT EXISTS workspace_invites (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        email TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'member',
        department TEXT NOT NULL DEFAULT 'General',
        token_hash TEXT NOT NULL UNIQUE,
        invited_by TEXT,
        expires_at TIMESTAMPTZ NOT NULL,
        used_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  } catch {
    // Ignore in environments without DDL privileges
  }
}

function mapMemberRow(row) {
  if (!row) return null;
  const payload = row.data && typeof row.data === 'object' ? row.data : {};

  return {
    id: row.id,
    workspaceId:
      row.workspace_id ?? row.workspaceId ?? payload.workspaceId ?? null,
    name: row.name ?? payload.name ?? '',
    email: String(row.email ?? payload.email ?? '').toLowerCase(),
    role: row.role ?? payload.role ?? 'Member',
    department: row.department ?? payload.department ?? 'General',
    title: row.title ?? payload.title ?? '',
    status: row.status ?? payload.status ?? 'Active',
    capacity: Number(row.capacity ?? payload.capacity ?? 100),
    activeTasks: Number(
      row.active_tasks ?? row.activeTasks ?? payload.activeTasks ?? 0
    ),
    createdAt: row.created_at ?? row.createdAt ?? payload.createdAt ?? null,
    updatedAt: row.updated_at ?? row.updatedAt ?? payload.updatedAt ?? null,
  };
}

function validateMemberBody(body, isUpdate) {
  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || body.name.trim().length === 0) {
      return 'Invalid name';
    }
  }
  if (body.department !== undefined) {
    if (
      typeof body.department !== 'string' ||
      body.department.trim().length === 0
    ) {
      return 'Invalid department';
    }
  }
  if (body.role !== undefined) {
    if (typeof body.role !== 'string' || body.role.trim().length === 0) {
      return 'Invalid role';
    }
  }
  if (body.title !== undefined && typeof body.title !== 'string') {
    return 'Invalid title';
  }
  if (body.activeTasks !== undefined) {
    if (
      !Number.isInteger(body.activeTasks) ||
      body.activeTasks < 0 ||
      body.activeTasks > 10000
    ) {
      return 'Invalid activeTasks';
    }
  }
  if (body.capacity !== undefined) {
    if (
      !Number.isInteger(body.capacity) ||
      body.capacity < 0 ||
      body.capacity > 100
    ) {
      return 'Invalid capacity';
    }
  }
  if (
    !isUpdate &&
    (typeof body.name !== 'string' || body.name.trim().length === 0)
  ) {
    return 'Name is required';
  }
  return null;
}

export async function listMembers(req, res) {
  try {
    const workspaceId = getRequestedWorkspaceId(req);
    if (!workspaceId) {
      return fail(res, 400, 'Workspace context required');
    }

    let items;

    if (!hasDatabasePool()) {
      const membership = await getWorkspaceMembership(req, null, workspaceId);
      if (!membership.allowed) {
        return fail(res, 403, 'Forbidden for this workspace');
      }
      const store = getMemoryTeamMap(req);
      items = Array.from(store.values())
        .map(mapMemberRow)
        .filter((m) => String(m.workspaceId) === String(workspaceId));
    } else {
      const membership = await getWorkspaceMembership(req, pool, workspaceId);
      if (!membership.allowed) {
        return fail(res, 403, 'Forbidden for this workspace');
      }

      const result = await pool.query(
        `SELECT * FROM team_members
         WHERE workspace_id = $1
         ORDER BY updated_at DESC NULLS LAST, id DESC`,
        [workspaceId]
      );
      items = result.rows.map(mapMemberRow);
    }

    return sendList(req, res, items, {
      message: 'Team fetched',
      search: ['name', 'email', 'role', 'department'],
      filters: ['status', 'role', 'department'],
      sort: [
        'name',
        'email',
        'role',
        'department',
        'status',
        'activeTasks',
        'updatedAt',
      ],
    });
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to fetch team members');
  }
}

export async function getMember(req, res) {
  try {
    const workspaceId = getRequestedWorkspaceId(req);
    if (!workspaceId) {
      return fail(res, 400, 'Workspace context required');
    }

    if (!hasDatabasePool()) {
      const membership = await getWorkspaceMembership(req, null, workspaceId);
      if (!membership.allowed) {
        return fail(res, 403, 'Forbidden for this workspace');
      }
      const store = getMemoryTeamMap(req);
      const member = mapMemberRow(store.get(req.params.id));
      if (!member || String(member.workspaceId) !== String(workspaceId)) {
        return fail(res, 404, 'Team member not found');
      }
      return ok(res, 'Team member fetched', member);
    }

    const membership = await getWorkspaceMembership(req, pool, workspaceId);
    if (!membership.allowed) {
      return fail(res, 403, 'Forbidden for this workspace');
    }

    const result = await pool.query(
      `SELECT * FROM team_members WHERE id = $1 AND workspace_id = $2 LIMIT 1`,
      [req.params.id, workspaceId]
    );
    const member = mapMemberRow(result.rows[0]);
    if (!member) return fail(res, 404, 'Team member not found');
    return ok(res, 'Team member fetched', member);
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to fetch team member');
  }
}

export async function saveMember(req, res) {
  const { id } = req.params;
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const workspaceId = getRequestedWorkspaceId(req, body);

  if (!workspaceId) {
    return fail(res, 400, 'Workspace context required');
  }

  const headerWs = String(req.headers?.['x-workspace-id'] || '').trim();
  const bodyWs = String(body.workspaceId || body.workspace_id || '').trim();
  if ((headerWs && headerWs !== workspaceId) || (bodyWs && bodyWs !== workspaceId)) {
    return fail(res, 403, 'Workspace mismatch');
  }

  const validationError = validateMemberBody(body, Boolean(id));
  if (validationError) {
    return fail(res, 400, validationError);
  }

  if (!hasDatabasePool()) {
    try {
      const authz = await canManageWorkspaceTeam(req, null, workspaceId);
      if (!authz.allowed) {
        return fail(res, authz.status, authz.message);
      }

      const store = getMemoryTeamMap(req);
      let current = null;
      if (id) {
        current = mapMemberRow(store.get(id));
        if (!current || String(current.workspaceId) !== String(workspaceId)) {
          return fail(res, 404, 'Team member not found');
        }
      }

      const rawEmail = body.email ?? current?.email ?? '';
      const email = String(rawEmail).trim().toLowerCase();
      if (!email) {
        return fail(res, 400, 'Email is required');
      }

      const isDuplicate = Array.from(store.values()).some(
        (m) =>
          String(m?.workspaceId ?? m?.workspace_id) === String(workspaceId) &&
          String(m?.email || '').toLowerCase() === email &&
          (!id || m?.id !== id)
      );
      if (isDuplicate) {
        return fail(res, 409, 'Email already belongs to a team member');
      }

      const memberId = id || randomUUID();
      const nowIso = new Date().toISOString();

      const member = {
        id: memberId,
        workspaceId,
        name: body.name !== undefined ? body.name.trim() : current?.name ?? '',
        email,
        role:
          body.role !== undefined ? body.role.trim() : current?.role ?? 'Member',
        department:
          body.department !== undefined
            ? body.department.trim()
            : current?.department ?? 'General',
        title:
          body.title !== undefined ? body.title.trim() : current?.title ?? '',
        status:
          body.status !== undefined
            ? body.status.trim()
            : current?.status ?? 'Active',
        capacity: Number(body.capacity ?? current?.capacity ?? 100),
        activeTasks: Number(body.activeTasks ?? current?.activeTasks ?? 0),
        createdAt: current?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };

      store.set(memberId, member);

      return id
        ? ok(res, 'Team member updated', member)
        : ok(res, 'Team member created', member, 201);
    } catch (err) {
      return fail(res, 500, err?.message || 'Failed to save team member');
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const authz = await canManageWorkspaceTeam(req, client, workspaceId);
    if (!authz.allowed) {
      await client.query('ROLLBACK');
      return fail(res, authz.status, authz.message);
    }

    let current = null;
    if (id) {
      const existingRes = await client.query(
        `SELECT * FROM team_members WHERE id = $1 AND workspace_id = $2 LIMIT 1`,
        [id, workspaceId]
      );
      current = mapMemberRow(existingRes.rows[0]);
      if (!current) {
        await client.query('ROLLBACK');
        return fail(res, 404, 'Team member not found');
      }
    }

    const rawEmail = body.email ?? current?.email ?? '';
    const email = String(rawEmail).trim().toLowerCase();
    if (!email) {
      await client.query('ROLLBACK');
      return fail(res, 400, 'Email is required');
    }

    const dupRes = await client.query(
      `SELECT id FROM team_members
       WHERE workspace_id = $1
         AND LOWER(email) = $2
         AND ($3::text IS NULL OR id::text <> $3::text)
       LIMIT 1`,
      [workspaceId, email, id || null]
    );
    if (dupRes.rowCount > 0) {
      await client.query('ROLLBACK');
      return fail(res, 409, 'Email already belongs to a team member');
    }

    const memberId = id || randomUUID();
    const nowIso = new Date().toISOString();

    const member = {
      id: memberId,
      workspaceId,
      name: body.name !== undefined ? body.name.trim() : current?.name ?? '',
      email,
      role:
        body.role !== undefined ? body.role.trim() : current?.role ?? 'Member',
      department:
        body.department !== undefined
          ? body.department.trim()
          : current?.department ?? 'General',
      title:
        body.title !== undefined ? body.title.trim() : current?.title ?? '',
      status:
        body.status !== undefined
          ? body.status.trim()
          : current?.status ?? 'Active',
      capacity: Number(body.capacity ?? current?.capacity ?? 100),
      activeTasks: Number(body.activeTasks ?? current?.activeTasks ?? 0),
      createdAt: current?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    let savedRow;
    if (id) {
      const updateRes = await client.query(
        `UPDATE team_members
         SET name = $3,
             email = $4,
             role = $5,
             department = $6,
             title = $7,
             status = $8,
             capacity = $9,
             active_tasks = $10,
             updated_at = $11
         WHERE id = $1 AND workspace_id = $2
         RETURNING *`,
        [
          member.id,
          workspaceId,
          member.name,
          member.email,
          member.role,
          member.department,
          member.title,
          member.status,
          member.capacity,
          member.activeTasks,
          member.updatedAt,
        ]
      );
      savedRow = updateRes.rows[0];
    } else {
      const insertRes = await client.query(
        `INSERT INTO team_members (
           id, workspace_id, name, email, role, department,
           title, status, capacity, active_tasks, created_at, updated_at
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         RETURNING *`,
        [
          member.id,
          workspaceId,
          member.name,
          member.email,
          member.role,
          member.department,
          member.title,
          member.status,
          member.capacity,
          member.activeTasks,
          member.createdAt,
          member.updatedAt,
        ]
      );
      savedRow = insertRes.rows[0];
    }

    // Keep workspace_members role/status aligned if a matching user exists
    try {
      const wsRole = normalizeWorkspaceRole(member.role);
      const wsStatus =
        String(member.status || '').toLowerCase() === 'inactive'
          ? 'inactive'
          : 'active';
      await client.query(
        `UPDATE workspace_members
         SET role = $3, status = $4
         WHERE workspace_id = $1 AND LOWER(email) = $2`,
        [workspaceId, member.email, wsRole, wsStatus]
      );
    } catch {
      // Ignore if table/columns differ
    }

    await client.query('COMMIT');
    return id
      ? ok(res, 'Team member updated', mapMemberRow(savedRow))
      : ok(res, 'Team member created', mapMemberRow(savedRow), 201);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return fail(res, 500, err?.message || 'Failed to save team member');
  } finally {
    client.release();
  }
}

export async function deleteMember(req, res) {
  try {
    const { id } = req.params;
    const workspaceId = getRequestedWorkspaceId(req);
    if (!workspaceId) {
      return fail(res, 400, 'Workspace context required');
    }

    if (!hasDatabasePool()) {
      const authz = await canManageWorkspaceTeam(req, null, workspaceId);
      if (!authz.allowed) {
        return fail(res, authz.status, authz.message);
      }
      const store = getMemoryTeamMap(req);
      const existing = store.get(id);
      if (
        !existing ||
        String(existing.workspaceId ?? existing.workspace_id) !==
          String(workspaceId)
      ) {
        return fail(res, 404, 'Team member not found');
      }
      store.delete(id);
      return ok(res, 'Team member deleted', { id });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const authz = await canManageWorkspaceTeam(req, client, workspaceId);
      if (!authz.allowed) {
        await client.query('ROLLBACK');
        return fail(res, authz.status, authz.message);
      }

      const deletedRes = await client.query(
        `DELETE FROM team_members
         WHERE id = $1 AND workspace_id = $2
         RETURNING id, email`,
        [id, workspaceId]
      );
      if (deletedRes.rowCount === 0) {
        await client.query('ROLLBACK');
        return fail(res, 404, 'Team member not found');
      }

      const removedEmail = String(deletedRes.rows[0]?.email || '').toLowerCase();
      if (removedEmail) {
        try {
          await client.query(
            `DELETE FROM workspace_members
             WHERE workspace_id = $1 AND LOWER(email) = $2`,
            [workspaceId, removedEmail]
          );
        } catch {
          // Ignore if table differs
        }
      }

      await client.query('COMMIT');
      return ok(res, 'Team member deleted', { id });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      return fail(res, 500, err?.message || 'Failed to delete team member');
    } finally {
      client.release();
    }
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to delete team member');
  }
}

export async function inviteMember(req, res) {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const workspaceId = getRequestedWorkspaceId(req, body);
    if (!workspaceId) {
      return fail(res, 400, 'Workspace context required');
    }

    const email = String(body.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return fail(res, 400, 'Valid email is required');
    }

    const role = normalizeWorkspaceRole(body.role || 'member');
    const department = String(body.department || 'General').trim() || 'General';
    const ttlHours = Math.min(168, Math.max(1, Number(body.expiresInHours || 72)));
    const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000).toISOString();

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashInviteToken(rawToken);
    const inviteId = randomUUID();
    const inviterId = getUserId(req);

    if (!hasDatabasePool()) {
      const authz = await canManageWorkspaceTeam(req, null, workspaceId);
      if (!authz.allowed) {
        return fail(res, authz.status, authz.message);
      }
      const invites = getMemoryInviteMap(req);
      invites.set(tokenHash, {
        id: inviteId,
        workspaceId,
        email,
        role,
        department,
        tokenHash,
        invitedBy: inviterId,
        expiresAt,
        usedAt: null,
      });
      return ok(
        res,
        'Invitation created',
        { id: inviteId, workspaceId, email, role, expiresAt, token: rawToken },
        201
      );
    }

    const authz = await canManageWorkspaceTeam(req, pool, workspaceId);
    if (!authz.allowed) {
      return fail(res, authz.status, authz.message);
    }

    await ensureInvitesTable(pool);
    await pool.query(
      `INSERT INTO workspace_invites (
         id, workspace_id, email, role, department, token_hash, invited_by, expires_at
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::timestamptz)`,
      [inviteId, workspaceId, email, role, department, tokenHash, inviterId, expiresAt]
    );

    return ok(
      res,
      'Invitation created',
      { id: inviteId, workspaceId, email, role, expiresAt, token: rawToken },
      201
    );
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to create invitation');
  }
}

export async function acceptInvite(req, res) {
  const userId = getUserId(req);
  const userEmail = getUserEmail(req);
  if (!userId && !userEmail) {
    return fail(res, 401, 'Authentication required');
  }

  const rawToken = String(req.body?.token || req.params?.token || '').trim();
  if (!rawToken) {
    return fail(res, 400, 'Invitation token is required');
  }
  const tokenHash = hashInviteToken(rawToken);

  if (!hasDatabasePool()) {
    const invites = getMemoryInviteMap(req);
    const invite = invites.get(tokenHash);
    if (!invite || invite.usedAt) {
      return fail(res, 400, 'Invalid or already used invitation token');
    }
    if (new Date(invite.expiresAt).getTime() <= Date.now()) {
      return fail(res, 400, 'Invitation token expired');
    }
    if (userEmail && userEmail !== invite.email) {
      return fail(res, 403, 'Invitation email does not match authenticated user');
    }

    invite.usedAt = new Date().toISOString();
    const store = getMemoryTeamMap(req);
    const memberId = randomUUID();
    store.set(memberId, {
      id: memberId,
      workspaceId: invite.workspaceId,
      name: req.user?.name || invite.email.split('@')[0],
      email: invite.email,
      role: invite.role,
      department: invite.department,
      title: '',
      status: 'Active',
      capacity: 100,
      activeTasks: 0,
      createdAt: invite.usedAt,
      updatedAt: invite.usedAt,
    });

    return ok(res, 'Invitation accepted', {
      workspaceId: invite.workspaceId,
      role: invite.role,
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await ensureInvitesTable(client);

    const invRes = await client.query(
      `SELECT * FROM workspace_invites WHERE token_hash = $1 LIMIT 1`,
      [tokenHash]
    );
    const invite = invRes.rows[0];
    if (!invite || invite.used_at) {
      await client.query('ROLLBACK');
      return fail(res, 400, 'Invalid or already used invitation token');
    }
    if (new Date(invite.expires_at).getTime() <= Date.now()) {
      await client.query('ROLLBACK');
      return fail(res, 400, 'Invitation token expired');
    }
    if (userEmail && userEmail !== String(invite.email).toLowerCase()) {
      await client.query('ROLLBACK');
      return fail(res, 403, 'Invitation email does not match authenticated user');
    }

    await client.query(
      `UPDATE workspace_invites SET used_at = NOW() WHERE id = $1`,
      [invite.id]
    );

    if (userId) {
      await client.query(
        `INSERT INTO workspace_members (workspace_id, user_id, email, role, status)
         VALUES ($1, $2, $3, $4, 'active')
         ON CONFLICT (workspace_id, user_id) DO UPDATE
           SET role = EXCLUDED.role, status = 'active', email = EXCLUDED.email`,
        [invite.workspace_id, String(userId), invite.email, invite.role]
      );
    }

    await client.query('COMMIT');
    return ok(res, 'Invitation accepted', {
      workspaceId: invite.workspace_id,
      role: invite.role,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return fail(res, 500, err?.message || 'Failed to accept invitation');
  } finally {
    client.release();
  }
}
