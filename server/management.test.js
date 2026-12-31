import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from './app.js';
import { pool, closePool } from './db.js';

const P = '/api/projects';
const T = '/api/tasks';

const DEFAULT_WORKSPACE_ID = process.env.TEST_WORKSPACE_ID || 'ws-default';
const DEFAULT_TEST_HEADERS = Object.freeze({
  'x-workspace-id': DEFAULT_WORKSPACE_ID,
  'x-test-user-id': 'test-admin',
  'x-test-user-role': 'admin',
});

const client = (headers = {}) => {
  const agent = request(createApp('http://localhost:5173'));
  const mergedHeaders = {
    ...DEFAULT_TEST_HEADERS,
    ...headers,
  };

  const applyHeaders = (req) => {
    for (const [k, v] of Object.entries(mergedHeaders)) {
      if (v !== undefined && v !== null && v !== '') {
        req.set(k, String(v));
      }
    }
    return req;
  };

  return {
    get: (url) => applyHeaders(agent.get(url)),
    post: (url) => applyHeaders(agent.post(url)),
    patch: (url) => applyHeaders(agent.patch(url)),
    put: (url) => applyHeaders(agent.put(url)),
    delete: (url) => applyHeaders(agent.delete(url)),
  };
};

async function ensureTestWorkspaceSeed() {
  if (!pool || typeof pool.query !== 'function') return;

  try {
    await pool.query(
      `INSERT INTO workspaces (id, name)
       VALUES ($1, $2)
       ON CONFLICT (id) DO NOTHING`,
      [DEFAULT_WORKSPACE_ID, 'Default Test Workspace']
    );
  } catch {
    // Skip if workspaces table is absent or uses a different schema
  }

  try {
    await pool.query(
      `INSERT INTO workspace_members (workspace_id, user_id, email, role, status)
       VALUES ($1, $2, $3, $4, 'active')
       ON CONFLICT DO NOTHING`,
      [DEFAULT_WORKSPACE_ID, 'test-admin', 'test-admin@workpulse.local', 'admin']
    );
  } catch {
    // Fallback for schemas without email/status columns
    try {
      await pool.query(
        `INSERT INTO workspace_members (workspace_id, user_id, role)
         VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING`,
        [DEFAULT_WORKSPACE_ID, 'test-admin', 'admin']
      );
    } catch {
      // Skip if memory/mock pool or different schema is active
    }
  }
}

async function resetManagementTables() {
  if (!pool || typeof pool.query !== 'function') return;
  try {
    await pool.query('TRUNCATE TABLE tasks, projects RESTART IDENTITY CASCADE');
  } catch {
    // Fallback if memory/mock pool is active
  }
  await ensureTestWorkspaceSeed();
}

async function makeProject(api, name = 'WorkPulse', extra = {}) {
  const res = await api
    .post(P)
    .send({ workspaceId: DEFAULT_WORKSPACE_ID, name, ...extra })
    .expect(201);

  return res.body?.data?.id ?? res.body?.id;
}

before(async () => {
  await ensureTestWorkspaceSeed();
});

beforeEach(async () => {
  await resetManagementTables();
});

after(async () => {
  if (typeof closePool === 'function') {
    await closePool().catch(() => {});
  }
});

test('Projects CRUD and partial updates', async () => {
  const api = client();

  const id = await makeProject(api);
  const url = `${P}/${id}`;

  await api.patch(url).send({ progress: 40 }).expect(200);

  const res = await api.get(P).expect(200);
  const list = Array.isArray(res.body?.data) ? res.body.data : [];
  assert.ok(list.length >= 1);
  assert.equal(list[0].name, 'WorkPulse');
  assert.equal(list[0].progress, 40);

  await api.delete(url).expect(200);
  await api.delete(url).expect(404);
});

test('Tasks CRUD and filtering', async () => {
  const api = client();

  const projectId = await makeProject(api);

  const created = await api
    .post(T)
    .send({ workspaceId: DEFAULT_WORKSPACE_ID, title: 'Test API', projectId })
    .expect(201);

  const taskId = created.body?.data?.id ?? created.body?.id;
  const url = `${T}/${taskId}`;

  await api.patch(url).send({ status: 'Completed' }).expect(200);

  const completedList = await api
    .get(T)
    .query({ workspaceId: DEFAULT_WORKSPACE_ID, projectId, status: 'Completed' })
    .expect(200);

  const items = Array.isArray(completedList.body?.data)
    ? completedList.body.data
    : [];
  assert.ok(items.some((t) => t.title === 'Test API'));

  const todoList = await api
    .get(`${T}?workspaceId=${encodeURIComponent(DEFAULT_WORKSPACE_ID)}&status=Todo`)
    .expect(200);
  const todoItems = Array.isArray(todoList.body?.data) ? todoList.body.data : [];
  assert.equal(todoItems.length, 0);

  await api.delete(url).expect(200);
  await api.patch(url).send({ title: 'Gone' }).expect(404);
});

test('Invalid input and missing projects', async () => {
  const api = client();

  await api.post(P).send({ workspaceId: DEFAULT_WORKSPACE_ID, name: '   ' }).expect(400);
  await api
    .post(P)
    .send({ workspaceId: DEFAULT_WORKSPACE_ID, name: 'Demo', progress: 101 })
    .expect(400);
  await api
    .post(T)
    .send({ workspaceId: DEFAULT_WORKSPACE_ID, title: 'Orphan', projectId: 'missing' })
    .expect(404);
  await api.patch(`${P}/unknown`).send({}).expect(400);

  await api
    .post(P)
    .type('json')
    .send('{')
    .expect('Content-Type', /json/)
    .expect(400);
});

test('Rename and delete affect only linked tasks', async () => {
  const api = client();

  const first = await makeProject(api, 'First');
  const second = await makeProject(api, 'Second');

  await api
    .post(T)
    .send({ workspaceId: DEFAULT_WORKSPACE_ID, title: 'A', project: 'First' })
    .expect(201);
  await api
    .post(T)
    .send({ workspaceId: DEFAULT_WORKSPACE_ID, title: 'B', projectId: second })
    .expect(201);

  await api.patch(`${P}/${first}`).send({ name: 'Renamed' }).expect(200);

  const allTasksRes = await api.get(T).expect(200);
  const allTasks = Array.isArray(allTasksRes.body?.data)
    ? allTasksRes.body.data
    : [];
  const taskA = allTasks.find((t) => t.title === 'A');
  assert.ok(taskA);
  assert.equal(taskA.project, 'Renamed');

  await api.delete(`${P}/${first}`).expect(200);

  const remainingRes = await api.get(T).expect(200);
  const remaining = Array.isArray(remainingRes.body?.data)
    ? remainingRes.body.data
    : [];
  assert.deepEqual(
    remaining.map((t) => t.title),
    ['B']
  );
});
