import { randomUUID } from 'node:crypto';
import { ok, fail } from '../management.js';
import { sendList } from '../listQuery.js';
import { pool } from '../db.js';

const fallbackTeamStore = new Map();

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

function getWorkspaceId(req) {
  return (
    req.user?.workspaceId ||
    req.user?.workspace_id ||
    req.headers?.['x-workspace-id'] ||
    null
  );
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
    const workspaceId = getWorkspaceId(req);
    let items;

    if (!hasDatabasePool()) {
      const store = getMemoryTeamMap(req);
      const raw = Array.from(store.values());
      const scoped = workspaceId
        ? raw.filter((m) => !m.workspaceId || m.workspaceId === workspaceId)
        : raw;
      items = scoped.map(mapMemberRow);
    } else {
      const result = workspaceId
        ? await pool.query(
            `SELECT * FROM team_members
             WHERE workspace_id = $1
             ORDER BY updated_at DESC NULLS LAST, id DESC`,
            [workspaceId]
          )
        : await pool.query(
            `SELECT * FROM team_members
             ORDER BY updated_at DESC NULLS LAST, id DESC`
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
    if (!hasDatabasePool()) {
      const store = getMemoryTeamMap(req);
      const member = mapMemberRow(store.get(req.params.id));
      if (!member) return fail(res, 404, 'Team member not found');
      return ok(res, 'Team member fetched', member);
    }

    const result = await pool.query(
      `SELECT * FROM team_members WHERE id = $1 LIMIT 1`,
      [req.params.id]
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
  const workspaceId = getWorkspaceId(req);

  const validationError = validateMemberBody(body, Boolean(id));
  if (validationError) {
    return fail(res, 400, validationError);
  }

  if (!hasDatabasePool()) {
    try {
      const store = getMemoryTeamMap(req);
      let current = null;
      if (id) {
        current = mapMemberRow(store.get(id));
        if (!current) {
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
        workspaceId: body.workspaceId ?? current?.workspaceId ?? workspaceId,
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

    let current = null;
    if (id) {
      const existingRes = await client.query(
        `SELECT * FROM team_members WHERE id = $1 LIMIT 1`,
        [id]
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

    const dupRes = id
      ? await client.query(
          `SELECT id FROM team_members WHERE LOWER(email) = $1 AND id <> $2 LIMIT 1`,
          [email, id]
        )
      : await client.query(
          `SELECT id FROM team_members WHERE LOWER(email) = $1 LIMIT 1`,
          [email]
        );

    if (dupRes.rows.length > 0) {
      await client.query('ROLLBACK');
      return fail(res, 409, 'Email already belongs to a team member');
    }

    const memberId = id || randomUUID();
    const nowIso = new Date().toISOString();

    const member = {
      id: memberId,
      workspaceId: body.workspaceId ?? current?.workspaceId ?? workspaceId,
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
         SET workspace_id = $2,
             name = $3,
             email = $4,
             role = $5,
             department = $6,
             status = $7,
             active_tasks = $8,
             updated_at = $9
         WHERE id = $1
         RETURNING *`,
        [
          member.id,
          member.workspaceId,
          member.name,
          member.email,
          member.role,
          member.department,
          member.status,
          member.activeTasks,
          member.updatedAt,
        ]
      );
      savedRow = updateRes.rows[0];
    } else {
      const insertRes = await client.query(
        `INSERT INTO team_members (
           id, workspace_id, name, email, role, department,
           status, active_tasks, created_at, updated_at
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         RETURNING *`,
        [
          member.id,
          member.workspaceId,
          member.name,
          member.email,
          member.role,
          member.department,
          member.status,
          member.activeTasks,
          member.createdAt,
          member.updatedAt,
        ]
      );
      savedRow = insertRes.rows[0];
    }

    await client.query('COMMIT');
    const savedMember = mapMemberRow(savedRow);

    return id
      ? ok(res, 'Team member updated', savedMember)
      : ok(res, 'Team member created', savedMember, 201);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err?.code === '23505') {
      return fail(res, 409, 'Email already belongs to a team member');
    }
    return fail(res, 500, err?.message || 'Failed to save team member');
  } finally {
    client.release();
  }
}

export async function deleteMember(req, res) {
  try {
    const { id } = req.params;

    if (!hasDatabasePool()) {
      const store = getMemoryTeamMap(req);
      if (!store.has(id)) {
        return fail(res, 404, 'Team member not found');
      }
      store.delete(id);
      return ok(res, 'Team member deleted', { id });
    }

    const result = await pool.query(
      `DELETE FROM team_members WHERE id = $1 RETURNING id`,
      [id]
    );

    if (result.rowCount === 0) {
      return fail(res, 404, 'Team member not found');
    }

    return ok(res, 'Team member deleted', { id });
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to delete team member');
  }
}
