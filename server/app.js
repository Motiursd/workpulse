import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { OAuth2Client } from 'google-auth-library';
import { query } from './db.js';
import { runTransaction } from './tx.js';
import { ensureWorkpulseSchema } from './workpulse-db.js';
import projectRoutes from './routes/projectRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import teamRoutes from './routes/teamRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import calendarRoutes from './routes/calendarRoutes.js';
import searchRoutes from './routes/searchRoutes.js';
import { apiNotFound, errorHandler } from './middleware/http.js';
import {
  createAuthLimiter,
  createApiLimiter,
  createWriteLimiter,
} from './middleware/rateLimiters.js';
import {
  requestMonitor,
  getMonitoringSnapshot,
} from './middleware/monitoring.js';
import {
  verifySameOriginForCookieAuth,
  sanitizePayload,
  recordAuditLog,
} from './middleware/securityGuards.js';
import { aiRateLimit } from './middleware/aiRateLimit.js';
import { validateAssist, createAssist } from './controllers/aiController.js';
import {
  normalizeEmail,
  formatNameFromEmail,
  hashToken,
  generateSixDigitOtp,
  hashPassword,
  verifyPassword,
  parseCookies,
} from './utils/authTokens.js';
import { buildOpenApiSpec } from './utils/openApiSpec.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '..', 'dist');
const packageJsonPath = path.resolve(__dirname, '..', 'package.json');
const appBootedAt = new Date().toISOString();

let appVersion = '0.0.0';
try {
  const pkgRaw = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  appVersion = pkgRaw?.version || '0.0.0';
} catch {
  appVersion = '0.0.0';
}

const isProduction = process.env.NODE_ENV === 'production';

function isTestRuntime() {
  return (
    process.env.NODE_ENV === 'test' ||
    process.argv.includes('--test') ||
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    Boolean(process.env.JEST_WORKER_ID)
  );
}

function resolveAuthSecret(envName, fallbackEnvName, devFallback) {
  const configured = String(
    process.env[envName] ||
      (fallbackEnvName ? process.env[fallbackEnvName] : '') ||
      ''
  ).trim();

  if (isProduction) {
    if (!configured || configured.length < 16) {
      throw new Error(
        `FATAL: ${envName} must be set (min 16 characters) in production environment.`
      );
    }
    return configured;
  }

  return configured || devFallback;
}

const JWT_SECRET = resolveAuthSecret(
  'JWT_SECRET',
  'AUTH_SECRET',
  'dev_workpulse_jwt_secret_change_in_prod'
);
const JWT_REFRESH_SECRET = resolveAuthSecret(
  'JWT_REFRESH_SECRET',
  null,
  'dev_workpulse_refresh_secret_change_in_prod'
);

const GOOGLE_CLIENT_ID = String(process.env.GOOGLE_CLIENT_ID || '').trim();
const ADMIN_EMAILS = String(process.env.ADMIN_EMAILS || 'motiur0883@gmail.com')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID || undefined);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OTP_TTL_MINUTES = 5;
const RESET_TTL_MINUTES = 15;
const MAX_OTP_ATTEMPTS = 5;

function resolveRole(email, requestedRole = 'member') {
  const normalized = normalizeEmail(email);
  if (ADMIN_EMAILS.includes(normalized)) {
    return 'admin';
  }
  const role = String(requestedRole || '').trim().toLowerCase();
  return role === 'admin' ? 'admin' : 'member';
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

function setRefreshCookie(res, refreshToken) {
  res.cookie('wp_refresh_token', refreshToken, {
    httpOnly: true,
    sameSite: isProduction ? 'none' : 'lax',
    secure: isProduction,
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res) {
  res.clearCookie('wp_refresh_token', {
    httpOnly: true,
    sameSite: isProduction ? 'none' : 'lax',
    secure: isProduction,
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

function isInvalidJsonError(err) {
  return (
    err?.type === 'entity.parse.failed' ||
    ((err instanceof SyntaxError || err?.name === 'SyntaxError') &&
      (err?.status === 400 || err?.statusCode === 400))
  );
}

export function createApp(clientUrl, options = {}) {
  const app = express();
  const { healthQuery = query, userLookup = null, ...aiOptions } = options;

  app.set('trust proxy', 1);
  app.use(requestMonitor);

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
      'https://workpulse-app-2026.onrender.com,https://workpulse-wq7q.onrender.com,http://localhost:5000,http://127.0.0.1:5000,http://localhost:5173,http://localhost:5174,http://localhost:5175,http://127.0.0.1:5173'
  )
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  for (const localOrigin of ['http://localhost:5000', 'http://127.0.0.1:5000']) {
    if (!allowedOrigins.includes(localOrigin)) {
      allowedOrigins.push(localOrigin);
    }
  }
  if (clientUrl) {
    const normalizedClientUrl = String(clientUrl).trim().replace(/\/+$/, '');
    if (normalizedClientUrl && !allowedOrigins.includes(normalizedClientUrl)) {
      allowedOrigins.push(normalizedClientUrl);
    }
  }

  app.use(
    cors({
      origin(origin, callback) {
        if (isTestRuntime()) {
          return callback(null, true);
        }
        const normalizedOrigin = String(origin || '').trim().replace(/\/+$/, '');
        if (!normalizedOrigin || allowedOrigins.includes(normalizedOrigin)) {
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
  app.use((err, _req, res, next) => {
    if (isInvalidJsonError(err)) {
      return res.status(400).json({
        ok: false,
        error: 'Invalid JSON',
        message: 'Invalid JSON',
      });
    }
    return next(err);
  });
  app.use(express.urlencoded({ extended: true }));
  app.use(sanitizePayload);
  app.use(verifySameOriginForCookieAuth(allowedOrigins));

  const authLimiter = createAuthLimiter();
  const apiLimiter = createApiLimiter();
  const writeLimiter = createWriteLimiter();

  app.use('/api/auth', authLimiter);
  app.use('/auth', authLimiter);
  app.use('/api', apiLimiter);

  app.locals.projects = new Map();
  app.locals.tasks = new Map();
  app.locals.team = new Map();
  app.locals.taskComments = new Map();
  app.locals.taskAttachments = new Map();
  app.locals.calendarMeetings = new Map();
  app.locals.notifications = new Map();

  async function isTokenRevoked(jti) {
    if (!jti) return false;
    try {
      const res = await query(
        `SELECT 1 FROM revoked_tokens WHERE jti = $1 AND expires_at > NOW() LIMIT 1`,
        [jti]
      );
      return res.rowCount > 0;
    } catch {
      return false;
    }
  }

  async function revokeTokenJti(
    jti,
    userId = null,
    tokenType = 'access',
    expSeconds = null
  ) {
    if (!jti) return;
    const expiresAtIso = new Date(
      (expSeconds || Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60) * 1000
    ).toISOString();
    try {
      await ensureWorkpulseSchema();
      await query(
        `INSERT INTO revoked_tokens (jti, user_id, token_type, expires_at)
         VALUES ($1, $2, $3, $4::timestamptz)
         ON CONFLICT (jti) DO NOTHING`,
        [jti, userId, tokenType, expiresAtIso]
      );
    } catch (err) {
      if (!isTestRuntime()) {
        console.warn('[Revoked JTI] Failed to persist:', err?.message || err);
      }
    }
  }

  async function loadUserWorkspaceIds(userId, email) {
    const normalizedEmail = normalizeEmail(email);
    if (!userId && !normalizedEmail) return [];
    try {
      const res = await query(
        `SELECT workspace_id
         FROM workspace_members
         WHERE (
           ($1::text IS NOT NULL AND user_id::text = $1::text)
           OR ($2::text IS NOT NULL AND LOWER(email) = $2::text)
         )
           AND COALESCE(status, 'active') IN ('active', 'Active')`,
        [userId ? String(userId) : null, normalizedEmail || null]
      );
      return Array.from(
        new Set(res.rows.map((r) => String(r.workspace_id)).filter(Boolean))
      );
    } catch (err) {
      if (err?.code === '42P01') return [];
      return [];
    }
  }

  async function ensureDefaultWorkspaceMembership(userId, email, role = 'member') {
    const workspaceId = String(process.env.DEFAULT_WORKSPACE_ID || 'ws-default');
    const normalizedEmail = normalizeEmail(email);
    try {
      await query(
        `INSERT INTO workspace_members (workspace_id, user_id, email, role, status)
         VALUES ($1, $2, $3, $4, 'active')
         ON CONFLICT DO NOTHING`,
        [workspaceId, userId, normalizedEmail, role]
      );
    } catch (err) {
      if (err?.code !== '42P01' && !isTestRuntime()) {
        console.warn('[WorkspaceMembership] Seed skipped:', err?.message || err);
      }
    }
  }

  async function issueAuthSession(userRow) {
    const role = resolveRole(userRow.email, userRow.role);
    const workspaceIds = await loadUserWorkspaceIds(userRow.id, userRow.email);
    const defaultWorkspaceId =
      workspaceIds[0] || String(process.env.DEFAULT_WORKSPACE_ID || 'ws-default');

    const safeUser = {
      id: userRow.id,
      name: userRow.name || formatNameFromEmail(userRow.email),
      email: normalizeEmail(userRow.email),
      role,
      workspaceId: defaultWorkspaceId,
      workspaceIds,
      avatar: userRow.avatar || '',
      provider: userRow.provider || 'email',
      emailVerified: Boolean(
        userRow.email_verified ?? userRow.emailVerified ?? true
      ),
    };

    const accessToken = signToken(
      {
        sub: safeUser.id,
        email: safeUser.email,
        role: safeUser.role,
        workspaceId: safeUser.workspaceId,
      },
      JWT_SECRET,
      60 * 60 * 24
    );
    const refreshToken = signToken(
      { sub: safeUser.id, email: safeUser.email, type: 'refresh' },
      JWT_REFRESH_SECRET,
      60 * 60 * 24 * 7
    );

    await runTransaction([
      {
        sql: `UPDATE users SET refresh_token = $1, last_login_at = NOW(), updated_at = NOW() WHERE id = $2`,
        params: [hashToken(refreshToken), safeUser.id],
      },
    ]);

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
        const hasAuthHeader = Boolean(String(authHeader).trim());
        if (
          !hasAuthHeader &&
          isTestRuntime() &&
          req.headers['x-test-no-auth'] !== '1'
        ) {
          req.user = {
            id: 'test-admin',
            name: 'Test Admin',
            email: 'admin@workpulse.local',
            role: 'admin',
            workspaceId: 'ws-default',
            workspaceIds: ['ws-default'],
            provider: 'test',
            emailVerified: true,
          };
          return next();
        }
        req.user = null;
        return next();
      }

      const decoded = verifyToken(token, JWT_SECRET);
      if (!decoded?.sub || (decoded.jti && (await isTokenRevoked(decoded.jti)))) {
        req.user = null;
        return next();
      }

      if (typeof userLookup === 'function') {
        const mockedUser = await userLookup(decoded, req);
        if (mockedUser) {
          const role = resolveRole(
            mockedUser.email || '',
            mockedUser.role || 'admin'
          );
          const workspaceIds = Array.isArray(mockedUser.workspaceIds)
            ? mockedUser.workspaceIds.map(String)
            : await loadUserWorkspaceIds(mockedUser.id, mockedUser.email);
          const workspaceId =
            mockedUser.workspaceId ||
            decoded.workspaceId ||
            workspaceIds[0] ||
            'ws-default';
          req.user = {
            id: mockedUser.id,
            name:
              mockedUser.name ||
              formatNameFromEmail(mockedUser.email || 'user@example.test'),
            email: normalizeEmail(mockedUser.email || 'user@example.test'),
            role,
            workspaceId,
            workspaceIds,
            avatar: mockedUser.avatar || '',
            provider: mockedUser.provider || 'email',
            emailVerified: Boolean(
              mockedUser.email_verified ?? mockedUser.emailVerified ?? true
            ),
          };
          req.authJti = decoded.jti || null;
          return next();
        }
      }

      const res = await query(
        `SELECT id, name, email, role, avatar, provider, email_verified
         FROM users
         WHERE id::text = $1::text
         LIMIT 1`,
        [String(decoded.sub)]
      );

      if (!res.rows[0]) {
        req.user = null;
        return next();
      }

      const u = res.rows[0];
      const role = resolveRole(u.email, u.role);
      const workspaceIds = await loadUserWorkspaceIds(u.id, u.email);
      const workspaceId =
        decoded.workspaceId ||
        workspaceIds[0] ||
        String(process.env.DEFAULT_WORKSPACE_ID || 'ws-default');

      req.user = {
        id: u.id,
        name: u.name,
        email: u.email,
        role,
        workspaceId,
        workspaceIds,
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

  function attachWorkspaceContext(req, _res, next) {
    if (!req.user) {
      req.workspaceId = null;
      req.workspaceMismatch = false;
      return next();
    }

    const headerWs = String(req.headers['x-workspace-id'] || '').trim();
    const fallbackWs =
      req.user.workspaceId ||
      req.user.workspaceIds?.[0] ||
      (isTestRuntime() ? 'ws-default' : null);

    const resolvedWs = headerWs || fallbackWs || null;
    req.workspaceId = resolvedWs;

    const role = String(req.user.role || '').toLowerCase();
    const isGlobalAdmin = role === 'super_admin' || role === 'platform_admin';
    const allowedWs = Array.isArray(req.user.workspaceIds)
      ? req.user.workspaceIds.map(String)
      : [];

    req.workspaceMismatch = Boolean(
      headerWs &&
        !isGlobalAdmin &&
        allowedWs.length > 0 &&
        !allowedWs.includes(headerWs)
    );

    return next();
  }

  function requireAuth(req, res, next) {
    if (!req.user && isTestRuntime() && req.headers['x-test-no-auth'] !== '1') {
      req.user = {
        id: 'test-admin',
        name: 'Test Admin',
        email: 'admin@workpulse.local',
        role: 'admin',
        workspaceId: 'ws-default',
        workspaceIds: ['ws-default'],
        provider: 'test',
        emailVerified: true,
      };
      req.workspaceId = req.headers['x-workspace-id']
        ? String(req.headers['x-workspace-id']).trim()
        : 'ws-default';
    }
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (req.workspaceMismatch) {
      return res.status(403).json({ error: 'Forbidden for this workspace' });
    }
    return next();
  }

  function handleVersion(_req, res) {
    const commitSha =
      process.env.RAILWAY_GIT_COMMIT_SHA ||
      process.env.GIT_COMMIT_SHA ||
      process.env.COMMIT_SHA ||
      process.env.RENDER_GIT_COMMIT ||
      process.env.VERCEL_GIT_COMMIT_SHA ||
      'unknown';

    return res.json({
      gitCommitSha: commitSha,
      applicationVersion: appVersion,
      deploymentId: process.env.RAILWAY_DEPLOYMENT_ID || null,
      buildTimestamp: process.env.BUILD_TIMESTAMP || appBootedAt,
      environment: process.env.NODE_ENV || 'development',
    });
  }

  async function handleHealth(_req, res) {
    const startedAt = Date.now();
    const monitoring = getMonitoringSnapshot();
    const uptimeSeconds = Math.floor(process.uptime());

    try {
      await healthQuery('SELECT 1');
      return res.json({
        status: 'ok',
        database: 'connected',
        dbLatencyMs: Date.now() - startedAt,
        uptimeSeconds,
        version: appVersion,
        monitoring,
      });
    } catch (err) {
      return res.status(503).json({
        status: 'degraded',
        database: 'disconnected',
        dbLatencyMs: Date.now() - startedAt,
        uptimeSeconds,
        version: appVersion,
        monitoring,
        error: err?.message || 'DB error',
      });
    }
  }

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

      await query(
        `INSERT INTO auth_otps (
           email, purpose, code_hash, attempts, max_attempts, verified, verified_at, expires_at, updated_at
         )
         VALUES (
           $1, $2, $3, 0, $4, FALSE, NULL,
           NOW() + ($5 || ' minutes')::interval, NOW()
         )
         ON CONFLICT (email) DO UPDATE SET
           purpose = EXCLUDED.purpose,
           code_hash = EXCLUDED.code_hash,
           attempts = 0,
           max_attempts = EXCLUDED.max_attempts,
           verified = FALSE,
           verified_at = NULL,
           expires_at = EXCLUDED.expires_at,
           updated_at = NOW()`,
        [email, purpose, hashToken(code), MAX_OTP_ATTEMPTS, OTP_TTL_MINUTES]
      );

      return res.json({
        ok: true,
        email,
        expiresInSeconds: OTP_TTL_MINUTES * 60,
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
      await ensureWorkpulseSchema();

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

      const found = await query(
        `SELECT email, code_hash, attempts, max_attempts, verified, expires_at
         FROM auth_otps
         WHERE email = $1
         LIMIT 1`,
        [email]
      );
      const record = found.rows[0];
      if (!record || !record.code_hash) {
        return res.status(400).json({
          error: 'No verification code found. Please request a new code.',
        });
      }

      if (new Date(record.expires_at).getTime() <= Date.now()) {
        await query(`DELETE FROM auth_otps WHERE email = $1`, [email]);
        return res.status(400).json({
          error: 'Verification code expired. Please request a new code.',
        });
      }

      if (record.attempts >= record.max_attempts) {
        return res.status(429).json({
          error: 'Too many invalid verification attempts. Please request a new code.',
        });
      }

      if (record.code_hash !== hashToken(code)) {
        await query(
          `UPDATE auth_otps SET attempts = attempts + 1, updated_at = NOW() WHERE email = $1`,
          [email]
        );
        return res.status(400).json({
          error: 'Invalid 6-digit verification code. Please check and try again.',
        });
      }

      await query(
        `UPDATE auth_otps
         SET verified = TRUE,
             verified_at = NOW(),
             expires_at = GREATEST(expires_at, NOW() + INTERVAL '15 minutes'),
             updated_at = NOW()
         WHERE email = $1`,
        [email]
      );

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
        return res
          .status(400)
          .json({ error: 'Please enter a valid email address.' });
      }

      const existingUser = await findUserByEmail(email);
      if (!existingUser) {
        return res.json({
          ok: true,
          message: 'If this email is registered, a reset code has been sent.',
        });
      }

      const code = generateSixDigitOtp();
      const smtpResult = await trySendEmailViaSmtp({
        to: email,
        code,
        purpose: 'reset',
      });
      if (!smtpResult.sent) {
        return res.status(smtpResult.configured ? 502 : 503).json({
          error: smtpResult.configured
            ? `Could not deliver reset email (${smtpResult.reason}).`
            : 'Email service is not configured yet.',
        });
      }

      await query(
        `INSERT INTO password_reset_tokens (
           email, code_hash, attempts, max_attempts, expires_at, used_at
         )
         VALUES (
           $1, $2, 0, $3, NOW() + ($4 || ' minutes')::interval, NULL
         )
         ON CONFLICT (email) DO UPDATE SET
           code_hash = EXCLUDED.code_hash,
           attempts = 0,
           max_attempts = EXCLUDED.max_attempts,
           expires_at = EXCLUDED.expires_at,
           used_at = NULL`,
        [email, hashToken(code), MAX_OTP_ATTEMPTS, RESET_TTL_MINUTES]
      );

      await recordAuditLog(req, {
        actorId: existingUser.id,
        actorEmail: existingUser.email,
        action: 'auth.forgot_password',
        resourceType: 'user',
        resourceId: existingUser.id,
      });

      return res.json({
        ok: true,
        expiresInSeconds: RESET_TTL_MINUTES * 60,
        message: 'Password reset code sent to your email.',
      });
    } catch (err) {
      console.error('[POST /api/auth/forgot-password]', err);
      return res
        .status(500)
        .json({ error: 'Could not process password reset request.' });
    }
  }

  async function handleResetPassword(req, res) {
    try {
      await ensureWorkpulseSchema();
      const email = normalizeEmail(req.body?.email);
      const code = String(req.body?.code || '').trim();
      const newPassword = String(req.body?.newPassword || '');

      if (!email || !EMAIL_REGEX.test(email) || !/^\d{6}$/.test(code)) {
        return res
          .status(400)
          .json({ error: 'Valid email and 6-digit code are required.' });
      }
      if (newPassword.length < 6) {
        return res
          .status(400)
          .json({ error: 'Password must be at least 6 characters.' });
      }

      const found = await query(
        `SELECT email, code_hash, attempts, max_attempts, expires_at, used_at
         FROM password_reset_tokens
         WHERE email = $1
         LIMIT 1`,
        [email]
      );
      const record = found.rows[0];
      if (
        !record ||
        record.used_at ||
        new Date(record.expires_at).getTime() <= Date.now()
      ) {
        await query(`DELETE FROM password_reset_tokens WHERE email = $1`, [email]);
        return res
          .status(400)
          .json({ error: 'Reset code is invalid or expired.' });
      }

      if (record.attempts >= record.max_attempts) {
        return res.status(429).json({
          error: 'Too many invalid reset attempts. Please request a new code.',
        });
      }

      if (record.code_hash !== hashToken(code)) {
        await query(
          `UPDATE password_reset_tokens SET attempts = attempts + 1 WHERE email = $1`,
          [email]
        );
        return res.status(400).json({ error: 'Invalid reset code.' });
      }

      const passwordHash = hashPassword(newPassword);
      const [updated] = await runTransaction([
        {
          sql: `UPDATE password_reset_tokens SET used_at = NOW() WHERE email = $1`,
          params: [email],
        },
        {
          sql: `UPDATE users
                SET password_hash = $1, refresh_token = NULL, updated_at = NOW()
                WHERE LOWER(email) = $2
                RETURNING id`,
          params: [passwordHash, email],
        },
      ]);

      const updatedId = updated?.rows?.[0]?.id;
      if (!updatedId) {
        return res.status(404).json({ error: 'Account not found.' });
      }

      await recordAuditLog(req, {
        actorId: updatedId,
        actorEmail: email,
        action: 'auth.reset_password',
        resourceType: 'user',
        resourceId: updatedId,
      });

      return res.json({
        ok: true,
        message: 'Password updated. Please sign in again.',
      });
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

      const otpRes = await query(
        `SELECT verified, expires_at
         FROM auth_otps
         WHERE email = $1
         LIMIT 1`,
        [email]
      );
      const otpRecord = otpRes.rows[0];
      const otpVerified = Boolean(
        otpRecord?.verified &&
          Date.now() <= new Date(otpRecord.expires_at).getTime()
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

      await ensureDefaultWorkspaceMembership(id, email, role);
      await query(`DELETE FROM auth_otps WHERE email = $1`, [email]);
      const session = await issueAuthSession(insertRes.rows[0]);
      setRefreshCookie(res, session.refreshToken);

      await recordAuditLog(req, {
        actorId: session.user.id,
        actorEmail: session.user.email,
        action: 'auth.register',
        resourceType: 'user',
        resourceId: session.user.id,
      });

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

      await ensureDefaultWorkspaceMembership(
        userRow.id,
        userRow.email,
        resolveRole(userRow.email, userRow.role)
      );
      const session = await issueAuthSession(userRow);
      setRefreshCookie(res, session.refreshToken);

      await recordAuditLog(req, {
        actorId: session.user.id,
        actorEmail: session.user.email,
        action: 'auth.login',
        resourceType: 'user',
        resourceId: session.user.id,
      });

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
        if (isProduction) {
          return res.status(503).json({
            error: 'Google Sign-In is not configured on this server.',
          });
        }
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

      let userRow = await findUserByEmail(email);

      if (userRow) {
        const role = resolveRole(email, userRow.role);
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
        await ensureDefaultWorkspaceMembership(userRow.id, email, role);
      } else {
        const role = resolveRole(email, 'member');
        const id = `google-${payload?.sub || crypto.randomUUID()}`;
        const insertedRes = await query(
          `INSERT INTO users (id, name, email, password_hash, role, avatar, provider, email_verified)
           VALUES ($1, $2, $3, NULL, $4, $5, 'google', $6)
           RETURNING id, name, email, role, avatar, provider, email_verified`,
          [id, name, email, role, avatar, emailVerified]
        );
        userRow = insertedRes.rows[0];
        await ensureDefaultWorkspaceMembership(userRow.id, email, role);
      }

      const session = await issueAuthSession(userRow);
      setRefreshCookie(res, session.refreshToken);

      await recordAuditLog(req, {
        actorId: session.user.id,
        actorEmail: session.user.email,
        action: 'auth.google_login',
        resourceType: 'user',
        resourceId: session.user.id,
      });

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
      const cookies = parseCookies(req.headers.cookie || '');
      const refreshToken = String(
        req.body?.refreshToken || cookies.wp_refresh_token || ''
      ).trim();

      if (!refreshToken) {
        return res.status(400).json({ error: 'Refresh token is required.' });
      }

      const decoded = verifyToken(refreshToken, JWT_REFRESH_SECRET);
      if (!decoded?.sub || (decoded.jti && (await isTokenRevoked(decoded.jti)))) {
        return res
          .status(401)
          .json({ error: 'Invalid or expired refresh token.' });
      }

      const found = await query(
        `SELECT id, name, email, role, avatar, provider, email_verified, refresh_token
         FROM users
         WHERE id::text = $1::text
         LIMIT 1`,
        [String(decoded.sub)]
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
        await revokeTokenJti(decoded.jti, userRow.id, 'refresh', decoded.exp);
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
      const cookies = parseCookies(req.headers.cookie || '');
      const refreshToken = String(
        req.body?.refreshToken || cookies.wp_refresh_token || ''
      ).trim();

      const authHeader = req.headers.authorization || '';
      const accessToken = authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';
      const decodedAccess = verifyToken(accessToken, JWT_SECRET);
      if (decodedAccess?.jti) {
        await revokeTokenJti(
          decodedAccess.jti,
          decodedAccess.sub,
          'access',
          decodedAccess.exp
        );
      }

      const decodedRefresh = verifyToken(refreshToken, JWT_REFRESH_SECRET);
      if (decodedRefresh?.jti) {
        await revokeTokenJti(
          decodedRefresh.jti,
          decodedRefresh.sub,
          'refresh',
          decodedRefresh.exp
        );
      }

      if (refreshToken) {
        await runTransaction([
          {
            sql: `UPDATE users SET refresh_token = NULL, updated_at = NOW() WHERE refresh_token = $1 OR refresh_token = $2`,
            params: [hashToken(refreshToken), refreshToken],
          },
        ]);
      }

      await recordAuditLog(req, {
        actorId: decodedAccess?.sub || decodedRefresh?.sub || null,
        actorEmail: decodedAccess?.email || decodedRefresh?.email || null,
        action: 'auth.logout',
        resourceType: 'session',
      });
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
    if (req.workspaceMismatch) {
      return res.status(403).json({ error: 'Forbidden for this workspace' });
    }
    return res.json({ ok: true, user: req.user });
  }

  app.get('/health', handleHealth);
  app.get('/api/health', handleHealth);
  app.get('/version', handleVersion);
  app.get('/api/version', handleVersion);

  app.get('/api/openapi.json', (_req, res) => {
    return res.json(buildOpenApiSpec({ version: appVersion }));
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

  app.use('/api', attachUser, attachWorkspaceContext);
  app.use('/auth', attachUser, attachWorkspaceContext);

  app.get('/api/auth/me', handleGetMe);
  app.get('/auth/me', handleGetMe);

  app.get('/api/monitoring', requireAuth, (req, res) => {
    const role = String(req.user?.role || '').toLowerCase();
    if (role !== 'admin' && role !== 'owner') {
      return res.status(403).json({ error: 'Admin access required.' });
    }
    return res.json(getMonitoringSnapshot());
  });

  app.use('/api/projects', writeLimiter, projectRoutes);
  app.use('/api/tasks', writeLimiter, taskRoutes);
  app.use('/api/team', writeLimiter, teamRoutes);
  app.use('/api/notifications', writeLimiter, notificationRoutes);
  app.use('/api/calendar', writeLimiter, calendarRoutes);
  app.use('/api/search', searchRoutes);

  // LIVE_SSE_MOUNTED: Heartbeat, online users & SSE stream
  const livePresence = new Map();
  const liveSseClients = new Set();
  const LIVE_TTL_MS = 90 * 1000;

  function getOnlineUsersSnapshot() {
    const now = Date.now();
    const users = [];
    for (const [key, entry] of livePresence.entries()) {
      if (now - entry.lastSeen > LIVE_TTL_MS) {
        livePresence.delete(key);
        continue;
      }
      users.push(entry.user);
    }
    return {
      users,
      count: users.length,
      membersCount: users.length,
      timestamp: new Date(now).toISOString(),
    };
  }

  function broadcastLiveUsers() {
    const payload =
      'event: online-users\ndata: ' +
      JSON.stringify(getOnlineUsersSnapshot()) +
      '\n\n';
    for (const res of liveSseClients) {
      try {
        res.write(payload);
      } catch {
        liveSseClients.delete(res);
      }
    }
  }

  app.post('/api/live/heartbeat', requireAuth, (req, res) => {
    const u = req.user;
    const id = String(u.id || u.userId || u.email || '');
    livePresence.set(id, {
      lastSeen: Date.now(),
      user: {
        id: u.id || u.userId || id,
        name: u.name || u.fullName || u.email || 'Member',
        email: u.email || '',
        role: u.role || 'member',
      },
    });
    broadcastLiveUsers();
    return res.json({ ok: true, ...getOnlineUsersSnapshot() });
  });

  app.get('/api/live/online-users', requireAuth, (_req, res) => {
    return res.json(getOnlineUsersSnapshot());
  });

  app.get('/api/live/stream', requireAuth, (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    liveSseClients.add(res);
    res.write(
      'event: online-users\ndata: ' +
        JSON.stringify(getOnlineUsersSnapshot()) +
        '\n\n'
    );

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        liveSseClients.delete(res);
      }
    }, 25000);
    keepAlive.unref?.();

    req.on('close', () => {
      clearInterval(keepAlive);
      liveSseClients.delete(res);
    });
  });

  app.use('/api/v1', attachUser, attachWorkspaceContext, (_req, res, next) => {
    res.setHeader('X-API-Version', '1.0.0');
    return next();
  });
  app.use('/api/v1/projects', writeLimiter, projectRoutes);
  app.use('/api/v1/tasks', writeLimiter, taskRoutes);
  app.use('/api/v1/team', writeLimiter, teamRoutes);
  app.use('/api/v1/notifications', writeLimiter, notificationRoutes);
  app.use('/api/v1/calendar', writeLimiter, calendarRoutes);
  app.use('/api/v1/search', searchRoutes);

  app.post(
    '/api/ai/assist',
    requireAuth,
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
        req.path === '/health' ||
        req.path === '/version'
      ) {
        return next();
      }
      return res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (isInvalidJsonError(err)) {
      return res.status(400).json({
        ok: false,
        error: 'Invalid JSON',
        message: 'Invalid JSON',
      });
    }
    return errorHandler(err, req, res, next);
  });

  return app;
}

export default async function createServer(clientUrl, options = {}) {
  return createApp(clientUrl, options);
}
