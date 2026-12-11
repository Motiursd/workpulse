import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from './app.js';

const client = () =>
  request(createApp('http://localhost:5173'));

const P = '/api/projects';
const T = '/api/tasks';

async function makeProject(api, name = 'WorkPulse') {
  const res = await api.post(P)
    .send({ name })
    .expect(201);

  return res.body.data.id;
}

test('Projects CRUD and partial updates', async () => {
  const api = client();

  const id = await makeProject(api);
  const url = P + '/' + id;

  await api.patch(url)
    .send({ progress: 40 })
    .expect(200);

  const res = await api.get(P).expect(200);

  assert.equal(res.body.data[0].name, 'WorkPulse');
  assert.equal(res.body.data[0].progress, 40);

  await api.delete(url).expect(200);
  await api.delete(url).expect(404);
});

test('Tasks CRUD and filtering', async () => {
  const api = client();

  const projectId = await makeProject(api);

  const res = await api.post(T)
    .send({ title: 'Test API', projectId })
    .expect(201);

  const url = T + '/' + res.body.data.id;

  await api.patch(url)
    .send({ status: 'Completed' })
    .expect(200);

  const list = await api.get(T)
    .query({ projectId, status: 'Completed' })
    .expect(200);

  assert.equal(list.body.data[0].title, 'Test API');

  assert.equal(
    (await api.get(T + '?status=Todo')).body.data.length,
    0
  );

  await api.delete(url).expect(200);

  await api.patch(url)
    .send({ title: 'Gone' })
    .expect(404);
});

test('Invalid input and missing projects', async () => {
  const api = client();

  await api.post(P)
    .send({ name: '   ' })
    .expect(400);

  await api.post(P)
    .send({ name: 'Demo', progress: 101 })
    .expect(400);

  await api.post(T)
    .send({ title: 'Orphan', projectId: 'missing' })
    .expect(404);

  await api.patch(P + '/unknown')
    .send({})
    .expect(400);

  await api.post(P)
    .type('json')
    .send('{')
    .expect('Content-Type', /json/)
    .expect(400);
});

test('Rename and delete affect only linked tasks', async () => {
  const api = client();

  const first = await makeProject(api, 'First');
  const second = await makeProject(api, 'Second');

  await api.post(T)
    .send({ title: 'A', project: 'First' })
    .expect(201);

  await api.post(T)
    .send({ title: 'B', projectId: second })
    .expect(201);

  await api.patch(P + '/' + first)
    .send({ name: 'Renamed' })
    .expect(200);

  assert.equal(
    (await api.get(T)).body.data[0].project,
    'Renamed'
  );

  await api.delete(P + '/' + first).expect(200);

  assert.deepEqual(
    (await api.get(T)).body.data.map(t => t.title),
    ['B']
  );
});