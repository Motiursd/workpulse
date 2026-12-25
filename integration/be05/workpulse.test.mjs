import { afterAll, afterEach, beforeAll, beforeEach, expect, jest, test } from '@jest/globals';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import request from 'supertest';
import { apiRequest, getAuthToken, setAuthToken } from '../../src/services/apiClient.js';
import { generateAIAssistance } from '../../src/services/aiService.js';

const origin = 'http://localhost:5173';
const prompt = 'Plan the next WorkPulse sprint';
const previousDb = process.env.WORKPULSE_DB_FILE;
const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
let dbDir;
let createApp;
let api;

beforeAll(async () => {
  dbDir = await mkdtemp(join(tmpdir(), 'workpulse-be05-'));
  process.env.WORKPULSE_DB_FILE = join(dbDir, 'db.json');
  ({ createApp } = await import('../../server/app.js'));
});

beforeEach(() => {
  api = request(
    createApp(origin, {
      env: {},
      healthQuery: async () => ({ rows: [{}] })
    })
  );
  const values = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: key => values.delete(key)
    }
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
  else delete globalThis.localStorage;
});

afterAll(async () => {
  if (previousDb === undefined) delete process.env.WORKPULSE_DB_FILE;
  else process.env.WORKPULSE_DB_FILE = previousDb;
  if (dbDir) await rm(dbDir, { recursive: true, force: true });
});

test('health is JSON and permits the configured frontend origin', async () => {
  const res = await api.get('/health').set('Origin', origin).expect(200);
  expect(res.body).toMatchObject({
    status: 'ok'
  });
  expect(typeof res.body.database).toBe('string');
  expect(res.headers['access-control-allow-origin']).toBe(origin);
});

test('projects can be created, listed, partially updated and deleted', async () => {
  const created = await api.post('/api/projects').send({ name: 'BE-05 demo' }).expect(201);
  const url = '/api/projects/' + created.body.data.id;
  const list = await api.get('/api/projects').expect(200);
  expect(list.body.data).toContainEqual(created.body.data);
  const updated = await api.patch(url).send({ progress: 45 }).expect(200);
  expect(updated.body.data).toMatchObject({ name: 'BE-05 demo', progress: 45 });
  await api.delete(url).expect(200);
  await api.delete(url).expect(404);
});

test('tasks belong to a project and support create, filter, patch and delete', async () => {
  const project = await api.post('/api/projects').send({ name: 'Sprint' }).expect(201);
  const projectId = project.body.data.id;
  const task = await api.post('/api/tasks').send({ title: 'Wire client', projectId }).expect(201);
  const url = '/api/tasks/' + task.body.data.id;
  await api.patch(url).send({ status: 'Completed' }).expect(200);
  const list = await api.get('/api/tasks').query({ projectId, status: 'Completed' }).expect(200);
  expect(list.body.data).toHaveLength(1);
  expect(list.body.data[0]).toMatchObject({ title: 'Wire client', projectId, status: 'Completed' });
  await api.delete(url).expect(200);
  expect((await api.get('/api/tasks').expect(200)).body.data).toEqual([]);
});

test('invalid project and missing parent produce structured errors', async () => {
  const bad = await api.post('/api/projects').send({ name: 'X', progress: 101 }).expect(400);
  expect(bad.body).toMatchObject({ success: false, data: null });
  const orphan = await api.post('/api/tasks').send({ title: 'X', projectId: 'absent' }).expect(404);
  expect(orphan.body.message).toBe('Project not found');
});

test('bad JSON and unknown API routes return JSON errors', async () => {
  const res = await api.post('/api/ai/assist').type('json').send('{').expect(400);
  expect(res.body.message).toBe('Invalid JSON');
  expect((await api.get('/api/no-be05').expect(404)).body.success).toBe(false);
});

test('AI returns a server fallback when disabled and rate limits request nine', async () => {
  for (let i = 0; i < 8; i++) {
    const res = await api.post('/api/ai/assist').send({ prompt }).expect(200);
    expect(res.body.data).toMatchObject({ fallback: true, reason: 'not_configured' });
  }
  const limited = await api.post('/api/ai/assist').send({ prompt }).expect(429);
  expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
});

test('React AI service reaches a running Express instance and displays its fallback', async () => {
  const app = createApp(origin, {
    env: {},
    healthQuery: async () => ({ rows: [{}] })
  });
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const fetchHttp = globalThis.fetch.bind(globalThis);
    const dest = 'http://127.0.0.1:' + server.address().port;
    // Only the origin changes to the test server's free port. Keep the path, body and headers.
    const outgoing = jest.spyOn(globalThis, 'fetch').mockImplementation((url, options) => {
      const target = new URL(url);
      return fetchHttp(dest + target.pathname + target.search, options);
    });
    const result = await generateAIAssistance({ prompt, contextTitle: 'Demo' });
    expect(result.source).toBe('fallback');
    expect(result.text).toMatch(/Sprint & Task Summary|AI is unavailable|fallback/i);
    expect(outgoing).toHaveBeenCalledTimes(1);
    const [url, options] = outgoing.mock.calls[0];
    expect(new URL(url).pathname).toBe('/api/ai/assist');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toMatchObject({ prompt, context: 'Demo' });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('a successful AI reply is unwrapped and labelled backend', async () => {
  jest.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({
    success: true, data: { reply: 'Review the sprint.', fallback: false }
  }));
  await expect(generateAIAssistance({ prompt })).resolves.toEqual({
    text: 'Review the sprint.', source: 'backend'
  });
});

test('HTTP validation and rate-limit errors reach the UI', async () => {
  const send = jest.spyOn(globalThis, 'fetch');
  send.mockResolvedValueOnce(Response.json({ message: 'Invalid prompt' }, { status: 400 }));
  await expect(generateAIAssistance({ prompt })).rejects.toThrow('Invalid prompt');
  send.mockResolvedValueOnce(Response.json({ message: 'Too many requests.' }, {
    status: 429, headers: { 'Retry-After': '7' }
  }));
  await expect(generateAIAssistance({ prompt })).rejects.toThrow('7 seconds');
});

test('an unreachable backend keeps the offline suggestion available', async () => {
  jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Network unavailable'));
  const result = await generateAIAssistance({ prompt });
  expect(result.source).toBe('fallback');
  expect(result.text).toContain('Offline suggestion');
});

test('empty prompts do not send an HTTP request', async () => {
  const send = jest.spyOn(globalThis, 'fetch');
  await expect(generateAIAssistance({ prompt: ' ' })).rejects.toThrow('Please enter a prompt');
  expect(send).not.toHaveBeenCalled();
});

test('client sends the existing bearer token and clears it on 401', async () => {
  setAuthToken('demo-session');
  const send = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
    Response.json({ error: 'Session expired' }, { status: 401 })
  );
  await expect(apiRequest('/projects')).rejects.toThrow('Session expired');
  expect(send.mock.calls[0][1].headers.get('Authorization')).toBe('Bearer demo-session');
  expect(getAuthToken()).toBeNull();
});

test('a malformed AI success response is reported to the caller', async () => {
  jest.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ success: true, data: {} }));
  await expect(generateAIAssistance({ prompt })).rejects.toThrow('invalid AI response');
});
