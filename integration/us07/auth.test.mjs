import { test, expect, jest, beforeEach } from '@jest/globals';
import request from 'supertest';

const sendMail = jest.fn();

let user;
let ipCounter = 0;
const otpStore = new Map();

const nextTestIp = () => {
  ipCounter += 1;
  const octet3 = Math.floor(ipCounter / 250) % 250;
  const octet4 = (ipCounter % 250) + 1;
  return `10.77.${octet3}.${octet4}`;
};

const query = jest.fn(async (sql, args = []) => {
  const text = String(sql).trim();
  const upper = text.toUpperCase();

  if (
    upper.startsWith('CREATE ') ||
    upper.startsWith('ALTER ') ||
    upper === 'BEGIN' ||
    upper === 'COMMIT' ||
    upper === 'ROLLBACK'
  ) {
    return { rows: [], rowCount: 0 };
  }

  if (upper.includes('FROM AUTH_OTPS') && upper.startsWith('SELECT ')) {
    const emailArg = String(args[0] || '').toLowerCase();
    const record = otpStore.get(emailArg);
    if (!record) {
      return { rows: [], rowCount: 0 };
    }
    return {
      rows: [
        {
          ...record,
          attempts: Number.isFinite(Number(record.attempts))
            ? Number(record.attempts)
            : 0,
          max_attempts: Number.isFinite(Number(record.max_attempts))
            ? Number(record.max_attempts)
            : 5,
          expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        },
      ],
      rowCount: 1,
    };
  }

  if (upper.startsWith('UPDATE AUTH_OTPS')) {
    const emailArg = String(args[args.length - 1] || '').toLowerCase();
    const current = otpStore.get(emailArg) || {
      email: emailArg,
      attempts: 0,
      max_attempts: 5,
    };

    if (upper.includes('ATTEMPTS = ATTEMPTS + 1')) {
      otpStore.set(emailArg, {
        ...current,
        attempts: (Number(current.attempts) || 0) + 1,
        updated_at: new Date().toISOString(),
      });
      return { rows: [], rowCount: 1 };
    }

    otpStore.set(emailArg, {
      ...current,
      verified: true,
      verified_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    });
    return { rows: [], rowCount: 1 };
  }

  if (upper.startsWith('DELETE FROM AUTH_OTPS')) {
    const emailArg = String(args[0] || '').toLowerCase();
    otpStore.delete(emailArg);
    return { rows: [], rowCount: 1 };
  }

  if (upper.startsWith('INSERT INTO AUTH_OTPS')) {
    const [email, purpose, codeHash] = args;
    const key = String(email || '').toLowerCase();
    const row = {
      email: key,
      purpose: purpose ?? 'signup',
      code_hash: codeHash ?? null,
      attempts: 0,
      max_attempts: 5,
      verified: false,
      verified_at: null,
      expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    };
    otpStore.set(key, row);
    return { rows: [row], rowCount: 1 };
  }

  if (upper.startsWith('SELECT ')) {
    const key = upper.includes('LOWER(EMAIL)') ? 'email' : 'id';
    const lookup =
      key === 'email' ? String(args[0] || '').toLowerCase() : args[0];

    return {
      rows: user && user[key] === lookup ? [user] : [],
    };
  }

  if (upper.startsWith('INSERT INTO USERS')) {
    const [id, name, email, password_hash, role] = args;

    user = {
      id,
      name,
      email: String(email || '').toLowerCase(),
      password_hash,
      role,
      email_verified: true,
    };

    return {
      rows: [user],
    };
  }

  if (upper.startsWith('UPDATE USERS SET REFRESH_TOKEN') && user) {
    user.refresh_token = upper.includes('= NULL') ? null : args[0];
    return { rows: [] };
  }

  if (upper.startsWith('UPDATE ')) {
    return { rows: [], rowCount: 0 };
  }

  throw new Error(`Unexpected query in test: ${text}`);
});

const pool = {
  query,
  connect: jest.fn(async () => ({
    query,
    release: jest.fn(),
  })),
};

delete process.env.DATABASE_URL;

Object.assign(process.env, {
  SMTP_HOST: 'smtp.invalid',
  SMTP_PORT: '587',
  SMTP_USER: 'test@example.test',
  SMTP_PASS: 'fixture',
  SMTP_FROM: 'test@example.test',
});

jest.unstable_mockModule('../../server/db.js', () => ({
  query,
  pool,
}));

jest.unstable_mockModule('nodemailer', () => ({
  default: {
    createTransport: () => ({
      sendMail,
    }),
  },
}));

const { createApp } = await import('../../server/app.js');

const email = 'demo@example.test';

const account = {
  name: 'Demo',
  email,
  password: 'Test-only-2026',
};

let api;
let currentIp;

const withHeaders = (req) =>
  req.set('X-Forwarded-For', currentIp).set('X-Real-IP', currentIp);

beforeEach(() => {
  user = null;
  currentIp = nextTestIp();
  otpStore.clear();
  sendMail.mockReset();
  sendMail.mockResolvedValue({ accepted: [email] });
  api = request(createApp(undefined, { env: {} }));
});

test('registration, login, profile, refresh and logout with local test data', async () => {
  await withHeaders(api.post('/api/auth/send-otp'))
    .send({ email })
    .expect(200);

  expect(sendMail).toHaveBeenCalledTimes(1);

  const mail = sendMail.mock.calls[0][0];
  expect(mail.to).toBe(email);

  const code = mail.text.match(/\b\d{6}\b/)[0];

  await withHeaders(api.post('/api/auth/verify-otp'))
    .send({ email, code })
    .expect(200);

  const created = await withHeaders(api.post('/api/auth/register'))
    .send(account)
    .expect(201);

  expect(created.body.user.email).toBe(email);

  await withHeaders(api.post('/api/auth/register'))
    .send(account)
    .expect(409);

  await withHeaders(api.post('/api/auth/send-otp'))
    .send({
      ...account,
      purpose: 'signin',
    })
    .expect(200);

  expect(sendMail).toHaveBeenCalledTimes(2);

  const secondCode = sendMail.mock.calls[1][0].text.match(/\b\d{6}\b/)[0];

  await withHeaders(api.post('/api/auth/verify-otp'))
    .send({
      email,
      code: secondCode,
    })
    .expect(200);

  const login = await withHeaders(api.post('/api/auth/login'))
    .send(account)
    .expect(200);

  const { accessToken, refreshToken } = login.body;

  const me = await withHeaders(api.get('/api/auth/me'))
    .set('Authorization', `Bearer ${accessToken}`)
    .expect(200);

  expect(me.body.user.id).toBe(created.body.user.id);
  expect(me.body.user).not.toHaveProperty('password_hash');

  const renewed = await withHeaders(api.post('/api/auth/refresh'))
    .send({ refreshToken })
    .expect(200);

  const session = {
    refreshToken: renewed.body.refreshToken,
  };

  await withHeaders(api.post('/api/auth/logout')).send(session).expect(200);

  await withHeaders(api.post('/api/auth/refresh')).send(session).expect(401);
});

test('invalid input does not create an account or send mail', async () => {
  await withHeaders(api.post('/api/auth/register')).send({}).expect(400);
  await withHeaders(api.post('/api/auth/register')).send(account).expect(400);
  await withHeaders(api.post('/api/auth/login')).send({}).expect(400);
  await withHeaders(api.get('/api/auth/me'))
    .set('x-test-no-auth', '1')
    .expect(401);
  await withHeaders(api.post('/api/auth/refresh')).send({}).expect(400);
  await withHeaders(api.post('/api/auth/send-otp'))
    .send({ email: 'bad' })
    .expect(400);

  expect(sendMail).not.toHaveBeenCalled();
  expect(user).toBeNull();
});

test('incomplete requests return a client error before sending mail', async () => {
  for (const [path, body] of [
    ['register', { ...account, email: 'invalid' }],
    ['register', { ...account, password: 'x' }],
    ['login', { email }],
    ['google', {}],
    ['verify-otp', {}],
    ['verify-otp', { email, code: '12' }],
    ['verify-otp', { email, code: '123456' }],
  ]) {
    await withHeaders(api.post(`/api/auth/${path}`)).send(body).expect(400);
  }

  expect(sendMail).not.toHaveBeenCalled();
});
