import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { OAuth2Client } from 'google-auth-library';
import { query } from './db.js';
import { ensureWorkpulseSchema } from './workpulse-db.js';
import projectRoutes from './routes/projectRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import teamRoutes from './routes/teamRoutes.js';
import { jsonError } from './management.js';
import { requestLogger, apiNotFound, errorHandler } from './middleware/http.js';
import { aiRateLimit } from './middleware/aiRateLimit.js';
import { validateAssist, createAssist } from './controllers/aiController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '..', 'dist');

const JWT_SECRET =
  process.env.JWT_SECRET || 'dev_workpulse_jwt_secret_change_in_prod';
const JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET ||
  'dev_workpulse_refresh_secret_change_in_prod';
const GOOGLE_CLIENT_ID = String(process.env.GOOGLE_CLIENT_ID || '').trim();
const ADMIN_EMAILS = String(process.env.ADMIN_EMAILS || 'motiur0883@gmail.com')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID || undefined);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OTP_TTL_MS = 5 * 60 * 1000;
const RESET_TTL_MS = 15 * 60 * 1000;

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function resolveRole(email, requestedRole = 'member') {
  const normalized = normalizeEmail(email);
  if (ADMIN_EMAILS.includes(normalized)) {
    return 'admin';
  }
  return String(requestedRole || '').trim().toLowerCase() === 'member'
    ? 'member'
    : 'member';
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

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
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
      jti: crypto.randomUUID(),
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
  return String(crypto.randomInt(100000, 1000000));
}

function parseCookies(req) {
  const raw = req.headers?.cookie;
  if (!raw || typeof raw !== 'string') return {};
  return raw.split(';').reduce((acc, part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return acc;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      acc[key] = decodeURIComponent(val);
    } catch {
      acc[key] = val;
    }
    return acc;
  }, {});
}

function setRefreshCookie(res, refreshToken) {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie('wp_refresh_token', refreshToken, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res) {
  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie('wp_refresh_token', {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/api/auth',
  });
}

async function trySendEmailViaSmtp({ to, code, purpose }) {
  const host = String(process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').trim();
  const from = String(process.env.SMTP_FROM || user).trim();

  if (!host || !user || !pass || !from) {
    return { sent: false, configured: false };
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

    const subject =
      purpose === 'reset'
        ? 'Your WorkPulse Password Reset Code'
        : purpose === 'signin'
          ? 'Your WorkPulse Sign-In Verification Code'
          : 'Your WorkPulse Email Verification Code';

    await transporter.sendMail({
      from,
      to,
      subject,
      text: `Your 6-digit verification code is ${code}. It expires in 5 minutes.`,
      html: `<p>Your 6-digit verification code is <strong>${code}</strong>. It expires in 5 minutes.</p>`,
    });

    return { sent: true, configured: true };
  } catch (err) {
    console.warn('[WorkPulse SMTP] Failed to send email:', err?.message || err);
    return {
      sent: false,
      configured: true,
      reason: err?.message || 'SMTP delivery failed',
    };
  }
}

async function runSqlTransaction(queries) {
  await query('BEGIN');
  try {
    const results = [];
    for (const item of queries) {
      const sql = typeof item === 'string' ? item : item.sql;
      const params = typeof item === 'string' ? [] : item.params || [];
      results.push(await query(sql, params));
    }
    await query('COMMIT');
    return results;
  } catch (err) {
    await query('ROLLBACK').catch(() => {});
    throw err;
  }
}

function buildOpenApiSpec() {
  return {
    openapi: '3.0.3',
    info: {
      title: 'WorkPulse API',
      version: '1.0.0',
      description: 'RESTful API for WorkPulse project and team management.',
    },
    servers: [{ url: '/' }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    paths: {
      '/api/health': {
        get: { summary: 'Health check', responses: { 200: { description: 'OK' } } },
      },
      '/api/auth/register': {
        post: { summary: 'Register with verified OTP', responses: { 201: { description: 'Created' } } },
      },
      '/api/auth/login': {
        post: { summary: 'Sign in with email and password', responses: { 200: { description: 'OK' } } },
      },
      '/api/auth/forgot-password': {
        post: { summary: 'Request password reset code', responses: { 200: { description: 'OK' } } },
      },
      '/api/auth/reset-password': {
        post: { summary: 'Reset password using code', responses: { 200: { description: 'OK' } } },
      },
      '/api/auth/refresh': {
        post: { summary: 'Rotate refresh token', responses: { 200: { description: 'OK' } } },
      },
      '/api/auth/logout': {
        post: { summary: 'Revoke session and logout', responses: { 200: { description: 'OK' } } },
      },
      '/api/auth/me': {
        get: {
          summary: 'Get authenticated profile',
          security: [{ bearerAuth: [] }],
          responses: { 200: { description: 'OK' }, 401: { description: 'Unauthorized' } },
        },
      },
      '/api/projects': {
        get: {
          summary: 'List projects (supports page, limit, search)',
          security: [{ bearerAuth: [] }],
          responses: { 200: { description: 'OK' } },
        },
      },
      '/api/tasks': {
        get: {
          summary: 'List tasks (supports page, limit, status, priority, search)',
          security: [{ bearerAuth: [] }],
          responses: { 200: { description: 'OK' } },
        },
      },
      '/api/team': {
        get: {
          summary: 'List team members',
          security: [{ bearerAuth: [] }],
          responses: { 200: { description: 'OK' } },
        },
      },
    },
  };
}

export function createApp(clientUrl, options = {}) {
  const app = express();
  const otpStore = new Map();
  const resetStore = new Map();
  const revokedJtis = new Set();

  const { healthQuery = query, ...aiOptions } = options;

  app.set('trust proxy', 1);
  app.use(requestLogger);

  app.use(
    helmet({
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: [
            "'self'",
            "'unsafe-inline'",
            'https://accounts.google.com',
            'https://apis.google.com',
          ],
          scriptSrcElem: [
            "'self'",
            "'unsafe-inline'",
            'https://accounts.google.com',
            'https://apis.google.com',
          ],
          styleSrc: [
            "'self'",
            "'unsafe-inline'",
            'https://accounts.google.com',
            'https://fonts.googleapis.com',
          ],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          frameSrc: ["'self'", 'https://accounts.google.com'],
          connectSrc: [
            "'self'",
            'https://accounts.google.com',
            'https://oauth2.googleapis.com',
            'https://workpulse-app-2026.onrender.com',
            'https://workpulse-backend.onrender.com',
            'https://workpulse-wq7q.onrender.com',
            'http://localhost:5000',
            'http://127.0.0.1:5000',
          ],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        },
      },
    })
  );

  const allowedOrigins = String(
    process.env.CORS_ORIGINS ||
      'https://workpulse-app-2026.onrender.com,https://workpulse-wq7q.onrender.com,http://localhost:5173,http://localhost:5174,http://localhost:5175,http://127.0.0.1:5173'
  )
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (clientUrl && !allowedOrigins.includes(clientUrl)) {
    allowedOrigins.push(clientUrl);
  }

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        const err = new Error(`Origin ${origin} is not allowed by CORS policy.`);
        err.status = 403;
        return callback(err);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Too many authentication attempts. Please try again after 15 minutes.',
    },
  });

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down and try again.' },
  });

  app.use('/api/auth', authLimiter);
  app.use('/auth', authLimiter);
  app.use('/api', apiLimiter);

  app.locals.projects = new Map();
  app.locals.tasks = new Map();
  app.locals.team = new Map();

  async function issueAuthSession(userRow) {
    const role = resolveRole(userRow.email, userRow.role);
    const safeUser = {
      id: userRow.id,
      name: userRow.name || formatNameFromEmail(userRow.email),
      email: normalizeEmail(userRow.email),
      role,
      avatar: userRow.avatar || '',
      provider: userRow.provider || 'email',
      emailVerified: Boolean(
        userRow.email_verified ?? userRow.emailVerified ?? true
      ),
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
      [hashToken(refreshToken), safeUser.id]
    );

    return { user: safeUser, accessToken, refreshToken };
  }

  async function findUserByEmail(email) {
    const normalized = normalizeEmail(email);
    const res = await query(
      `SELECT id, name, email, password_hash, role, avatar, provider, email_verified
       FROM users
       WHERE LOWER(email) = $1
       LIMIT 1`,
      [normalized]
    );
    return res.rows[0] || null;
  }

  async function attachUser(req, _res, next) {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';
      if (!token) {
        req.user = null;
        return next();
      }

      const decoded = verifyToken(token, JWT_SECRET);
      if (!decoded?.sub || (decoded.jti && revokedJtis.has(decoded.jti))) {
        req.user = null;
        return next();
      }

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
      req.authJti = decoded.jti || null;
      return next();
    } catch {
      req.user = null;
      return next();
    }
  }

  app.get('/health', async (_req, res) => {
    try {
      await healthQuery('SELECT 1');
      return res.json({ status: 'ok', database: 'connected' });
    } catch (err) {
      return res
        .status(500)
        .json({ status: 'error', error: err?.message || 'DB error' });
    }
  });

  app.get('/api/health', async (_req, res) => {
    try {
      await healthQuery('SELECT 1');
      return res.json({ status: 'ok', database: 'connected' });
    } catch (err) {
      return res
        .status(500)
        .json({ status: 'error', error: err?.message || 'DB error' });
    }
  });

  app.get('/api/openapi.json', (_req, res) => {
    return res.json(buildOpenApiSpec());
  });

  app.get('/api/docs', (_req, res) => {
    res.type('html').send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>WorkPulse API Docs</title>
    <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
    <script>
      window.ui = SwaggerUIBundle({ url: '/api/openapi.json', dom_id: '#swagger-ui' });
    </script>
  </body>
</html>`);
  });

  async function handleSendOtp(req, res) {
    try {
      await ensureWorkpulseSchema();

      const email = normalizeEmail(req.body?.email);
      const password = String(req.body?.password || '');
      const purpose = req.body?.purpose === 'signin' ? 'signin' : 'register';

      if (!email || !EMAIL_REGEX.test(email)) {
        return res
          .status(400)
          .json({ error: 'Please enter a valid email address.' });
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
        if (!smtpResult.configured) {
          return res.status(503).json({
            error:
              'Email service is not configured yet. Please set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM in .env.',
          });
        }
        return res.status(502).json({
          error: `Could not deliver verification email (${smtpResult.reason}). Please check your Gmail App Password and SMTP settings.`,
        });
      }

      otpStore.set(email, {
        code,
        purpose,
        expiresAt,
        verified: false,
      });

      return res.json({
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
  }

  async function handleVerifyOtp(req, res) {
    try {
      const email = normalizeEmail(req.body?.email);
      const code = String(req.body?.code || '').trim();

      if (!email || !EMAIL_REGEX.test(email)) {
        return res
          .status(400)
          .json({ error: 'Please enter a valid email address.' });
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
  }

  async function handleForgotPassword(req, res) {
    try {
      await ensureWorkpulseSchema();
      const email = normalizeEmail(req.body?.email);
      if (!email || !EMAIL_REGEX.test(email)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }

      const existingUser = await findUserByEmail(email);
      if (!existingUser) {
        return res.json({
          ok: true,
          message: 'If this email is registered, a reset code has been sent.',
        });
      }

      const code = generateSixDigitOtp();
      const expiresAt = Date.now() + RESET_TTL_MS;
      const smtpResult = await trySendEmailViaSmtp({ to: email, code, purpose: 'reset' });
      if (!smtpResult.sent) {
        return res.status(smtpResult.configured ? 502 : 503).json({
          error: smtpResult.configured
            ? `Could not deliver reset email (${smtpResult.reason}).`
            : 'Email service is not configured yet.',
        });
      }

      resetStore.set(email, { codeHash: hashToken(code), expiresAt });
      return res.json({
        ok: true,
        expiresInSeconds: 900,
        message: 'Password reset code sent to your email.',
      });
    } catch (err) {
      console.error('[POST /api/auth/forgot-password]', err);
      return res.status(500).json({ error: 'Could not process password reset request.' });
    }
  }

  async function handleResetPassword(req, res) {
    try {
      await ensureWorkpulseSchema();
      const email = normalizeEmail(req.body?.email);
      const code = String(req.body?.code || '').trim();
      const newPassword = String(req.body?.newPassword || '');

      if (!email || !EMAIL_REGEX.test(email) || !/^\d{6}$/.test(code)) {
        return res.status(400).json({ error: 'Valid email and 6-digit code are required.' });
      }
      if (newPassword.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });
      }

      const record = resetStore.get(email);
      if (!record || Date.now() > record.expiresAt) {
        resetStore.delete(email);
        return res.status(400).json({ error: 'Reset code is invalid or expired.' });
      }
      if (record.codeHash !== hashToken(code)) {
        return res.status(400).json({ error: 'Invalid reset code.' });
      }

      const passwordHash = hashPassword(newPassword);
      const updated = await query(
        `UPDATE users
         SET password_hash = $1, refresh_token = NULL, updated_at = NOW()
         WHERE LOWER(email) = $2
         RETURNING id`,
        [passwordHash, email]
      );

      resetStore.delete(email);
      if (!updated.rows[0]) {
        return res.status(404).json({ error: 'Account not found.' });
      }

      return res.json({ ok: true, message: 'Password updated. Please sign in again.' });
    } catch (err) {
      console.error('[POST /api/auth/reset-password]', err);
      return res.status(500).json({ error: 'Failed to reset password.' });
    }
  }

  async function handleRegister(req, res) {
    try {
      await ensureWorkpulseSchema();

      const name = String(req.body?.name || '').trim();
      const email = normalizeEmail(req.body?.email);
      const password = String(req.body?.password || '');
      const role = resolveRole(email, 'member');

      if (!name || !email || !password) {
        return res
          .status(400)
          .json({ error: 'Name, email, and password are required.' });
      }

      if (!EMAIL_REGEX.test(email)) {
        return res
          .status(400)
          .json({ error: 'Please enter a valid email address.' });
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
        otpRecord?.verified &&
          Date.now() <= (otpRecord?.expiresAt || 0) + 15 * 60 * 1000
      );

      if (!otpVerified) {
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
      setRefreshCookie(res, session.refreshToken);
      return res.status(201).json({ ok: true, ...session });
    } catch (err) {
      console.error('[POST /api/auth/register]', err);
      return res
        .status(500)
        .json({ error: 'Registration failed. Please try again.' });
    }
  }

  async function handleLogin(req, res) {
    try {
      await ensureWorkpulseSchema();

      const email = normalizeEmail(req.body?.email);
      const password = String(req.body?.password || '');

      if (!email || !EMAIL_REGEX.test(email)) {
        return res
          .status(400)
          .json({ error: 'Please enter a valid email address.' });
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
      setRefreshCookie(res, session.refreshToken);
      return res.json({ ok: true, ...session });
    } catch (err) {
      console.error('[POST /api/auth/login]', err);
      return res.status(500).json({ error: 'Login failed. Please try again.' });
    }
  }

  async function handleGoogleAuth(req, res) {
    try {
      await ensureWorkpulseSchema();

      const credential = String(req.body?.credential || '').trim();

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
          payload = JSON.parse(
            Buffer.from(parts[1], 'base64url').toString('utf8')
          );
        }
      }

      const email = normalizeEmail(payload?.email);
      if (!email || !EMAIL_REGEX.test(email)) {
        return res
          .status(400)
          .json({ error: 'Could not read a valid email from Google account.' });
      }

      const name =
        String(payload?.name || '').trim() || formatNameFromEmail(email);
      const avatar = String(payload?.picture || '').trim();
      const emailVerified = payload?.email_verified !== false;
      const role = resolveRole(email, 'member');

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
          [name, avatar, role, emailVerified, userRow.id]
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

      const session = await issueAuthSession(userRow);
      setRefreshCookie(res, session.refreshToken);
      return res.json({ ok: true, ...session });
    } catch (err) {
      console.error('[POST /api/auth/google]', err);
      return res.status(401).json({
        error:
          err?.message ||
          'Google authentication failed. Please check Client ID and origin.',
      });
    }
  }

  async function handleRefreshToken(req, res) {
    try {
      const cookies = parseCookies(req);
      const refreshToken = String(
        req.body?.refreshToken || cookies.wp_refresh_token || ''
      ).trim();

      if (!refreshToken) {
        return res.status(400).json({ error: 'Refresh token is required.' });
      }

      const decoded = verifyToken(refreshToken, JWT_REFRESH_SECRET);
      if (!decoded?.sub || (decoded.jti && revokedJtis.has(decoded.jti))) {
        return res
          .status(401)
          .json({ error: 'Invalid or expired refresh token.' });
      }

      const found = await query(
        `SELECT id, name, email, role, avatar, provider, email_verified, refresh_token
         FROM users
         WHERE id = $1
         LIMIT 1`,
        [decoded.sub]
      );

      const userRow = found.rows[0];
      const tokenHash = hashToken(refreshToken);
      const isValidStored =
        userRow &&
        (userRow.refresh_token === tokenHash ||
          userRow.refresh_token === refreshToken);

      if (!isValidStored) {
        return res
          .status(401)
          .json({ error: 'Refresh token is no longer active.' });
      }

      if (decoded.jti) {
        revokedJtis.add(decoded.jti);
      }

      const session = await issueAuthSession(userRow);
      setRefreshCookie(res, session.refreshToken);
      return res.json({ ok: true, ...session });
    } catch (err) {
      console.error('[POST /api/auth/refresh]', err);
      return res.status(500).json({ error: 'Could not refresh session.' });
    }
  }

  async function handleLogout(req, res) {
    try {
      const cookies = parseCookies(req);
      const refreshToken = String(
        req.body?.refreshToken || cookies.wp_refresh_token || ''
      ).trim();

      const authHeader = req.headers.authorization || '';
      const accessToken = authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';
      const decodedAccess = verifyToken(accessToken, JWT_SECRET);
      if (decodedAccess?.jti) {
        revokedJtis.add(decodedAccess.jti);
      }

      const decodedRefresh = verifyToken(refreshToken, JWT_REFRESH_SECRET);
      if (decodedRefresh?.jti) {
        revokedJtis.add(decodedRefresh.jti);
      }

      if (refreshToken) {
        await runSqlTransaction([
          {
            sql: `UPDATE users SET refresh_token = NULL, updated_at = NOW() WHERE refresh_token = $1 OR refresh_token = $2`,
            params: [hashToken(refreshToken), refreshToken],
          },
        ]);
      }
    } catch {
      // Ignore errors on logout
    }
    clearRefreshCookie(res);
    return res.json({ ok: true });
  }

  function handleGetMe(req, res) {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    return res.json({ ok: true, user: req.user });
  }

  app.post('/api/auth/send-otp', handleSendOtp);
  app.post('/auth/send-otp', handleSendOtp);

  app.post('/api/auth/verify-otp', handleVerifyOtp);
  app.post('/auth/verify-otp', handleVerifyOtp);

  app.post('/api/auth/forgot-password', handleForgotPassword);
  app.post('/auth/forgot-password', handleForgotPassword);

  app.post('/api/auth/reset-password', handleResetPassword);
  app.post('/auth/reset-password', handleResetPassword);

  app.post('/api/auth/register', handleRegister);
  app.post('/auth/register', handleRegister);

  app.post('/api/auth/login', handleLogin);
  app.post('/auth/login', handleLogin);

  app.post('/api/auth/google', handleGoogleAuth);
  app.post('/auth/google', handleGoogleAuth);

  app.post('/api/auth/refresh', handleRefreshToken);
  app.post('/auth/refresh', handleRefreshToken);

  app.post('/api/auth/logout', handleLogout);
  app.post('/auth/logout', handleLogout);

  app.use('/api', attachUser);
  app.use('/auth', attachUser);

  app.get('/api/auth/me', handleGetMe);
  app.get('/auth/me', handleGetMe);

  app.use('/api/projects', projectRoutes);
  app.use('/api/tasks', taskRoutes);
  app.use('/api/team', teamRoutes);
  app.post(
    '/api/ai/assist',
    aiRateLimit(),
    validateAssist,
    createAssist(aiOptions)
  );

  app.use('/api', apiNotFound);

  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));

    app.get('/{*splat}', (req, res, next) => {
      if (
        req.path.startsWith('/api') ||
        req.path.startsWith('/auth') ||
        req.path === '/health'
      ) {
        return next();
      }
      return res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use(jsonError, errorHandler);

  app.use((err, _req, res, _next) => {
    console.error('[Unhandled Server Error]', err);
    const status = Number.isInteger(err?.status) ? err.status : 500;
    return res
      .status(status)
      .json({ error: err?.message || 'Internal server error' });
  });

  return app;
}

export default async function createServer(clientUrl, options = {}) {
  return createApp(clientUrl, options);
}
