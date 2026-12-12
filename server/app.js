import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import projectRoutes from './routes/projectRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import { jsonError } from './management.js';
import { requestLogger, apiNotFound, errorHandler } from './middleware/http.js';
import { aiRateLimit } from './middleware/aiRateLimit.js';
import { validateAssist, createAssist } from './controllers/aiController.js';


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '..', 'dist');
const dbFilePath = process.env.WORKPULSE_DB_FILE || path.resolve(__dirname, 'workpulse-db.json');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const VERIFIED_WINDOW_MS = 15 * 60 * 1000; // 15 minutes after OTP verify
const ONLINE_TTL_MS = 90 * 1000; // 90 seconds without heartbeat -> offline
const CLEANUP_INTERVAL_MS = 30 * 1000; // check every 30 seconds

const ADMIN_EMAILS = ['motiur0883@gmail.com'];

const DEFAULT_PROJECTS = [
  {
    id: 'proj-default-1',
    name: 'WorkPulse Core Platform',
    title: 'WorkPulse Core Platform',
    category: 'Web & Real-Time',
    progress: 65,
    status: 'In Progress',
    userId: '',
    userEmail: 'motiur0883@gmail.com',
    assignee: 'Motiur Rahman',
    updatedAt: new Date().toISOString(),
  },
];

const DEFAULT_TASKS = [
  {
    id: 'task-default-1',
    title: 'Setup Admin & Live Activity Stream',
    projectName: 'WorkPulse Core Platform',
    status: 'In Progress',
    completed: false,
    userId: '',
    userEmail: 'motiur0883@gmail.com',
    assignee: 'Motiur Rahman',
    updatedAt: new Date().toISOString(),
  },
];

const otpStore = new Map(); // email -> { code, expiresAt, verified, verifiedAt }
const usersByEmail = new Map(); // email -> userRecord
const onlineUsers = new Map(); // normalizedEmail -> { email, name, role, provider, lastSeen }
let projectsStore = [];
let tasksStore = [];
const liveSubscribers = new Set();

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !String(storedHash).includes(':')) return false;
  const [salt, key] = String(storedHash).split(':');
  if (!salt || !key) return false;
  const keyBuffer = Buffer.from(key, 'hex');
  const derivedBuffer = crypto.scryptSync(String(password), salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

function resolveServerRole(email, requestedRole = 'member') {
  const normalizedEmail = normalizeEmail(email);
  if (
    ADMIN_EMAILS.includes(normalizedEmail) ||
    String(requestedRole || '').trim().toLowerCase() === 'admin'
  ) {
    return 'admin';
  }
  return String(requestedRole || 'member').trim().toLowerCase() || 'member';
}

function isAdminRequest(req) {
  const requesterEmail = normalizeEmail(
    req.headers['x-user-email'] || req.body?.userEmail || req.query?.userEmail || ''
  );
  const requesterRole = String(
    req.headers['x-user-role'] || req.body?.role || req.query?.role || ''
  )
    .trim()
    .toLowerCase();

  return ADMIN_EMAILS.includes(requesterEmail) || requesterRole === 'admin';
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

function upsertOnlineUser(user) {
  const email = normalizeEmail(user?.email);
  if (!email) return null;

  const prev = onlineUsers.get(email);
  const role = resolveServerRole(email, user?.role ?? prev?.role ?? 'member');
  const name =
    String(user?.name ?? prev?.name ?? '').trim() || formatNameFromEmail(email);
  const provider = String(user?.provider ?? prev?.provider ?? 'email').trim();

  const record = {
    email,
    name,
    role,
    provider,
    lastSeen: Date.now(),
  };

  onlineUsers.set(email, record);
  return record;
}

function removeOnlineUser(email) {
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  return onlineUsers.delete(normalized);
}

function pruneStaleOnlineUsers(now = Date.now()) {
  let removedAny = false;
  for (const [email, entry] of onlineUsers.entries()) {
    if (!entry || now - Number(entry.lastSeen || 0) > ONLINE_TTL_MS) {
      onlineUsers.delete(email);
      removedAny = true;
    }
  }
  return removedAny;
}

function getOnlineSnapshot() {
  pruneStaleOnlineUsers();
  const list = Array.from(onlineUsers.values()).map((u) => ({
    email: u.email,
    name: u.name,
    role: u.role,
    provider: u.provider,
    lastSeen: u.lastSeen,
  }));

  const membersOnline = list.filter((u) => u.role !== 'admin').length;
  const adminsOnline = list.filter((u) => u.role === 'admin').length;

  return {
    onlineUsers: list,
    totalOnline: list.length,
    membersOnline,
    adminsOnline,
  };
}

function saveDbToDisk() {
  try {
    const snapshot = {
      users: Array.from(usersByEmail.values()),
      projects: projectsStore,
      tasks: tasksStore,
      savedAt: new Date().toISOString(),
    };
    fs.writeFileSync(dbFilePath, JSON.stringify(snapshot, null, 2), 'utf8');
  } catch (err) {
    console.error('[WorkPulse DB] Failed to save database:', err?.message || err);
  }
}

function loadDbFromDisk() {
  try {
    if (!fs.existsSync(dbFilePath)) {
      projectsStore = [...DEFAULT_PROJECTS];
      tasksStore = [...DEFAULT_TASKS];
      saveDbToDisk();
      return;
    }

    const raw = fs.readFileSync(dbFilePath, 'utf8');
    const parsed = JSON.parse(raw);

    usersByEmail.clear();
    if (Array.isArray(parsed?.users)) {
      for (const u of parsed.users) {
        const email = normalizeEmail(u?.email);
        if (email) {
          usersByEmail.set(email, {
            ...u,
            email,
            role: resolveServerRole(email, u.role || 'member'),
          });
        }
      }
    }

    projectsStore = Array.isArray(parsed?.projects)
      ? parsed.projects
      : [...DEFAULT_PROJECTS];
    tasksStore = Array.isArray(parsed?.tasks)
      ? parsed.tasks
      : [...DEFAULT_TASKS];
  } catch (err) {
    console.error('[WorkPulse DB] Failed to load database:', err?.message || err);
    projectsStore = [...DEFAULT_PROJECTS];
    tasksStore = [...DEFAULT_TASKS];
  }
}

loadDbFromDisk();

function sendToSubscriber(res, eventName, data) {
  res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
}

function broadcastLiveEvent(payload = {}) {
  const data = {
    ...payload,
    timestamp: Date.now(),
  };

  for (const res of liveSubscribers) {
    try {
      sendToSubscriber(res, 'live-update', data);
    } catch {
      liveSubscribers.delete(res);
    }
  }
}

function broadcastOnlineUsers() {
  const snapshot = getOnlineSnapshot();
  const payload = {
    ...snapshot,
    timestamp: Date.now(),
  };

  for (const res of liveSubscribers) {
    try {
      sendToSubscriber(res, 'online-users', payload);
    } catch {
      liveSubscribers.delete(res);
    }
  }
}

setInterval(() => {
  if (pruneStaleOnlineUsers()) {
    broadcastOnlineUsers();
  }
}, CLEANUP_INTERVAL_MS).unref?.();

function generateSixDigitCode() {
  return String(crypto.randomInt(100000, 999999));
}

function issueSessionToken(email) {
  const payload = Buffer.from(
    JSON.stringify({
      email,
      iat: Date.now(),
      nonce: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  return `wp_${payload}`;
}

function toPublicUser(record) {
  const normalizedEmail = normalizeEmail(record.email);
  return {
    id: record.id,
    name: record.name,
    email: normalizedEmail,
    role: resolveServerRole(normalizedEmail, record.role || 'member'),
    avatar: record.avatar || '',
    provider: record.provider || 'email',
    emailVerified: Boolean(record.emailVerified),
  };
}

async function trySendEmailViaSmtp({ to, code }) {
  const host = String(process.env.SMTP_HOST || '').trim();
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);

  if (!host || !user || !pass) {
    return { sent: false, reason: 'SMTP_NOT_CONFIGURED' };
  }

  try {
    const nodemailerModule = await import('nodemailer');
    const nodemailer = nodemailerModule.default || nodemailerModule;
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });

    await transporter.sendMail({
      from: process.env.SMTP_FROM || `"WorkPulse" <${user}>`,
      to,
      subject: 'WorkPulse Email Verification Code',
      text: `Your 6-digit WorkPulse verification code is ${code}. It expires in 5 minutes.`,
      html: `<p>Your 6-digit <strong>WorkPulse</strong> verification code is:</p><h2 style="letter-spacing:4px;">${code}</h2><p>This code expires in 5 minutes.</p>`,
    });

    return { sent: true };
  } catch (err) {
    return { sent: false, reason: err?.message || 'SMTP_SEND_FAILED' };
  }
}

async function verifyGoogleCredential(credential) {
  const token = String(credential || '').trim();
  if (!token) {
    throw new Error('Google credential is required.');
  }

  const expectedClientId = String(
    process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || ''
  ).trim();

  const endpoint = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(
    token
  )}`;
  const response = await fetch(endpoint);

  if (!response.ok) {
    throw new Error('Invalid or expired Google token.');
  }

  const info = await response.json();

  if (expectedClientId && info.aud !== expectedClientId) {
    throw new Error('Google token audience does not match WorkPulse Client ID.');
  }

  const email = normalizeEmail(info.email);
  if (!email || info.email_verified === 'false' || info.email_verified === false) {
    throw new Error('Google account email is not verified.');
  }

  return {
    sub: info.sub,
    email,
    name: String(info.name || '').trim() || formatNameFromEmail(email),
    picture: String(info.picture || '').trim(),
    emailVerified: true,
  };
}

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
  );
  app.use(express.json());
  app.use(express.text({ type: ['text/plain', 'application/json'] }));

  app.use((req, res, next) => {
    if (typeof req.body === 'string' && req.body.trim()) {
      try {
        req.body = JSON.parse(req.body);
      } catch {
        // keep string body if not valid JSON
      }
    }
    next();
  });

  app.post('/api/ai/assist', aiRateLimit(), validateAssist, createAssist(aiOptions));

  app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
  });
  app.locals.projects = new Map();
  app.locals.tasks = new Map();

  app.use('/api/projects', projectRoutes);

  app.use('/api/tasks', taskRoutes);

  // 1. Send 6-digit email verification code
  app.post('/api/auth/send-otp', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const code = generateSixDigitCode();
    const expiresAt = Date.now() + OTP_TTL_MS;

    otpStore.set(email, {
      code,
      expiresAt,
      verified: false,
      verifiedAt: null,
    });

    const smtpResult = await trySendEmailViaSmtp({ to: email, code });
    const isProd = process.env.NODE_ENV === 'production';

    if (!smtpResult.sent && !isProd) {
      console.warn(JSON.stringify({ event: 'otp_delivery_unavailable' }));
    }

    return res.status(200).json({
      ok: true,
      email,
      expiresInSeconds: 300,
      emailSent: smtpResult.sent,
      ...(smtpResult.sent || isProd ? {} : { previewCode: code }),
      message: smtpResult.sent
        ? `6-digit verification code sent to ${email}.`
        : `6-digit code generated for ${email}.`,
    });
  });

  // 2. Verify 6-digit email code
  app.post('/api/auth/verify-otp', (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const code = String(req.body?.code || '').trim();

    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Please enter a valid 6-digit code.' });
    }

    const record = otpStore.get(email);
    if (!record) {
      return res.status(400).json({ error: 'No verification code found. Please request a new code.' });
    }
    if (Date.now() > record.expiresAt) {
      otpStore.delete(email);
      return res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
    }
    if (record.code !== code) {
      return res.status(400).json({ error: 'Invalid 6-digit verification code.' });
    }

    record.verified = true;
    record.verifiedAt = Date.now();
    otpStore.set(email, record);

    return res.status(200).json({
      ok: true,
      email,
      emailVerified: true,
      message: 'Email ownership verified successfully.',
    });
  });

  // 3. Register with verified email + hashed password (>= 6 chars)
  app.post('/api/auth/register', (req, res) => {
    const name = String(req.body?.name || req.body?.fullName || '').trim();
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || '');
    const role = resolveServerRole(email, req.body?.role || 'member');

    if (!name || name.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }
    if (usersByEmail.has(email)) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const otpRecord = otpStore.get(email);
    const hasVerifiedOtp =
      Boolean(otpRecord?.verified) &&
      Date.now() <= (otpRecord?.verifiedAt || 0) + VERIFIED_WINDOW_MS;

    if (!hasVerifiedOtp) {
      return res.status(400).json({
        error: 'Please verify your email address with the 6-digit code before registering.',
      });
    }

    const newUser = {
      id: `user-${crypto.randomUUID()}`,
      name,
      email,
      passwordHash: hashPassword(password),
      role,
      avatar: '',
      provider: 'email',
      emailVerified: true,
      createdAt: new Date().toISOString(),
    };

    usersByEmail.set(email, newUser);
    otpStore.delete(email);
    saveDbToDisk();

    const publicUser = toPublicUser(newUser);
    upsertOnlineUser(publicUser);
    broadcastOnlineUsers();

    const token = issueSessionToken(email);
    return res.status(201).json({
      ok: true,
      user: publicUser,
      token,
    });
  });

  // 4. Login with registered email + password check
  app.post('/api/auth/login', (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || '');

    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const existingUser = usersByEmail.get(email);
    if (!existingUser) {
      return res.status(404).json({
        error:
          'This email is not registered yet. Please register with email verification or sign in with Google.',
      });
    }

    if (existingUser.passwordHash) {
      const valid = verifyPassword(password, existingUser.passwordHash);
      if (!valid) {
        return res.status(401).json({ error: 'Incorrect password. Please try again.' });
      }
    } else if (existingUser.provider === 'google') {
      return res.status(400).json({
        error: 'This account uses Google Sign-In. Please continue with Google.',
      });
    }

    const updatedUser = {
      ...existingUser,
      role: resolveServerRole(email, existingUser.role || 'member'),
    };
    usersByEmail.set(email, updatedUser);
    saveDbToDisk();

    const publicUser = toPublicUser(updatedUser);
    upsertOnlineUser(publicUser);
    broadcastOnlineUsers();

    const token = issueSessionToken(email);
    return res.status(200).json({
      ok: true,
      user: publicUser,
      token,
    });
  });

  // 5. Google Sign-In / Sign-Up
  app.post('/api/auth/google', async (req, res) => {
    try {
      const credential = req.body?.credential;
      const requestedRole = String(req.body?.role || 'member').trim();

      const googleProfile = await verifyGoogleCredential(credential);
      const existingUser = usersByEmail.get(googleProfile.email);
      const resolvedRole = resolveServerRole(
        googleProfile.email,
        existingUser?.role || requestedRole || 'member'
      );

      let activeRecord;
      if (existingUser) {
        activeRecord = {
          ...existingUser,
          name: existingUser.name || googleProfile.name,
          role: resolvedRole,
          avatar: googleProfile.picture || existingUser.avatar || '',
          provider: 'google',
          emailVerified: true,
        };
      } else {
        activeRecord = {
          id: `google-${googleProfile.sub || crypto.randomUUID()}`,
          name: googleProfile.name,
          email: googleProfile.email,
          passwordHash: '',
          role: resolvedRole,
          avatar: googleProfile.picture,
          provider: 'google',
          emailVerified: true,
          createdAt: new Date().toISOString(),
        };
      }

      usersByEmail.set(googleProfile.email, activeRecord);
      saveDbToDisk();

      const publicUser = toPublicUser(activeRecord);
      upsertOnlineUser(publicUser);
      broadcastOnlineUsers();

      const token = issueSessionToken(googleProfile.email);

      return res.status(200).json({
        ok: true,
        user: publicUser,
        token,
      });
    } catch (err) {
      return res.status(401).json({
        error: err?.message || 'Google authentication failed.',
      });
    }
  });

  // 6. Heartbeat to keep active user online
  app.post('/api/auth/heartbeat', (req, res) => {
    const email = normalizeEmail(
      req.body?.email || req.headers['x-user-email'] || ''
    );
    if (!email) {
      return res.status(400).json({ error: 'User email is required.' });
    }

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
    });
  }

  app.use(jsonError, errorHandler);
  return app;
}

export default createApp;