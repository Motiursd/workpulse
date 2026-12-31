import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import pg from 'pg';

const BASE_URL = (process.env.TEST_API_URL || '').replace(/\/+$/, '');
const TEST_DB_URL = process.env.TEST_DATABASE_URL || '';

function skipWithNotice(t, reason) {
  console.warn(`[TEST SKIPPED] ${t.name}: ${reason}`);
  t.skip(reason);
}

async function apiJson(path, { method = 'GET', token, workspaceId, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (workspaceId) headers['x-workspace-id'] = workspaceId;

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

test('Multi-workspace isolation & unauthorized update/delete guards', async (t) => {
  if (!BASE_URL) {
    skipWithNotice(t, 'TEST_API_URL is not configured (separate test server required).');
    return;
  }
  if (!TEST_DB_URL) {
    skipWithNotice(t, 'TEST_DATABASE_URL is not configured (separate test DB required).');
    return;
  }

  const suffix = crypto.randomBytes(4).toString('hex');
  const ownerEmail = `wsA.owner.${suffix}@workpulse.local`;
  const outsiderEmail = `wsB.user.${suffix}@workpulse.local`;
  const password = `Wp!${crypto.randomBytes(8).toString('hex')}`;
  const pool = new pg.Pool({ connectionString: TEST_DB_URL });

  let tokenA = '';
  let tokenB = '';
  let wsA = '';
  let projectA = '';
  let taskA = '';

  t.after(async () => {
    try {
      if (taskA) await pool.query('DELETE FROM tasks WHERE id::text = $1', [String(taskA)]).catch(() => {});
      if (projectA) await pool.query('DELETE FROM projects WHERE id::text = $1', [String(projectA)]).catch(() => {});
      await pool.query('DELETE FROM workspace_members WHERE LOWER(email) IN ($1, $2)', [ownerEmail, outsiderEmail]).catch(() => {});
      await pool.query('DELETE FROM users WHERE LOWER(email) IN ($1, $2)', [ownerEmail, outsiderEmail]).catch(() => {});
    } finally {
      await pool.end().catch(() => {});
    }
  });

  // Setup Workspace A owner
  const regA = await apiJson('/api/auth/register', {
    method: 'POST',
    body: { name: 'Owner A', email: ownerEmail, password, workspaceName: `WS A ${suffix}` },
  });
  assert.equal(regA.status, 201);

  const loginA = await apiJson('/api/auth/login', {
    method: 'POST',
    body: { email: ownerEmail, password },
  });
  assert.equal(loginA.status, 200);
  tokenA = loginA.data?.token || loginA.data?.accessToken || loginA.data?.data?.token;

  const wsListA = await apiJson('/api/workspaces', { token: tokenA });
  assert.equal(wsListA.status, 200);
  const workspacesA = Array.isArray(wsListA.data) ? wsListA.data : wsListA.data?.workspaces || wsListA.data?.data || [];
  wsA = String(workspacesA[0].id);

  // Create project & task in Workspace A
  const projRes = await apiJson('/api/projects', {
    method: 'POST',
    token: tokenA,
    workspaceId: wsA,
    body: { name: `Secret Project ${suffix}`, status: 'active' },
  });
  assert.equal(projRes.status, 201);
  projectA = String((projRes.data?.project || projRes.data?.data || projRes.data).id);

  const taskRes = await apiJson('/api/tasks', {
    method: 'POST',
    token: tokenA,
    workspaceId: wsA,
    body: { title: `Secret Task ${suffix}`, projectId: projectA, status: 'todo' },
  });
  assert.equal(taskRes.status, 201);
  taskA = String((taskRes.data?.task || taskRes.data?.data || taskRes.data).id);

  // Setup Workspace B outsider
  const regB = await apiJson('/api/auth/register', {
    method: 'POST',
    body: { name: 'Outsider B', email: outsiderEmail, password, workspaceName: `WS B ${suffix}` },
  });
  assert.equal(regB.status, 201);

  const loginB = await apiJson('/api/auth/login', {
    method: 'POST',
    body: { email: outsiderEmail, password },
  });
  assert.equal(loginB.status, 200);
  tokenB = loginB.data?.token || loginB.data?.accessToken || loginB.data?.data?.token;

  // 1. Unauthenticated requests must be rejected with 401
  const unauthProj = await apiJson('/api/projects', { workspaceId: wsA });
  assert.equal(unauthProj.status, 401);

  // 2. Outsider cannot list Workspace A projects or tasks
  const listProjB = await apiJson('/api/projects', { token: tokenB, workspaceId: wsA });
  assert.ok([403, 404].includes(listProjB.status), `Expected 403/404, got ${listProjB.status}`);

  // 3. Outsider cannot read, update, or delete Workspace A project
  const getProjB = await apiJson(`/api/projects/${projectA}`, { token: tokenB, workspaceId: wsA });
  assert.ok([403, 404].includes(getProjB.status));

  const patchProjB = await apiJson(`/api/projects/${projectA}`, {
    method: 'PATCH',
    token: tokenB,
    workspaceId: wsA,
    body: { name: 'Hijacked' },
  });
  assert.ok([403, 404].includes(patchProjB.status));

  const delProjB = await apiJson(`/api/projects/${projectA}`, {
    method: 'DELETE',
    token: tokenB,
    workspaceId: wsA,
  });
  assert.ok([403, 404].includes(delProjB.status));

  // 4. Outsider cannot update or delete Workspace A task
  const patchTaskB = await apiJson(`/api/tasks/${taskA}`, {
    method: 'PATCH',
    token: tokenB,
    workspaceId: wsA,
    body: { status: 'done' },
  });
  assert.ok([403, 404].includes(patchTaskB.status));

  const delTaskB = await apiJson(`/api/tasks/${taskA}`, {
    method: 'DELETE',
    token: tokenB,
    workspaceId: wsA,
  });
  assert.ok([403, 404].includes(delTaskB.status));

  // 5. DB verification: Workspace A records remain untouched
  const checkProj = await pool.query('SELECT name FROM projects WHERE id::text = $1', [projectA]);
  assert.equal(checkProj.rowCount, 1);
  assert.equal(checkProj.rows[0].name, `Secret Project ${suffix}`);

  const checkTask = await pool.query('SELECT status FROM tasks WHERE id::text = $1', [taskA]);
  assert.equal(checkTask.rowCount, 1);
  assert.equal(checkTask.rows[0].status, 'todo');
});
