import {
  test,
  expect,
  jest,
  beforeEach
} from '@jest/globals';

import request from 'supertest';


const sendMail = jest.fn();

let user;


const query = jest.fn(async (sql, args = []) => {
  const text = sql.trim();

  if (text.startsWith('CREATE ')) {
    return { rows: [] };
  }

  if (text.startsWith('SELECT ')) {
    const key = text.includes('LOWER(email)')
      ? 'email'
      : 'id';

    return {
      rows: user && user[key] === args[0]
        ? [user]
        : []
    };
  }

  if (text.startsWith('INSERT INTO users')) {
    const [
      id,
      name,
      email,
      password_hash,
      role
    ] = args;

    user = {
      id,
      name,
      email,
      password_hash,
      role,
      email_verified: true
    };

    return {
      rows: [user]
    };
  }

  if (
    text.startsWith('UPDATE users SET refresh_token')
    && user
  ) {
    user.refresh_token = text.includes('= NULL')
      ? null
      : args[0];

    return { rows: [] };
  }

  throw new Error('Unexpected query in test');
});


delete process.env.DATABASE_URL;

Object.assign(process.env, {
  SMTP_HOST: 'smtp.invalid',
  SMTP_USER: 'test@example.test',
  SMTP_PASS: 'fixture'
});


jest.unstable_mockModule(
  '../../server/db.js',
  () => ({ query })
);


jest.unstable_mockModule('nodemailer', () => ({
  default: {
    createTransport: () => ({
      sendMail
    })
  }
}));


const { createApp } = await import(
  '../../server/app.js'
);


const email = 'demo@example.test';

const account = {
  name: 'Demo',
  email,
  password: 'Test-only-2026'
};

let api;


beforeEach(() => {
  user = null;

  sendMail.mockClear();

  api = request(createApp());
});


test('registration, login, profile, refresh and logout with local test data', async () => {
  await api
    .post('/api/auth/send-otp')
    .send({ email })
    .expect(200);

  expect(sendMail).toHaveBeenCalledTimes(1);

  const mail = sendMail.mock.calls[0][0];

  expect(mail.to).toBe(email);

  const code = mail.text.match(/\b\d{6}\b/)[0];

  await api
    .post('/api/auth/verify-otp')
    .send({ email, code })
    .expect(200);

  const created = await api
    .post('/api/auth/register')
    .send(account)
    .expect(201);

  expect(created.body.user.email).toBe(email);

  await api
    .post('/api/auth/register')
    .send(account)
    .expect(409);

  await api
    .post('/api/auth/send-otp')
    .send({
      ...account,
      purpose: 'signin'
    })
    .expect(200);

  expect(sendMail).toHaveBeenCalledTimes(2);

  const secondCode = sendMail
    .mock.calls[1][0]
    .text.match(/\b\d{6}\b/)[0];

  await api
    .post('/api/auth/verify-otp')
    .send({
      email,
      code: secondCode
    })
    .expect(200);

  const login = await api
    .post('/api/auth/login')
    .send(account)
    .expect(200);

  const {
    accessToken,
    refreshToken
  } = login.body;

  const me = await api
    .get('/api/auth/me')
    .set('Authorization', 'Bearer ' + accessToken)
    .expect(200);

  expect(me.body.user.id).toBe(created.body.user.id);

  expect(me.body.user).not.toHaveProperty('password_hash');

  const renewed = await api
    .post('/api/auth/refresh')
    .send({ refreshToken })
    .expect(200);

  const session = {
    refreshToken: renewed.body.refreshToken
  };

  await api
    .post('/api/auth/logout')
    .send(session)
    .expect(200);

  await api
    .post('/api/auth/refresh')
    .send(session)
    .expect(401);
});


test('invalid input does not create an account or send mail', async () => {
  await api
    .post('/api/auth/register')
    .send({})
    .expect(400);

  await api
    .post('/api/auth/register')
    .send(account)
    .expect(400);

  await api
    .post('/api/auth/login')
    .send({})
    .expect(400);

  await api
    .get('/api/auth/me')
    .expect(401);

  await api
    .post('/api/auth/refresh')
    .send({})
    .expect(400);

  await api
    .post('/api/auth/send-otp')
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
    ['verify-otp', { email, code: '123456' }]
  ]) {
    await api
      .post('/api/auth/' + path)
      .send(body)
      .expect(400);
  }

  expect(sendMail).not.toHaveBeenCalled();
});