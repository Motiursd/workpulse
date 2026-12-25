import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from './app.js';

const origin = 'http://localhost:5173';

const app = createApp(origin, {
  healthQuery: async () => ({ rows: [{}] }),
});

test('GET /health returns 200 and JSON', async () => {
  const res = await request(app)
    .get('/health')
    .expect('Content-Type', /json/)
    .expect(200);

  assert.equal(res.body.status, 'ok');
  assert.equal(res.body.database, 'connected');
});

test('the frontend origin can read the response', async () => {
  await request(app)
    .get('/health')
    .set('Origin', origin)
    .expect('Access-Control-Allow-Origin', origin);
});

test('other origins receive no CORS permission', async () => {
  const res = await request(app)
    .get('/health')
    .set('Origin', 'http://localhost:9000');

  assert.equal(res.headers['access-control-allow-origin'], undefined);
});
