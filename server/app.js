import crypto from 'crypto';
import express from 'express';
import cors from 'cors';
<<<<<<< HEAD
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { OAuth2Client } from 'google-auth-library';
import { query } from './db.js';
import { ensureWorkpulseSchema } from './workpulse-db.js';
=======
import projectRoutes from './routes/projectRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import { jsonError } from './management.js';
import { requestLogger, apiNotFound, errorHandler } from './middleware/http.js';
import { aiRateLimit } from './middleware/aiRateLimit.js';
import { validateAssist, createAssist } from './controllers/aiController.js';
>>>>>>> 0a967758ad2528a0d055d75b6fc01be502aa1579

const app = express();

<<<<<<< HEAD
const JWT_SECRET = process.env.JWT_SECRET || 'dev_workpulse_jwt_secret_change_in_prod';
const JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || 'dev_workpulse_refresh_secret_change_in_prod';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const ADMIN_EMAILS = String(process.env.ADMIN_EMAILS || 'motiur0883@gmail.com')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID || undefined);
=======
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '..', 'dist');
const dbFilePath = process.env.WORKPULSE_DB_FILE || path.resolve(__dirname, 'workpulse-db.json');
>>>>>>> 0a967758ad2528a0d055d75b6fc01be502aa1579

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OTP_TTL_MS = 5 * 60 * 1000;
const otpStore = new Map();

function resolveRole(email, requestedRole = 'member') {
  const normalized = String(email || '').trim().toLowerCase();
  if (
    ADMIN_EMAILS.includes(normalized) ||
    String(requestedRole || '').trim().toLowerCase() === 'admin'
  ) {
    return 'admin';
  }
  return String(requestedRole || 'member').trim() || 'member';
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !String(storedHash).includes(':')) return false;
  const [salt, originalHex] = String(storedHash).split(':');
  const derivedBuf = crypto.scryptSync(String(password), salt, 64);
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (derivedBuf.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, originalBuf);
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function signToken(payload, secret, expiresInSeconds) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(
    JSON.stringify({
      ...payload,
      iat: now,
      exp: now + expiresInSeconds,
    })
  );
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${body}.${signature}`;
}

function verifyToken(token, secret) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  if (signature !== expectedSig) return null;

  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!decoded.exp || Math.floor(Date.now() / 1000) >= decoded.exp) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function formatNameFromEmail(email) {
  const rawName = String(email || '').split('@')[0] || 'WorkPulse Member';
  return (
    rawName
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
      .trim() || 'WorkPulse Member'
  );
}

function generateSixDigitOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function trySendEmailViaSmtp({ to, code, purpose }) {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user;

  if (!host || !user || !pass || !from) {
    return { sent: false };
  }

  try {
    const nodemailerMod = await import('nodemailer');
    const nodemailer = nodemailerMod.default || nodemailerMod;
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });

    await transporter.sendMail({
      from,
      to,
      subject:
        purpose === 'signin'
          ? 'Your WorkPulse Sign-In Verification Code'
          : 'Your WorkPulse Email Verification Code',
      text: `Your 6-digit verification code is ${code}. It expires in 5 minutes.`,
      html: `<p>Your 6-digit verification code is <strong>${code}</strong>. It expires in 5 minutes.</p>`,
    });

    return { sent: true };
  } catch (err) {
    console.warn('[WorkPulse SMTP] Failed to send email:', err?.message || err);
    return { sent: false };
  }
}

async function issueAuthSession(userRow) {
  const role = resolveRole(userRow.email, userRow.role);
  const safeUser = {
    id: userRow.id,
    name: userRow.name || formatNameFromEmail(userRow.email),
    email: String(userRow.email).toLowerCase(),
    role,
    avatar: userRow.avatar || '',
    provider: userRow.provider || 'email',
    emailVerified: Boolean(userRow.email_verified ?? userRow.emailVerified ?? true),
  };

  const accessToken = signToken(
    { sub: safeUser.id, email: safeUser.email, role: safeUser.role },
    JWT_SECRET,
    60 * 60 * 24
  );
  const refreshToken = signToken(
    { sub: safeUser.id, email: safeUser.email, type: 'refresh' },
    JWT_REFRESH_SECRET,
    60 * 60 * 24 * 7
  );

  await query(
    `UPDATE users SET refresh_token = $1, last_login_at = NOW(), updated_at = NOW() WHERE id = $2`,
    [refreshToken, safeUser.id]
  );

  return { user: safeUser, accessToken, refreshToken };
}

<<<<<<< HEAD
async function findUserByEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  const res = await query(
    `SELECT id, name, email, password_hash, role, avatar, provider, email_verified
     FROM users
     WHERE LOWER(email) = $1
     LIMIT 1`,
    [normalized]
=======
export function createApp(clientUrl, aiOptions = {}) {
  const app = express();
  app.use(requestLogger);

  const allowedOrigins = Array.isArray(clientUrl)
    ? clientUrl.filter(Boolean)
    : [clientUrl].filter(Boolean);

  app.use(
    cors({
      origin: allowedOrigins.length > 0 ? allowedOrigins : true,
      credentials: true,
    })
>>>>>>> 0a967758ad2528a0d055d75b6fc01be502aa1579
  );
  return res.rows[0] || null;
}

async function attachUser(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      req.user = null;
      return next();
    }

<<<<<<< HEAD
    const decoded = verifyToken(token, JWT_SECRET);
    if (!decoded?.sub) {
      req.user = null;
      return next();
    }
=======
  app.post('/api/ai/assist', aiRateLimit(), validateAssist, createAssist(aiOptions));

  app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
  });
  app.locals.projects = new Map();
  app.locals.tasks = new Map();
>>>>>>> 0a967758ad2528a0d055d75b6fc01be502aa1579

    const res = await query(
      `SELECT id, name, email, role, avatar, provider, email_verified
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [decoded.sub]
    );

    if (!res.rows[0]) {
      req.user = null;
      return next();
    }

<<<<<<< HEAD
    const u = res.rows[0];
    req.user = {
      id: u.id,
      name: u.name,
      email: u.email,
      role: resolveRole(u.email, u.role),
      avatar: u.avatar || '',
      provider: u.provider || 'email',
      emailVerified: Boolean(u.email_verified),
    };
    return next();
  } catch {
    req.user = null;
    return next();
  }
}

app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  })
);

const allowedOrigins = String(
  process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173'
)
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, true);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '1mb' }));

app.use(
  '/api',
  rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down and try again.' },
  })
);

app.get('/health', async (_req, res) => {
  try {
    await query('SELECT 1');
    return res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    return res.status(500).json({ status: 'error', error: err?.message || 'DB error' });
  }
});

app.get('/api/health', async (_req, res) => {
  try {
    await query('SELECT 1');
    return res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    return res.status(500).json({ status: 'error', error: err?.message || 'DB error' });
  }
});

app.post('/api/auth/send-otp', async (req, res) => {
  try {
    await ensureWorkpulseSchema();

    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const purpose = req.body?.purpose === 'signin' ? 'signin' : 'register';

=======
  // 1. Send 6-digit email verification code
  app.post('/api/auth/send-otp', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
>>>>>>> 0a967758ad2528a0d055d75b6fc01be502aa1579
    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const existingUser = await findUserByEmail(email);

    if (purpose === 'signin') {
      if (!existingUser) {
        return res.status(404).json({
          error:
            'This email is not registered yet. Please create an account first or sign in with Google.',
        });
      }

      if (existingUser.provider === 'google' && !existingUser.password_hash) {
        return res.status(400).json({
          error:
            'This account uses Google Sign-In. Please click "Sign in with Google".',
        });
      }

      if (password) {
        if (password.length < 6) {
          return res
            .status(400)
            .json({ error: 'Password must be at least 6 characters long.' });
        }
        if (!verifyPassword(password, existingUser.password_hash)) {
          return res
            .status(401)
            .json({ error: 'Invalid email or password. Please try again.' });
        }
      }
    } else if (purpose === 'register' && existingUser) {
      return res.status(409).json({
        error: 'An account with this email already exists. Please sign in.',
      });
    }

    const code = generateSixDigitOtp();
    const expiresAt = Date.now() + OTP_TTL_MS;

    const smtpResult = await trySendEmailViaSmtp({ to: email, code, purpose });
    if (!smtpResult.sent) {
      return res.status(503).json({
        error:
          'Email service is not configured yet. Please set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM in .env.',
      });
    }

    otpStore.set(email, {
      code,
      purpose,
      expiresAt,
      verified: false,
    });

<<<<<<< HEAD
    return res.json({
=======
    const smtpResult = await trySendEmailViaSmtp({ to: email, code });
    const isProd = process.env.NODE_ENV === 'production';

    if (!smtpResult.sent && !isProd) {
      console.warn(JSON.stringify({ event: 'otp_delivery_unavailable' }));
    }

    return res.status(200).json({
>>>>>>> 0a967758ad2528a0d055d75b6fc01be502aa1579
      ok: true,
      email,
      expiresInSeconds: 300,
      emailSent: true,
      message: `6-digit verification code sent to ${email}. Check your inbox or spam folder.`,
    });
  } catch (err) {
    console.error('[POST /api/auth/send-otp]', err);
    return res
      .status(500)
      .json({ error: 'Failed to send verification code. Please try again.' });
  }
});

app.post('/api/auth/verify-otp', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();

    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    if (!/^\d{6}$/.test(code)) {
      return res
        .status(400)
        .json({ error: 'Please enter the 6-digit verification code.' });
    }

    const record = otpStore.get(email);
    if (!record || !record.code) {
      return res.status(400).json({
        error: 'No verification code found. Please request a new code.',
      });
    }

    if (Date.now() > record.expiresAt) {
      otpStore.delete(email);
      return res.status(400).json({
        error: 'Verification code expired. Please request a new code.',
      });
    }

    if (record.code !== code) {
      return res.status(400).json({
        error: 'Invalid 6-digit verification code. Please check and try again.',
      });
    }

    otpStore.set(email, {
      ...record,
      verified: true,
      verifiedAt: Date.now(),
    });

    return res.json({
      ok: true,
      email,
      emailVerified: true,
      message: 'Email ownership verified successfully.',
    });
  } catch (err) {
    console.error('[POST /api/auth/verify-otp]', err);
    return res
      .status(500)
      .json({ error: 'Failed to verify code. Please try again.' });
  }
});

app.post('/api/auth/register', async (req, res) => {
  try {
    await ensureWorkpulseSchema();

    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const role = resolveRole(email, req.body?.role || 'member');

    if (!name || !email || !password) {
      return res
        .status(400)
        .json({ error: 'Name, email, and password are required.' });
    }

    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    if (password.length < 6) {
      return res
        .status(400)
        .json({ error: 'Password must be at least 6 characters long.' });
    }

    const existing = await findUserByEmail(email);
    if (existing) {
      return res.status(409).json({
        error: 'An account with this email already exists. Please sign in.',
      });
    }

    const otpRecord = otpStore.get(email);
    const otpVerified = Boolean(
      otpRecord?.verified && Date.now() <= (otpRecord?.expiresAt || 0) + 15 * 60 * 1000
    );

    if (!otpVerified && !req.body?.emailVerified) {
      return res.status(400).json({
        error:
          'Please verify your email address with the 6-digit code before creating your account.',
      });
    }

    const passwordHash = hashPassword(password);
    const id = `user-${crypto.randomUUID()}`;

    const insertRes = await query(
      `INSERT INTO users (id, name, email, password_hash, role, provider, email_verified)
       VALUES ($1, $2, $3, $4, $5, 'email', TRUE)
       RETURNING id, name, email, role, avatar, provider, email_verified`,
      [id, name, email, passwordHash, role]
    );

    otpStore.delete(email);
    const session = await issueAuthSession(insertRes.rows[0]);
    return res.status(201).json({ ok: true, ...session });
  } catch (err) {
    console.error('[POST /api/auth/register]', err);
    return res
      .status(500)
      .json({ error: 'Registration failed. Please try again.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    await ensureWorkpulseSchema();

    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    if (!password || password.length < 6) {
      return res
        .status(400)
        .json({ error: 'Password must be at least 6 characters long.' });
    }

    const userRow = await findUserByEmail(email);
    if (!userRow) {
      return res.status(404).json({
        error:
          'This email is not registered yet. Please create an account first or sign in with Google.',
      });
    }

    if (userRow.provider === 'google' && !userRow.password_hash) {
      return res.status(400).json({
        error:
          'This account uses Google Sign-In. Please click "Sign in with Google".',
      });
    }

    if (!verifyPassword(password, userRow.password_hash)) {
      return res
        .status(401)
        .json({ error: 'Invalid email or password. Please try again.' });
    }

    const session = await issueAuthSession(userRow);
    return res.json({ ok: true, ...session });
  } catch (err) {
    console.error('[POST /api/auth/login]', err);
    return res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

app.post('/api/auth/google', async (req, res) => {
  try {
    await ensureWorkpulseSchema();

    const credential = String(req.body?.credential || '').trim();
    const requestedRole = String(req.body?.role || 'member').trim();

    if (!credential) {
      return res
        .status(400)
        .json({ error: 'Google credential is missing. Please try again.' });
    }

    let payload = null;

    if (GOOGLE_CLIENT_ID) {
      const ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: GOOGLE_CLIENT_ID,
      });
      payload = ticket.getPayload();
    } else {
      const parts = credential.split('.');
      if (parts.length === 3) {
        payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      }
    }

    const email = String(payload?.email || '').trim().toLowerCase();
    if (!email || !EMAIL_REGEX.test(email)) {
      return res
        .status(400)
        .json({ error: 'Could not read a valid email from Google account.' });
    }

    const name = String(payload?.name || '').trim() || formatNameFromEmail(email);
    const avatar = String(payload?.picture || '').trim();
    const emailVerified = payload?.email_verified !== false;
    const role = resolveRole(email, requestedRole);

    let userRow = await findUserByEmail(email);

    if (userRow) {
      const updatedRes = await query(
        `UPDATE users
         SET name = COALESCE(NULLIF($1, ''), name),
             avatar = COALESCE(NULLIF($2, ''), avatar),
             role = $3,
             provider = 'google',
             email_verified = $4,
             updated_at = NOW()
         WHERE id = $5
         RETURNING id, name, email, role, avatar, provider, email_verified`,
        [name, avatar, resolveRole(email, userRow.role || role), emailVerified, userRow.id]
      );
      userRow = updatedRes.rows[0];
    } else {
      const id = `google-${payload?.sub || crypto.randomUUID()}`;
      const insertedRes = await query(
        `INSERT INTO users (id, name, email, password_hash, role, avatar, provider, email_verified)
         VALUES ($1, $2, $3, NULL, $4, $5, 'google', $6)
         RETURNING id, name, email, role, avatar, provider, email_verified`,
        [id, name, email, role, avatar, emailVerified]
      );
      userRow = insertedRes.rows[0];
    }

<<<<<<< HEAD
    const session = await issueAuthSession(userRow);
    return res.json({ ok: true, ...session });
  } catch (err) {
    console.error('[POST /api/auth/google]', err);
    return res.status(401).json({
      error:
        err?.message || 'Google authentication failed. Please check Client ID and origin.',
=======
    const storedUser = usersByEmail.get(email);
    const record = upsertOnlineUser({
      email,
      name: req.body?.name || storedUser?.name,
      role: req.body?.role || req.headers['x-user-role'] || storedUser?.role || 'member',
      provider: storedUser?.provider || 'email',
    });

    broadcastOnlineUsers();
    return res.status(200).json({
      ok: true,
      user: record,
      ...getOnlineSnapshot(),
    });
  });

  // 7. Logout & remove from online users
  app.post('/api/auth/logout', (req, res) => {
    const email = normalizeEmail(
      req.body?.email || req.headers['x-user-email'] || req.query?.email || ''
    );
    const removed = email ? removeOnlineUser(email) : false;
    if (removed) {
      broadcastOnlineUsers();
    }
    return res.status(200).json({ ok: true, ...getOnlineSnapshot() });
  });

  // 8. Fetch current online users snapshot
  app.get('/api/online-users', (req, res) => {
    return res.status(200).json(getOnlineSnapshot());
  });

  // Real-Time Server-Sent Events (SSE) stream
  app.get('/api/live/stream', (req, res) => {
    const queryEmail = normalizeEmail(req.query?.email);
    const queryName = String(req.query?.name || '').trim();
    const queryRole = String(req.query?.role || '').trim();

    if (queryEmail) {
      const storedUser = usersByEmail.get(queryEmail);
      upsertOnlineUser({
        email: queryEmail,
        name: queryName || storedUser?.name,
        role: queryRole || storedUser?.role || 'member',
        provider: storedUser?.provider || 'email',
      });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    sendToSubscriber(res, 'connected', { ok: true, at: Date.now() });
    sendToSubscriber(res, 'online-users', {
      ...getOnlineSnapshot(),
      timestamp: Date.now(),
    });

    liveSubscribers.add(res);

    if (queryEmail) {
      broadcastOnlineUsers();
    }

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        liveSubscribers.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      liveSubscribers.delete(res);
    });
  });

  // Projects API
  app.get('/api/projects', (req, res) => {
    return res.status(200).json(projectsStore);
  });

  app.post('/api/projects', (req, res) => {
    const body = req.body || {};
    const projectTitle = String(body.name || body.title || 'Untitled Project').trim();
    const newProject = {
      id: body.id || `proj-${crypto.randomUUID()}`,
      name: projectTitle,
      title: projectTitle,
      category: String(body.category || 'General').trim(),
      progress: Number.isFinite(Number(body.progress)) ? Number(body.progress) : 0,
      status: String(body.status || 'In Progress').trim(),
      userId: String(body.userId || '').trim(),
      userEmail: normalizeEmail(body.userEmail || body.email || ''),
      assignee: String(body.assignee || body.userName || 'Team Member').trim(),
      updatedAt: new Date().toISOString(),
    };

    projectsStore.unshift(newProject);
    saveDbToDisk();
    broadcastLiveEvent({ entity: 'project', action: 'created', item: newProject });
    return res.status(201).json(newProject);
  });

  app.put('/api/projects/:id', (req, res) => {
    const { id } = req.params;
    const idx = projectsStore.findIndex((p) => String(p.id) === String(id));
    if (idx === -1) {
      return res.status(404).json({ error: 'Project not found.' });
    }
    const updated = {
      ...projectsStore[idx],
      ...(req.body || {}),
      updatedAt: new Date().toISOString(),
    };
    projectsStore[idx] = updated;
    saveDbToDisk();
    broadcastLiveEvent({ entity: 'project', action: 'updated', item: updated });
    return res.status(200).json(updated);
  });

  app.delete('/api/projects/:id', (req, res) => {
    const { id } = req.params;
    const idx = projectsStore.findIndex((p) => String(p.id) === String(id));
    if (idx === -1) {
      return res.status(404).json({ error: 'Project not found.' });
    }
    projectsStore.splice(idx, 1);
    saveDbToDisk();
    broadcastLiveEvent({ entity: 'project', action: 'deleted', id });
    return res.status(200).json({ ok: true, id });
  });

  // Tasks API
  app.get('/api/tasks', (req, res) => {
    return res.status(200).json(tasksStore);
  });

  app.post('/api/tasks', (req, res) => {
    const body = req.body || {};
    const taskTitle = String(body.title || body.name || 'Untitled Task').trim();
    const newTask = {
      id: body.id || `task-${crypto.randomUUID()}`,
      title: taskTitle,
      projectName: String(body.projectName || body.project || 'General').trim(),
      status: String(body.status || 'In Progress').trim(),
      completed: Boolean(body.completed),
      userId: String(body.userId || '').trim(),
      userEmail: normalizeEmail(body.userEmail || body.email || ''),
      assignee: String(body.assignee || body.userName || 'Team Member').trim(),
      updatedAt: new Date().toISOString(),
    };

    tasksStore.unshift(newTask);
    saveDbToDisk();
    broadcastLiveEvent({ entity: 'task', action: 'created', item: newTask });
    return res.status(201).json(newTask);
  });

  app.put('/api/tasks/:id', (req, res) => {
    const { id } = req.params;
    const idx = tasksStore.findIndex((t) => String(t.id) === String(id));
    if (idx === -1) {
      return res.status(404).json({ error: 'Task not found.' });
    }
    const updated = {
      ...tasksStore[idx],
      ...(req.body || {}),
      updatedAt: new Date().toISOString(),
    };
    tasksStore[idx] = updated;
    saveDbToDisk();
    broadcastLiveEvent({ entity: 'task', action: 'updated', item: updated });
    return res.status(200).json(updated);
  });

  app.patch('/api/tasks/:id/status', (req, res) => {
    const { id } = req.params;
    const idx = tasksStore.findIndex((t) => String(t.id) === String(id));
    if (idx === -1) {
      return res.status(404).json({ error: 'Task not found.' });
    }
    const nextStatus = String(req.body?.status || 'In Progress').trim();
    const updated = {
      ...tasksStore[idx],
      status: nextStatus,
      completed: ['completed', 'done', 'shipped'].includes(nextStatus.toLowerCase()),
      updatedAt: new Date().toISOString(),
    };
    tasksStore[idx] = updated;
    saveDbToDisk();
    broadcastLiveEvent({ entity: 'task', action: 'status-updated', item: updated });
    return res.status(200).json(updated);
  });

  // Admin-only task deletion
  app.delete('/api/tasks/:id', (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({
        error: 'Only administrators can delete tasks.',
      });
    }

    const { id } = req.params;
    const idx = tasksStore.findIndex((t) => String(t.id) === String(id));
    if (idx === -1) {
      return res.status(404).json({ error: 'Task not found.' });
    }
    const removedTask = tasksStore[idx];
    tasksStore.splice(idx, 1);
    saveDbToDisk();
    broadcastLiveEvent({ entity: 'task', action: 'deleted', id, item: removedTask });
    return res.status(200).json({ ok: true, id });
  });

  app.use('/api', apiNotFound);

  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));

    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path === '/health') {
        return next();
      }
      return res.sendFile(path.join(distDir, 'index.html'));
>>>>>>> 0a967758ad2528a0d055d75b6fc01be502aa1579
    });
  }
});

<<<<<<< HEAD
app.post('/api/auth/refresh', async (req, res) => {
  try {
    const refreshToken = String(req.body?.refreshToken || '').trim();
    if (!refreshToken) {
      return res.status(400).json({ error: 'Refresh token is required.' });
    }

    const decoded = verifyToken(refreshToken, JWT_REFRESH_SECRET);
    if (!decoded?.sub) {
      return res.status(401).json({ error: 'Invalid or expired refresh token.' });
    }

    const found = await query(
      `SELECT id, name, email, role, avatar, provider, email_verified, refresh_token
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [decoded.sub]
    );

    const userRow = found.rows[0];
    if (!userRow || userRow.refresh_token !== refreshToken) {
      return res.status(401).json({ error: 'Refresh token is no longer active.' });
    }

    const session = await issueAuthSession(userRow);
    return res.json({ ok: true, ...session });
  } catch (err) {
    console.error('[POST /api/auth/refresh]', err);
    return res.status(500).json({ error: 'Could not refresh session.' });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  try {
    const refreshToken = String(req.body?.refreshToken || '').trim();
    if (refreshToken) {
      await query(
        `UPDATE users SET refresh_token = NULL, updated_at = NOW() WHERE refresh_token = $1`,
        [refreshToken]
      );
    }
  } catch {
    // Ignore errors on logout
  }
  return res.json({ ok: true });
});

app.use('/api', attachUser);

app.get('/api/auth/me', (req, res) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  return res.json({ ok: true, user: req.user });
});

app.use((err, _req, res, _next) => {
  console.error('[Unhandled Server Error]', err);
  return res.status(500).json({ error: 'Internal server error' });
});

export function createApp() {
=======
  app.use(jsonError, errorHandler);
>>>>>>> 0a967758ad2528a0d055d75b6fc01be502aa1579
  return app;
}

export default app;