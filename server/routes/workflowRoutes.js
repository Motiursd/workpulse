import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { ok, fail } from '../management.js';
import { pool } from '../db.js';
import {
  requireAuth,
  requireWorkspaceMember,
  requireWorkspacePermission,
} from '../middleware/rbac.js';

const router = Router();

const fallbackWorkflows = new Map();
const fallbackRuns = [];

function hasDatabasePool() {
  return Boolean(
    pool &&
      typeof pool.connect === 'function' &&
      typeof pool.query === 'function'
  );
}

function resolveWorkspaceId(req) {
  const ws =
    req.workspaceId ||
    req.headers?.['x-workspace-id'] ||
    req.query?.workspaceId ||
    req.body?.workspaceId ||
    'ws-default';
  return String(ws || '').trim() || 'ws-default';
}

function normalizeGraph(raw) {
  const g = raw && typeof raw === 'object' ? raw : {};
  const trigger = g.trigger && typeof g.trigger === 'object'
    ? { type: String(g.trigger.type || 'task_status_changed') }
    : { type: 'task_status_changed' };

  const conditions = Array.isArray(g.conditions)
    ? g.conditions.slice(0, 10).map((c, idx) => ({
        id: String(c?.id || `cond-${idx + 1}`),
        field: String(c?.field || 'priority'),
        operator: String(c?.operator || 'equals'),
        value: String(c?.value || 'High'),
      }))
    : [];

  const actions = Array.isArray(g.actions)
    ? g.actions.slice(0, 10).map((a, idx) => ({
        id: String(a?.id || `act-${idx + 1}`),
        type: String(a?.type || 'notify_inbox'),
        target: String(a?.target || 'assignee'),
      }))
    : [{ id: 'act-1', type: 'notify_inbox', target: 'assignee' }];

  return { trigger, conditions, actions };
}

function mapWorkflowRow(row) {
  if (!row) return null;
  let graph = row.graph;
  if (typeof graph === 'string') {
    try {
      graph = JSON.parse(graph);
    } catch {
      graph = {};
    }
  }
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id ?? row.workspaceId ?? 'ws-default'),
    name: String(row.name || 'Untitled Workflow'),
    enabled: Boolean(row.enabled ?? true),
    graph: normalizeGraph(graph),
    lastRunAt: row.last_run_at ?? row.lastRunAt ?? null,
    updatedAt: row.updated_at ?? row.updatedAt ?? null,
  };
}

async function appendRunLog(workspaceId, workflowId, status, summary) {
  const entry = {
    id: randomUUID(),
    workspaceId,
    workflowId,
    status,
    summary,
    createdAt: new Date().toISOString(),
  };

  if (!hasDatabasePool()) {
    fallbackRuns.unshift(entry);
    if (fallbackRuns.length > 50) fallbackRuns.length = 50;
    return entry;
  }

  try {
    await pool.query(
      `INSERT INTO workflow_runs (id, workflow_id, workspace_id, status, summary, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [entry.id, workflowId, workspaceId, status, summary, entry.createdAt]
    );
  } catch (err) {
    if (err?.code !== '42P01') throw err;
  }
  return entry;
}

router.use(requireAuth, requireWorkspaceMember({ minRole: 'viewer' }));

// GET /api/workflows
router.get(
  '/',
  requireWorkspacePermission('projects:read'),
  async (req, res) => {
    try {
      const workspaceId = resolveWorkspaceId(req);
      let items = [];
      let runs = [];

      if (!hasDatabasePool()) {
        items = Array.from(fallbackWorkflows.values())
          .filter((w) => w.workspaceId === workspaceId)
          .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
        runs = fallbackRuns.filter((r) => r.workspaceId === workspaceId).slice(0, 15);
      } else {
        try {
          const [wfRes, runRes] = await Promise.all([
            pool.query(
              `SELECT id, workspace_id, name, enabled, graph, last_run_at, updated_at
               FROM workspace_workflows
               WHERE workspace_id = $1
               ORDER BY updated_at DESC`,
              [workspaceId]
            ),
            pool.query(
              `SELECT id, workflow_id, workspace_id, status, summary, created_at
               FROM workflow_runs
               WHERE workspace_id = $1
               ORDER BY created_at DESC
               LIMIT 15`,
              [workspaceId]
            ),
          ]);
          items = (wfRes.rows || []).map(mapWorkflowRow);
          runs = (runRes.rows || []).map((r) => ({
            id: String(r.id),
            workflowId: String(r.workflow_id),
            workspaceId: String(r.workspace_id),
            status: r.status,
            summary: r.summary,
            createdAt: r.created_at,
          }));
        } catch (err) {
          if (err?.code !== '42P01') throw err;
        }
      }

      return ok(res, 'Workflows fetched', { workspaceId, items, runs });
    } catch (err) {
      return fail(res, 500, err?.message || 'Failed to load workflows');
    }
  }
);

// POST /api/workflows
router.post(
  '/',
  requireWorkspacePermission('team:manage'),
  async (req, res) => {
    try {
      const workspaceId = resolveWorkspaceId(req);
      const name = String(req.body?.name || '').trim();
      if (!name) return fail(res, 400, 'Workflow name is required');

      const id = randomUUID();
      const nowIso = new Date().toISOString();
      const workflow = {
        id,
        workspaceId,
        name,
        enabled: req.body?.enabled === undefined ? true : Boolean(req.body.enabled),
        graph: normalizeGraph(req.body?.graph),
        lastRunAt: null,
        updatedAt: nowIso,
      };

      if (!hasDatabasePool()) {
        fallbackWorkflows.set(id, workflow);
        return ok(res, 'Workflow created', workflow, 201);
      }

      await pool.query(
        `INSERT INTO workspace_workflows (id, workspace_id, name, enabled, graph, updated_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
        [id, workspaceId, name, workflow.enabled, JSON.stringify(workflow.graph), nowIso]
      );

      return ok(res, 'Workflow created', workflow, 201);
    } catch (err) {
      return fail(res, 500, err?.message || 'Failed to create workflow');
    }
  }
);

// PATCH /api/workflows/:id
router.patch(
  '/:id',
  requireWorkspacePermission('team:manage'),
  async (req, res) => {
    try {
      const workspaceId = resolveWorkspaceId(req);
      const id = String(req.params.id || '').trim();
      const nowIso = new Date().toISOString();

      if (!hasDatabasePool()) {
        const existing = fallbackWorkflows.get(id);
        if (!existing || existing.workspaceId !== workspaceId) {
          return fail(res, 404, 'Workflow not found');
        }
        const updated = {
          ...existing,
          name: req.body?.name !== undefined ? String(req.body.name).trim() || existing.name : existing.name,
          enabled: req.body?.enabled !== undefined ? Boolean(req.body.enabled) : existing.enabled,
          graph: req.body?.graph !== undefined ? normalizeGraph(req.body.graph) : existing.graph,
          updatedAt: nowIso,
        };
        fallbackWorkflows.set(id, updated);
        return ok(res, 'Workflow updated', updated);
      }

      const existingRes = await pool.query(
        `SELECT id, workspace_id, name, enabled, graph, last_run_at, updated_at
         FROM workspace_workflows
         WHERE id = $1 AND workspace_id = $2 LIMIT 1`,
        [id, workspaceId]
      );
      if (!existingRes.rows.length) return fail(res, 404, 'Workflow not found');
      const current = mapWorkflowRow(existingRes.rows[0]);

      const nextName =
        req.body?.name !== undefined
          ? String(req.body.name).trim() || current.name
          : current.name;
      const nextEnabled =
        req.body?.enabled !== undefined ? Boolean(req.body.enabled) : current.enabled;
      const nextGraph =
        req.body?.graph !== undefined ? normalizeGraph(req.body.graph) : current.graph;

      const resRow = await pool.query(
        `UPDATE workspace_workflows
         SET name = $3, enabled = $4, graph = $5::jsonb, updated_at = $6
         WHERE id = $1 AND workspace_id = $2
         RETURNING id, workspace_id, name, enabled, graph, last_run_at, updated_at`,
        [id, workspaceId, nextName, nextEnabled, JSON.stringify(nextGraph), nowIso]
      );

      return ok(res, 'Workflow updated', mapWorkflowRow(resRow.rows[0]));
    } catch (err) {
      return fail(res, 500, err?.message || 'Failed to update workflow');
    }
  }
);

// DELETE /api/workflows/:id
router.delete(
  '/:id',
  requireWorkspacePermission('team:manage'),
  async (req, res) => {
    try {
      const workspaceId = resolveWorkspaceId(req);
      const id = String(req.params.id || '').trim();

      if (!hasDatabasePool()) {
        const existing = fallbackWorkflows.get(id);
        if (!existing || existing.workspaceId !== workspaceId) {
          return fail(res, 404, 'Workflow not found');
        }
        fallbackWorkflows.delete(id);
        return ok(res, 'Workflow deleted', { id });
      }

      const deleted = await pool.query(
        `DELETE FROM workspace_workflows WHERE id = $1 AND workspace_id = $2 RETURNING id`,
        [id, workspaceId]
      );
      if (!deleted.rowCount) return fail(res, 404, 'Workflow not found');
      return ok(res, 'Workflow deleted', { id });
    } catch (err) {
      return fail(res, 500, err?.message || 'Failed to delete workflow');
    }
  }
);

// POST /api/workflows/:id/run
router.post(
  '/:id/run',
  requireWorkspacePermission('team:manage'),
  async (req, res) => {
    try {
      const workspaceId = resolveWorkspaceId(req);
      const id = String(req.params.id || '').trim();
      const nowIso = new Date().toISOString();

      let workflow = null;
      if (!hasDatabasePool()) {
        const existing = fallbackWorkflows.get(id);
        if (!existing || existing.workspaceId !== workspaceId) {
          return fail(res, 404, 'Workflow not found');
        }
        workflow = { ...existing, lastRunAt: nowIso, updatedAt: nowIso };
        fallbackWorkflows.set(id, workflow);
      } else {
        const rowRes = await pool.query(
          `UPDATE workspace_workflows
           SET last_run_at = $3, updated_at = $3
           WHERE id = $1 AND workspace_id = $2
           RETURNING id, workspace_id, name, enabled, graph, last_run_at, updated_at`,
          [id, workspaceId, nowIso]
        );
        if (!rowRes.rows.length) return fail(res, 404, 'Workflow not found');
        workflow = mapWorkflowRow(rowRes.rows[0]);
      }

      const summary = `Executed "${workflow.name}" (${workflow.graph.actions.length} action(s))`;
      const run = await appendRunLog(workspaceId, id, 'success', summary);
      return ok(res, 'Workflow executed', { workflow, run });
    } catch (err) {
      return fail(res, 500, err?.message || 'Failed to execute workflow');
    }
  }
);

export default router;
