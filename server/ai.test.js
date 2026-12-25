import crypto from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { createApp } from './app.js';
import { errorHandler } from './middleware/http.js';
import { aiRateLimit } from './middleware/aiRateLimit.js';

const path = '/api/ai/assist';
const input = { prompt: 'Plan the sprint', context: 'WorkPulse' };

const TEST_JWT_SECRET =
  process.env.JWT_SECRET ||
  process.env.AUTH_SECRET ||
  'dev_workpulse_jwt_secret_change_in_prod';

function makeTestToken() {
  const b64 = (obj) =>
    Buffer.from(JSON.stringify(obj))
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');

  const header = b64({ alg: 'HS256', typ: 'JWT' });
  const now = Math.floor(Date.now() / 1000);
  const payload = b64({
    sub: 'ai-test-user',
    email: 'motiur0883@gmail.com',
    role: 'admin',
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + 3600,
  });

  const sig = crypto
    .createHmac('sha256', TEST_JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return `${header}.${payload}.${sig}`;
}

const api = (env = {}, fetchImpl = fetch) => {
  const app = createApp('http://localhost:5173', {
    env,
    fetchImpl,
    healthQuery: async () => ({ rows: [{}] }),
    userLookup: async (decoded) => ({
      id: decoded.sub,
      name: 'AI Test User',
      email: decoded.email,
      role: 'admin',
      email_verified: true,
    }),
  });

  const token = makeTestToken();
  const agent = request(app);

  return {
    get: (url) => agent.get(url).set('Authorization', `Bearer ${token}`),
    post: (url) => agent.post(url).set('Authorization', `Bearer ${token}`),
  };
};

const fake = {
  AI_ENABLED: 'true',
  AI_API_KEY: 'test-secret-only',
  AI_API_URL: 'https://example.invalid/chat/completions',
  AI_MODEL: 'test-model',
};

test('Disabled, missing key and HTTP URL never call a provider', async () => {
  let calls = 0;
  for (const env of [
    { ...fake, AI_ENABLED: 'false' },
    { ...fake, AI_API_KEY: '' },
    { ...fake, AI_API_URL: 'http://example.invalid' },
  ]) {
    const client = api(env, () => {
      calls++;
    });
    const { body } = await client.post(path).send(input).expect(200);
    assert.equal(body.success, true);
    assert.equal(body.data.fallback, true);
    assert.equal(body.data.reason, 'not_configured');
    assert.ok(body.data.reply);
  }
  assert.equal(calls, 0);
});

test('Valid provider response via mock fetch', async () => {
  let sent;
  const client = api(fake, async (url, options) => {
    sent = { url, options };
    return Response.json({ choices: [{ message: { content: 'Step one' } }] });
  });
  const res = await client.post(path).send(input).expect(200);
  assert.equal(sent.url.href, fake.AI_API_URL);
  assert.equal(sent.options.headers.Authorization, 'Bearer ' + fake.AI_API_KEY);
  assert.equal(sent.options.redirect, 'error');
  assert.equal(JSON.parse(sent.options.body).model, fake.AI_MODEL);
  assert.deepEqual(res.body.data, { reply: 'Step one', fallback: false });
  assert.ok(!res.text.includes(fake.AI_API_KEY));
});

test('Provider failure, timeout and unsafe replies use fallback', async () => {
  for (const mock of [
    async () => new Response('secret', { status: 503 }),
    async () => {
      throw new DOMException('secret', 'TimeoutError');
    },
    async () => new Response('bad JSON'),
    async () => Response.json({ choices: [] }),
    async () =>
      Response.json({ choices: [{ message: { content: fake.AI_API_KEY } }] }),
  ]) {
    const res = await api(fake, mock).post(path).send(input).expect(200);
    assert.equal(res.body.data.fallback, true);
    assert.equal(res.body.data.reason, 'unavailable');
    assert.ok(!res.text.includes('secret'));
  }
});

test('Reject invalid prompt, context or client credentials', async () => {
  const client = api();
  for (const body of [
    {},
    { prompt: ' ' },
    { prompt: 3 },
    { prompt: 'x'.repeat(2001) },
    { ...input, context: 'x'.repeat(121) },
    { ...input, apiKey: 'test' },
  ]) {
    const res = await client.post(path).send(body).expect(400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.data, null);
  }
});

test('Bad JSON on both APIs, oversized body and unknown route', async () => {
  const client = api();
  for (const url of [path, '/api/projects']) {
    const res = await client.post(url).type('json').send('{').expect(400);
    assert.equal(res.body.message, 'Invalid JSON');
  }
  await client
    .post(path)
    .send({ prompt: 'x'.repeat(1024 * 1024 + 1) })
    .expect(413);

  const res = await client.get('/api/unknown-be04').expect(404);
  assert.equal(res.body.success, false);
});

test('Ninth AI request is limited, health stays available', async () => {
  const client = api();
  for (let i = 0; i < 8; i++) {
    await client.post(path).send(input).expect(200);
  }
  const res = await client.post(path).send(input).expect(429);
  assert.ok(Number(res.headers['retry-after']) > 0);
  await client.get('/health').expect(200);
});

test('Window expires without waiting a real minute', async () => {
  let time = 0;
  const app = express();
  app.post(path, aiRateLimit(() => time), (req, res) => res.sendStatus(204));
  const client = request(app);
  for (let i = 0; i < 8; i++) await client.post(path).expect(204);
  time = 59_500;
  await client.post(path).expect('Retry-After', '1').expect(429);
  time = 60_000;
  await client.post(path).expect(204);
});

test('Request log contains the ID but no user text or authorization', async (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const res = await api()
    .post(path + '?secret=private-query')
    .set('Authorization', 'Bearer private-token')
    .send({ prompt: 'private-input' })
    .expect(200);
  const id = res.headers['x-request-id'];
  assert.ok(id);
  const line = log.mock.calls
    .map((c) => c.arguments[0])
    .find((s) => s.includes(id));
  const record = JSON.parse(line);
  assert.equal(record.route, path);
  assert.equal(record.status, 200);
  assert.ok(!line.includes('private-'));
});

test('Unexpected errors return a safe JSON response', async () => {
  const app = express();
  app.get('/test', async () => {
    throw new Error('sensitive detail');
  });
  app.use(errorHandler);
  const res = await request(app).get('/test').expect(500);
  assert.equal(res.body.ok, false);
  assert.equal(res.body.status, 500);
  assert.equal(res.body.code, 'INTERNAL_ERROR');
});
