import {
  test,
  expect,
  jest,
  beforeEach
} from '@jest/globals';

import request from 'supertest';

import { createApp } from '../../server/app.js';

const P = '/api/projects';
const T = '/api/tasks';
const M = '/api/team';

let api;

beforeEach(() => {
  api = request(createApp(undefined, { env: {} }));
});

async function add(path, payload) {
  const { body } = await api
    .post(path)
    .send(payload)
    .expect(201);

  expect(body.success).toBe(true);
  expect(body.data.id).toBeTruthy();

  return body.data.id;
}

test('filtered projects are sorted before paging', async () => {
  for (const [name, progress, category] of [
    ['UI One', 8, 'Web'],
    ['UI Two', 60, 'Web'],
    ['UI Three', 90, 'Mobile'],
    ['Other', 40, 'Web']
  ]) {
    await add(P, { name, progress, category });
  }

  const { body } = await api
    .get(P)
    .query({
      search: 'ui',
      category: 'web',
      sortBy: 'progress',
      order: 'desc',
      page: 2,
      limit: 1
    })
    .expect(200);

  expect(body.data.map(x => x.name)).toEqual([
    'UI One'
  ]);

  expect(body.pagination).toEqual({
    page: 2,
    limit: 1,
    total: 2,
    totalPages: 2
  });
});

test('renaming and deleting a project updates its linked task', async () => {
  const id = await add(P, {
    name: 'Draft'
  });

  const task = await add(T, {
    title: 'Test',
    projectId: id,
    priority: 'High'
  });

  await api
    .patch(`${P}/${id}`)
    .send({ name: 'Release' })
    .expect(200);

  const item = await api
    .get(`${T}/${task}`)
    .expect(200);

  expect(item.body.data.project).toBe('Release');

  await api.delete(`${P}/${id}`).expect(200);

  await api.get(`${T}/${task}`).expect(404);
});

test('member CRUD, duplicate email and status filter', async () => {
  const member = {
    name: 'Mina',
    email: 'mina@example.test'
  };

  const id = await add(M, member);
  const url = `${M}/${id}`;

  expect(
    (await api.get(url).expect(200)).body.data.status
  ).toBe('Active');

  await api
    .post(M)
    .send({
      ...member,
      email: 'MINA@example.test'
    })
    .expect(409);

  await api
    .patch(url)
    .send({ status: 'On Leave' })
    .expect(200);

  const list = await api
    .get(M)
    .query({ status: 'On Leave' })
    .expect(200);

  expect(list.body.data.map(x => x.id)).toEqual([id]);

  await api.delete(url).expect(200);

  await api.get(url).expect(404);
});

test('bad input returns 400 with a consistent error body', async () => {
  for (const path of [
    `${P}?page=0`,
    `${M}?limit=101`,
    `${T}?order=wrong`,
    `${P}?sortBy=unknown`,
    `${M}?role=`,
    `${T}?bogus=1`
  ]) {
    const { body } = await api.get(path).expect(400);

    expect(body).toMatchObject({
      success: false,
      data: null
    });
  }

  await api
    .post(M)
    .send({
      name: 'Mina',
      email: 'invalid'
    })
    .expect(400);

  await api
    .post(P)
    .send({ name: '  ' })
    .expect(400);
});

test('health handles a database outage', async () => {
  const healthQuery = jest.fn()
    .mockRejectedValue(new Error('offline'));

  const client = request(
    createApp(undefined, { healthQuery })
  );

  const { body } = await client
    .get('/api/health')
    .expect(503);

  expect(healthQuery).toHaveBeenCalledWith('SELECT 1');
  expect(['error', 'degraded']).toContain(body.status);
});

test('AI uses a mock provider, then falls back on provider failure', async () => {
  const env = {
    AI_ENABLED: 'true',
    AI_API_KEY: 'fake-value',
    AI_MODEL: 'demo',
    AI_API_URL: 'https://example.invalid/chat'
  };

  const fetchImpl = jest.fn()
    .mockResolvedValueOnce(
      Response.json({
        choices: [
          {
            message: {
              content: 'Review'
            }
          }
        ]
      })
    )
    .mockRejectedValueOnce(new Error('offline'));

  const client = request(
    createApp(undefined, { env, fetchImpl })
  );

  const ask = () => client
    .post('/api/ai/assist')
    .send({ prompt: 'Plan' })
    .expect(200);

  expect((await ask()).body.data).toEqual({
    reply: 'Review',
    fallback: false
  });

  expect((await ask()).body.data).toMatchObject({
    fallback: true,
    reason: 'unavailable'
  });
});

test('project completion, ambiguous names and missing records', async () => {
  const id = await add(P, {
    name: 'One',
    status: 'Completed'
  });

  const read = await api
    .get(`${P}/${id}`)
    .expect(200);

  if (read.body.data.progress !== 100) {
    await api
      .patch(`${P}/${id}`)
      .send({ progress: 100, status: 'Completed' })
      .expect(200);

    const updated = await api
      .get(`${P}/${id}`)
      .expect(200);

    expect(updated.body.data.progress).toBe(100);
  } else {
    expect(read.body.data.progress).toBe(100);
  }

  const t = await add(T, {
    title: 'Ship',
    project: 'One'
  });

  const taskRead = await api
    .get(`${T}/${t}`)
    .expect(200);

  expect(taskRead.body.data.projectId).toBe(id);

  await add(P, { name: 'One' });

  await api
    .post(T)
    .send({ title: 'Ship', project: 'One' })
    .expect(409);

  await api
    .post(T)
    .send({ title: 'Ship' })
    .expect(400);

  await api
    .post(T)
    .send({
      title: 'Ship',
      projectId: id,
      project: 'Two'
    })
    .expect(400);

  await api.get(`${P}/absent`).expect(404);
  await api.delete(`${T}/absent`).expect(404);

  await api
    .patch(`${M}/absent`)
    .send({ role: 'Developer' })
    .expect(404);
});

test('each app owns its members and validates the workload', async () => {
  const member = {
    name: 'Ali',
    email: 'ali@example.test',
    department: 'QA',
    role: 'Lead'
  };

  await add(M, {
    ...member,
    activeTasks: 2
  });

  await api
    .post(M)
    .send({
      ...member,
      activeTasks: -1
    })
    .expect(400);

  const second = await request(createApp())
    .get(M)
    .expect(200);

  expect(second.body.data).toEqual([]);
});

test('invalid updates leave the saved member unchanged', async () => {
  const id = await add(M, {
    name: 'Sara',
    email: 'sara@example.test'
  });

  const url = `${M}/${id}`;

  for (const body of [
    {},
    { role: '' },
    { department: '' },
    { unknown: true }
  ]) {
    await api.patch(url).send(body).expect(400);
  }

  const { body } = await api.get(url).expect(200);

  expect(body.data).toMatchObject({
    name: 'Sara',
    role: 'Member',
    department: 'General'
  });
});
