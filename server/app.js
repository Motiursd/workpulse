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

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const VERIFIED_WINDOW_MS = 15 * 60 * 1000; // 15 minutes after OTP verify

const otpStore = new Map(); // email -> { code, expiresAt, verified, verifiedAt }
const usersByEmail = new Map(); // email -> userRecord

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
  return {
    id: record.id,
    name: record.name,
    email: record.email,
    role: record.role || 'member',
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
        : `6-digit code generated for ${email} (SMTP not configured; check server log or previewCode).`,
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

  // 3. Register with verified email + password (>= 6 chars)
  app.post('/api/auth/register', (req, res) => {
    const name = String(req.body?.name || req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const role = String(req.body?.role || 'member').trim() || 'member';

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
      password,
      role,
      avatar: '',
      provider: 'email',
      emailVerified: true,
    };

    usersByEmail.set(email, newUser);
    otpStore.delete(email);

    const token = issueSessionToken(email);
    return res.status(201).json({
      ok: true,
      user: toPublicUser(newUser),
      token,
    });
  });

  // 4. Login with registered email + password (>= 6 chars)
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
        error: 'This email is not registered yet. Please register with email verification or sign in with Google.',
      });
    }

    const token = issueSessionToken(email);
    return res.status(200).json({
      ok: true,
      user: toPublicUser(existingUser),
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

      let activeRecord;
      if (existingUser) {
        activeRecord = {
          ...existingUser,
          name: existingUser.name || googleProfile.name,
          avatar: googleProfile.picture || existingUser.avatar || '',
          provider: 'google',
          emailVerified: true,
        };
      } else {
        activeRecord = {
          id: `google-${googleProfile.sub || crypto.randomUUID()}`,
          name: googleProfile.name,
          email: googleProfile.email,
          password: existingUser?.password || '',
          role: requestedRole || 'Frontend Developer',
          avatar: googleProfile.picture,
          provider: 'google',
          emailVerified: true,
        };
      }

      usersByEmail.set(googleProfile.email, activeRecord);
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