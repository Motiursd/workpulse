import { randomUUID } from 'node:crypto';
import { ok, fail } from '../management.js';
import { sendList } from '../listQuery.js';
import { pool } from '../db.js';

function mapProjectRow(row) {
  if (!row) return null;
  const payload =
    row.data && typeof row.data === 'object' ? row.data : {};

  return {
    id: row.id,
    workspaceId: row.workspace_id ?? payload.workspaceId ?? null,
    name: row.name ?? payload.name ?? '',
    category: row.category ?? payload.category ?? 'General',
    lead: row.lead ?? payload.lead ?? 'Unassigned',
    progress: Number(row.progress ?? payload.progress ?? 0),
    status: row.status ?? payload.status ?? 'In Progress',
    deadline: row.deadline ?? payload.deadline ?? '',
    description: row.description ?? payload.description ?? '',
    createdAt: row.created_at ?? payload.createdAt ?? null,
    updatedAt: row.updated_at ?? payload.updatedAt ?? null,
  };
}

function getWorkspaceId(req) {
  return (
    req.user?.workspaceId ||
    req.user?.workspace_id ||
    req.headers['x-workspace-id'] ||
    null
  );
}

export async function listProjects(req, res) {
  try {
    const workspaceId = getWorkspaceId(req);
    const result = workspaceId
      ? await pool.query(
          `SELECT * FROM projects WHERE workspace_id = $1 ORDER BY updated_at DESC NULLS LAST, id DESC`,
          [workspaceId]
        )
      : await pool.query(
          `SELECT * FROM projects ORDER BY updated_at DESC NULLS LAST, id DESC`
        );

    const items = result.rows.map(mapProjectRow);
    return sendList(req, res, items, {
      message: 'Projects fetched',
      search: ['name', 'category', 'lead', 'description'],
      filters: ['status', 'category', 'lead'],
      sort: [
        'name',
        'category',
        'lead',
        'status',
        'progress',
        'deadline',
        'updatedAt',
      ],
    });
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to fetch projects');
  }
}

export async function getProject(req, res) {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `SELECT * FROM projects WHERE id = $1 LIMIT 1`,
      [id]
    );
    const project = mapProjectRow(result.rows[0]);
    if (!project) return fail(res, 404, 'Project not found');
    return ok(res, 'Project fetched', project);
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to fetch project');
  }
}

export async function saveProject(req, res) {
  const client = await pool.connect();
  try {
    const id = req.params.id;
    const workspaceId = getWorkspaceId(req);

    await client.query('BEGIN');

    let current = null;
    if (id) {
      const existingRes = await client.query(
        `SELECT * FROM projects WHERE id = $1 LIMIT 1`,
        [id]
      );
      current = mapProjectRow(existingRes.rows[0]);
      if (!current) {
        await client.query('ROLLBACK');
        return fail(res, 404, 'Project not found');
      }
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const projectId = id || randomUUID();
    const nowIso = new Date().toISOString();

    const project = {
      id: projectId,
      workspaceId: body.workspaceId ?? current?.workspaceId ?? workspaceId,
      name: body.name ?? current?.name ?? '',
      category: body.category ?? current?.category ?? 'General',
      lead: body.lead ?? current?.lead ?? 'Unassigned',
      progress: Number(body.progress ?? current?.progress ?? 0),
      status: body.status ?? current?.status ?? 'In Progress',
      deadline: body.deadline ?? current?.deadline ?? '',
      description: body.description ?? current?.description ?? '',
      createdAt: current?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    if (project.status === 'Completed') {
      project.progress = 100;
    }

    let savedRow;
    if (id) {
      const updateRes = await client.query(
        `UPDATE projects
         SET workspace_id = $2,
             name = $3,
             category = $4,
             lead = $5,
             progress = $6,
             status = $7,
             deadline = $8,
             description = $9,
             updated_at = $10
         WHERE id = $1
         RETURNING *`,
        [
          projectId,
          project.workspaceId,
          project.name,
          project.category,
          project.lead,
          project.progress,
          project.status,
          project.deadline,
          project.description,
          project.updatedAt,
        ]
      );
      savedRow = updateRes.rows[0];
    } else {
      const insertRes = await client.query(
        `INSERT INTO projects (
           id, workspace_id, name, category, lead, progress,
           status, deadline, description, created_at, updated_at
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING *`,
        [
          projectId,
          project.workspaceId,
          project.name,
          project.category,
          project.lead,
          project.progress,
          project.status,
          project.deadline,
          project.description,
          project.createdAt,
          project.updatedAt,
        ]
      );
      savedRow = insertRes.rows[0];
    }

    await client.query('COMMIT');
    const savedProject = mapProjectRow(savedRow);

    return id
      ? ok(res, 'Project updated', savedProject)
      : ok(res, 'Project created', savedProject, 201);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return fail(res, 500, err?.message || 'Failed to save project');
  } finally {
    client.release();
  }
}

export async function deleteProject(req, res) {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    await client.query('BEGIN');

    const delRes = await client.query(
      `DELETE FROM projects WHERE id = $1 RETURNING id`,
      [id]
    );

    if (delRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return fail(res, 404, 'Project not found');
    }

    await client.query(`DELETE FROM tasks WHERE project_id = $1`, [id]);
    await client.query('COMMIT');

    return ok(res, 'Project deleted', { id });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return fail(res, 500, err?.message || 'Failed to delete project');
  } finally {
    client.release();
  }
}
