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

test('E2E auth, workspace project/task lifecycle, and strict logout/cleanup', async (t) => {
  if (!BASE_URL) {
    skipWithNotice(t, 'TEST_API_URL is not configured (separate test server required).');
    return;
  }
  if (!TEST_DB_URL) {
    skipWithNotice(t, 'TEST_DATABASE_URL is not configured (separate test DB required).');
    return;
  }

  const suffix = crypto.randomBytes(4).toString('hex');
  const email = `e2e.${suffix}@workpulse.local`;
  const password = `Wp!${crypto.randomBytes(8).toString('hex')}`;
  const pool = new pg.Pool({ connectionString: TEST_DB_URL });

  let accessToken = '';
  let workspaceId = '';
  let projectId = '';
  let taskId = '';

  t.after(async () => {
    try {
      if (taskId) {
        await pool.query('DELETE FROM tasks WHERE id::text = $1', [String(taskId)]).catch(() => {});
      }
      if (projectId) {
        await pool.query('DELETE FROM projects WHERE id::text = $1', [String(projectId)]).catch(() => {});
      }
      await pool.query('DELETE FROM workspace_members WHERE LOWER(email) = $1', [email]).catch(() => {});
      await pool.query('DELETE FROM users WHERE LOWER(email) = $1', [email]).catch(() => {});
    } finally {
      await pool.end().catch(() => {});
    }
  });

  // 1. Register must strictly return 201 (no 400/404 tolerance)
  const reg = await apiJson('/api/auth/register', {
    method: 'POST',
    body: {
      name: `E2E Owner ${suffix}`,
      email,
      password,
      workspaceName: `E2E WS ${suffix}`,
    },
  });
  assert.equal(reg.status, 201, `Expected 201 on register, got ${reg.status}: ${JSON.stringify(reg.data)}`);

  // 2. Login & verify token + workspace
  const login = await apiJson('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  assert.equal(login.status, 200, `Expected 200 on login, got ${login.status}`);
  accessToken = login.data?.token || login.data?.accessToken || login.data?.data?.token;
  assert.ok(accessToken, 'Login response must include an access token');

  const wsRes = await apiJson('/api/workspaces', { token: accessToken });
  assert.equal(wsRes.status, 200);
  const wsList = Array.isArray(wsRes.data) ? wsRes.data : wsRes.data?.workspaces || wsRes.data?.data || [];
  assert.ok(wsList.length > 0, 'Registered user must have at least one workspace');
  workspaceId = String(wsList[0].id);

  // 3. Create project & verify in DB
  const createProj = await apiJson('/api/projects', {
    method: 'POST',
    token: accessToken,
    workspaceId,
    body: { name: `Project ${suffix}`, status: 'active' },
  });
  assert.equal(createProj.status, 201);
  const createdProj = createProj.data?.project || createProj.data?.data || createProj.data;
  projectId = String(createdProj.id);

  const dbProj = await pool.query(
    'SELECT id, workspace_id FROM projects WHERE id::text = $1',
    [projectId]
  );
  assert.equal(dbProj.rowCount, 1);
  assert.equal(String(dbProj.rows[0].workspace_id), workspaceId);

  // 4. Create task & verify in DB
  const createTask = await apiJson('/api/tasks', {
    method: 'POST',
    token: accessToken,
    workspaceId,
    body: { title: `Task ${suffix}`, projectId, status: 'todo' },
  });
  assert.equal(createTask.status, 201);
  const createdTask = createTask.data?.task || createTask.data?.data || createTask.data;
  taskId = String(createdTask.id);

  const dbTask = await pool.query(
    'SELECT id, workspace_id FROM tasks WHERE id::text = $1',
    [taskId]
  );
  assert.equal(dbTask.rowCount, 1);
  assert.equal(String(dbTask.rows[0].workspace_id), workspaceId);

  // 5. Delete task & project
  const delTask = await apiJson(`/api/tasks/${taskId}`, {
    method: 'DELETE',
    token: accessToken,
    workspaceId,
  });
  assert.ok([200, 204].includes(delTask.status), `Unexpected task delete status: ${delTask.status}`);
  taskId = '';

  const delProj = await apiJson(`/api/projects/${projectId}`, {
    method: 'DELETE',
    token: accessToken,
    workspaceId,
  });
  assert.ok([200, 204].includes(delProj.status), `Unexpected project delete status: ${delProj.status}`);
  projectId = '';

  // 6. Logout must strictly return 200 or 204
  const logout = await apiJson('/api/auth/logout', {
    method: 'POST',
    token: accessToken,
    workspaceId,
  });
  assert.ok([200, 204].includes(logout.status), `Expected 200/204 on logout, got ${logout.status}`);
});
