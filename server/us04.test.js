import crypto from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from './app.js';

const TEST_JWT_SECRET =
  process.env.JWT_SECRET ||
  process.env.AUTH_SECRET ||
  'dev_workpulse_jwt_secret_change_in_prod';

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function createTestBearerToken({
  sub = 'test-admin-user',
  email = 'motiur0883@gmail.com',
  role = 'admin',
  expiresInSeconds = 3600,
} = {}) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(
    JSON.stringify({
      sub,
      email,
      role,
      jti: crypto.randomUUID(),
      iat: now,
      exp: now + expiresInSeconds,
    })
  );
  const signature = crypto
    .createHmac('sha256', TEST_JWT_SECRET)
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${body}.${signature}`;
}

function createAuthedClient(token = createTestBearerToken()) {
  const app = createApp(undefined, {
    userLookup: async (decoded) => ({
      id: decoded.sub || 'test-admin-user',
      name: 'Test Admin',
      email: decoded.email || 'motiur0883@gmail.com',
      role: 'admin',
      email_verified: true,
    }),
  });

  app.locals.projects = new Map();
  app.locals.tasks = new Map();
  app.locals.team = new Map();

  const agent = request.agent(app);
  const withAuth = (method, url) =>
    agent[method](url).set('Authorization', `Bearer ${token}`);

  return {
    get: (url) => withAuth('get', url),
    post: (url) => withAuth('post', url),
    patch: (url) => withAuth('patch', url),
    delete: (url) => withAuth('delete', url),
  };
}

const client = () => createAuthedClient();

const P = '/api/projects';
const T = '/api/tasks';
const M = '/api/team';

async function create(api, url, body) {
  const res = await api.post(url).send(body).expect(201);
  assert.equal(res.body.success, true);
  assert.ok(res.body.data.id);
  return res.body.data;
}

test('Project details, partial updates, deletion and missing ID', async () => {
  const api = client();
  const row = await create(api, P, { name: 'Alpha' });
  const url = P + '/' + row.id;
  assert.deepEqual((await api.get(url).expect(200)).body.data, row);
  await api.patch(url).send({ progress: 75 }).expect(200);
  const updated = (await api.get(url).expect(200)).body.data;
  assert.equal(updated.name, 'Alpha');
  assert.equal(updated.progress, 75);
  await api.delete(url).expect(200);
  await api.get(url).expect(404);
});

test('Filter and search before numeric sort and page selection', async () => {
  const api = client();
  for (const [name, category, progress] of [
    ['Demo A', 'Web', 9],
    ['Demo B', 'Web', 80],
    ['Demo C', 'Mobile', 99],
    ['Other', 'Web', 70],
  ]) {
    await create(api, P, { name, category, progress });
  }
  const { body } = await api
    .get(P)
    .query({
      search: 'DEMO',
      category: 'web',
      status: 'In Progress',
      sortBy: 'progress',
      order: 'desc',
      page: 2,
      limit: 1,
    })
    .expect(200);
  assert.deepEqual(
    body.data.map((p) => p.name),
    ['Demo A']
  );
  assert.deepEqual(body.pagination, {
    page: 2,
    limit: 1,
    total: 2,
    totalPages: 2,
  });
});

test('Old clients still see the full list, page or limit enables pagination', async () => {
  const api = client();
  for (let i = 1; i <= 11; i++) await create(api, P, { name: 'P' + i });
  const all = (await api.get(P).expect(200)).body;
  assert.equal(all.data.length, 11);
  assert.equal(all.pagination, undefined);
  const two = (await api.get(P + '?page=2').expect(200)).body;
  assert.deepEqual(two.pagination, {
    page: 2,
    limit: 10,
    total: 11,
    totalPages: 2,
  });
  assert.equal(two.data[0].name, 'P11');
  const first = (await api.get(P + '?limit=3').expect(200)).body;
  assert.deepEqual(first.pagination, {
    page: 1,
    limit: 3,
    total: 11,
    totalPages: 4,
  });
});

test('An empty result and a page beyond the end both return 200', async () => {
  const api = client();
  await create(api, P, { name: 'Only' });
  const empty = (await api.get(P + '?page=1&search=missing').expect(200)).body;
  assert.deepEqual(empty.data, []);
  assert.equal(empty.pagination.totalPages, 0);
  const beyond = (await api.get(P + '?limit=1&page=2').expect(200)).body;
  assert.deepEqual(beyond.data, []);
  assert.equal(beyond.pagination.total, 1);
});

test('Task details include the current project name and survive a partial update', async () => {
  const api = client();
  const p = await create(api, P, { name: 'Old' });
  const t = await create(api, T, { projectId: p.id, title: 'Ship' });
  const url = T + '/' + t.id;
  await api.patch(P + '/' + p.id).send({ name: 'New' }).expect(200);
  await api.patch(url).send({ status: 'Completed' }).expect(200);
  const task = (await api.get(url).expect(200)).body.data;
  assert.equal(task.project, 'New');
  assert.equal(task.status, 'Completed');
  assert.equal(task.title, 'Ship');
  await api.delete(url).expect(200);
  await api.get(url).expect(404);
});

test('Task filters combine with search, projectId, priority ranking and pagination', async () => {
  const api = client();
  const p = await create(api, P, { name: 'ভর্তি' });
  const q = await create(api, P, { name: 'ভর্তি পরিকল্পনা' });
  for (const priority of ['Low', 'High', 'Medium']) {
    await create(api, T, {
      projectId: p.id,
      title: 'A',
      priority,
      assignee: 'Riya',
    });
  }
  await create(api, T, {
    projectId: q.id,
    title: 'B',
    priority: 'High',
    assignee: 'Riya',
  });
  const { body } = await api
    .get(T)
    .query({
      projectId: p.id,
      status: 'Todo',
      search: 'ভর্তি',
      assignee: 'riya',
      sortBy: 'priority',
      order: 'desc',
      limit: 2,
    })
    .expect(200);
  assert.equal(body.pagination.total, 3);
  assert.deepEqual(
    body.data.map((t) => t.priority),
    ['High', 'Medium']
  );
  const high = (
    await api.get(T).query({ projectId: p.id, priority: 'High' }).expect(200)
  ).body;
  assert.equal(high.data.length, 1);
});

test('Deleting a project removes only its linked tasks', async () => {
  const api = client();
  const a = await create(api, P, { name: 'A' });
  const b = await create(api, P, { name: 'B' });
  const t = await create(api, T, { projectId: a.id, title: 'A' });
  const u = await create(api, T, { projectId: b.id, title: 'B' });
  await api.delete(P + '/' + a.id).expect(200);
  await api.get(T + '/' + t.id).expect(404);
  await api.get(T + '/' + u.id).expect(200);
});

test('Team CRUD preserves fields and normalizes the email', async () => {
  const api = client();
  const m = await create(api, M, { name: ' Riya ', email: 'RIYA@example.test' });
  assert.equal(m.name, 'Riya');
  assert.equal(m.email, 'riya@example.test');
  assert.equal(m.status, 'Active');
  const url = M + '/' + m.id;
  await api.patch(url).send({ status: 'On Leave' }).expect(200);
  const row = (await api.get(url).expect(200)).body.data;
  assert.equal(row.status, 'On Leave');
  assert.equal(row.email, m.email);
  await api.delete(url).expect(200);
  await api.get(url).expect(404);
  await api.patch(url).send({ name: 'X' }).expect(404);
  await api.delete(url).expect(404);
});

test('Duplicate team emails are rejected on both create and update', async () => {
  const api = client();
  await create(api, M, { name: 'A', email: 'a@example.test' });
  const b = await create(api, M, { name: 'B', email: 'b@example.test' });
  const email = ' A@EXAMPLE.TEST ';
  await api.post(M).send({ name: 'C', email }).expect(409);
  const url = M + '/' + b.id;
  await api.patch(url).send({ email }).expect(409);
  assert.equal((await api.get(url)).body.data.email, b.email);
  await api.patch(url).send({ email: b.email }).expect(200);
});

test('Team search, multiple filters and numeric sort use only matched records', async () => {
  const api = client();
  for (const [name, role, activeTasks] of [
    ['A', 'Dev', 12],
    ['B', 'Dev', 2],
    ['C', 'QA', 3],
  ]) {
    await create(api, M, {
      name,
      role,
      department: 'Engineering',
      activeTasks,
      email: name + '@example.test',
    });
  }
  const { body } = await api
    .get(M)
    .query({
      search: 'EXAMPLE',
      role: 'dev',
      status: 'Active',
      department: 'Engineering',
      sortBy: 'activeTasks',
      limit: 1,
    })
    .expect(200);
  assert.equal(body.data[0].name, 'B');
  assert.equal(body.pagination.total, 2);
});

test('Member input rejects blank, unknown and invalid fields', async () => {
  const api = client();
  const valid = { name: 'A', email: 'a@example.test' };
  await api.post(M).send({ name: 'A' }).expect(400);
  const m = await create(api, M, valid);
  for (const input of [
    { name: ' ' },
    { email: 'bad' },
    { role: '' },
    { id: 'bad' },
    { status: 'other' },
    { activeTasks: -1 },
    { activeTasks: 1.5 },
    { department: ' ' },
  ]) {
    await api.post(M).send({ ...valid, ...input }).expect(400);
    await api.patch(M + '/' + m.id).send(input).expect(400);
  }
  await api.patch(M + '/' + m.id).send({}).expect(400);
});

test('Bad query values, duplicates and unsupported fields return consistent errors', async () => {
  const api = client();
  for (const query of [
    'page=0',
    'limit=101',
    'limit=1.2',
    'page=2x',
    'page=-1',
    'page=9007199254740992',
    'page=1&page=2',
    'sortBy=secret',
    'status=',
    'search=%20',
    'order=asc',
    'sortBy=name&order=down',
    'role=Dev',
    'search=' + 'a'.repeat(201),
  ]) {
    const { body } = await api.get(P + '?' + query).expect(400);
    assert.equal(body.success, false);
    assert.equal(body.data, null);
    assert.ok(body.message);
  }
  await api.get(T + '?sortBy=department').expect(400);
  await api.get(M + '?limit=0').expect(400);
});

test('Default ascending text order is natural, ties are stable and lists are unchanged', async () => {
  const api = client();
  for (const name of ['Part 10', 'Part 2', 'Part 1']) await create(api, P, { name });
  const names = async (query) =>
    (await api.get(P).query(query).expect(200)).body.data.map((p) => p.name);
  assert.deepEqual(await names({ sortBy: 'name' }), [
    'Part 1',
    'Part 2',
    'Part 10',
  ]);
  assert.deepEqual(await names({ sortBy: 'progress' }), [
    'Part 10',
    'Part 2',
    'Part 1',
  ]);
  assert.deepEqual(await names({}), ['Part 10', 'Part 2', 'Part 1']);
});
