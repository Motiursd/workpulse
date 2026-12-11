import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import projectRoutes from './routes/projectRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import { jsonError } from './management.js';


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '..', 'dist');
const dbFilePath = path.resolve(__dirname, 'workpulse-db.json');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const VERIFIED_WINDOW_MS = 15 * 60 * 1000; // 15 minutes after OTP verify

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
let projectsStore = [];
let tasksStore = [];
const liveSubscribers = new Set();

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
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (
    ADMIN_EMAILS.includes(normalizedEmail) ||
    String(requestedRole || '').trim().toLowerCase() === 'admin'
  ) {
    return 'admin';
  }
  return String(requestedRole || 'member').trim() || 'member';
}

function isAdminRequest(req) {
  const requesterEmail = String(
    req.headers['x-user-email'] || req.body?.userEmail || req.query?.userEmail || ''
  )
    .trim()
    .toLowerCase();
  const requesterRole = String(
    req.headers['x-user-role'] || req.body?.role || req.query?.role || ''
  )
    .trim()
    .toLowerCase();

  return ADMIN_EMAILS.includes(requesterEmail) || requesterRole === 'admin';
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
        const email = String(u?.email || '').trim().toLowerCase();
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

function broadcastLiveEvent(payload = {}) {
  const message = `event: live-update\ndata: ${JSON.stringify({
    ...payload,
    timestamp: Date.now(),
  })}\n\n`;

  for (const res of liveSubscribers) {
    try {
      res.write(message);
    } catch {
      liveSubscribers.delete(res);
    }
  }
}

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
  const normalizedEmail = String(record.email || '').trim().toLowerCase();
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

function formatNameFromEmail(email) {
  const rawName = String(email || '').split('@')[0] || 'WorkPulse Member';
  return (
    rawName
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
      .trim() || 'WorkPulse Member'
  );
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

  const email = String(info.email || '').trim().toLowerCase();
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

export function createApp(clientUrl) {
  const app = express();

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

  app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
  });
  app.locals.projects = new Map();
  app.locals.tasks = new Map();

  app.use('/api/projects', projectRoutes);

  app.use('/api/tasks', taskRoutes);

  app.use(['/api/projects', '/api/tasks'], jsonError);

  // 1. Send 6-digit email verification code
  app.post('/api/auth/send-otp', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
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
      console.log(`[WorkPulse OTP] ${email} -> ${code} (${smtpResult.reason})`);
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
    const email = String(req.body?.email || '').trim().toLowerCase();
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
    const email = String(req.body?.email || '').trim().toLowerCase();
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

    const token = issueSessionToken(email);
    return res.status(201).json({
      ok: true,
      user: toPublicUser(newUser),
      token,
    });
  });

  // 4. Login with registered email + password check
  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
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

    const token = issueSessionToken(email);
    return res.status(200).json({
      ok: true,
      user: toPublicUser(updatedUser),
      token,
    });
  });

  // 5. Google Sign-In / Sign-Up
  app.post('/api/auth/google', async (req, res) => {
    try {
      const credential = req.body?.credential;
      const requestedRole = String(req.body?.role || 'Frontend Developer').trim();

      const googleProfile = await verifyGoogleCredential(credential);
      const existingUser = usersByEmail.get(googleProfile.email);
      const resolvedRole = resolveServerRole(
        googleProfile.email,
        existingUser?.role || requestedRole || 'Frontend Developer'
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

      const token = issueSessionToken(googleProfile.email);

      return res.status(200).json({
        ok: true,
        user: toPublicUser(activeRecord),
        token,
      });
    } catch (err) {
      return res.status(401).json({
        error: err?.message || 'Google authentication failed.',
      });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    return res.status(200).json({ ok: true });
  });

  // Real-Time Server-Sent Events (SSE) stream
  app.get('/api/live/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(
      `event: connected\ndata: ${JSON.stringify({ ok: true, at: Date.now() })}\n\n`
    );
    liveSubscribers.add(res);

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
      userEmail: String(body.userEmail || body.email || '').trim().toLowerCase(),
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
      userEmail: String(body.userEmail || body.email || '').trim().toLowerCase(),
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

  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));

    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path === '/health') {
        return next();
      }
      return res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

export default createApp;