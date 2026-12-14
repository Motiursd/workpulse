import { query } from '../server/db.js';
import { rateLimit } from 'express-rate-limit';

const env = process.env;

export const demo =
  env.WORKPULSE_DEMO === 'true';

const emails = key =>
  (env[key] || '')
    .toLowerCase()
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

const invited = emails('DEMO_EMAILS');

const admins = emails('ADMIN_EMAILS');


export function protectAuth(app, store) {
  if (!demo) return;

  if (
    !invited.length ||
    !admins.length ||
    !env.DATABASE_URL ||
    !(env.JWT_SECRET?.length >= 32) ||
    !(env.JWT_REFRESH_SECRET?.length >= 32) ||
    env.JWT_SECRET === env.JWT_REFRESH_SECRET
  ) {
    throw new Error(
      'Missing demo settings or invalid signing keys'
    );
  }

  app.post('/api/auth/google', (req, res) => {
    return res.sendStatus(403);
  });

  app.post(
    '/api/auth/send-otp',
    rateLimit({
      windowMs: 60000,
      limit: 5
    })
  );

  app.post(
    '/api/auth/verify-otp',
    rateLimit({
      windowMs: 60000,
      limit: 10
    })
  );

  app.post(
    [
      '/api/auth/send-otp',
      '/api/auth/verify-otp',
      '/api/auth/register',
      '/api/auth/login'
    ],

    (req, res, next) => {
      const email = String(
        req.body?.email || ''
      ).trim().toLowerCase();

      if (!invited.includes(email)) {
        return res.status(403).json({
          error: 'Invite required'
        });
      }

      const action = req.path
        .split('/')
        .filter(Boolean)
        .at(-1)
        .toLowerCase();

      if (
        action === 'register' ||
        action === 'login'
      ) {
        const item = store.get(email);

        const purpose =
          action === 'login'
            ? 'signin'
            : 'register';

        if (
          !item?.proof ||
          !item.verified ||
          item.purpose !== purpose ||
          Date.now() > item.expiresAt ||
          !(req.headers.cookie || '')
            .split(/;\s*/)
            .includes('wp_proof=' + item.proof)
        ) {
          return res.status(400).json({
            error: 'Verify your email first'
          });
        }

        if (action === 'register') {
          store.set(email, {
            ...item,
            proof: null
          });
        } else {
          store.delete(email);
        }

        req.body.emailVerified = false;

        req.body.role =
          admins.includes(email)
            ? 'admin'
            : 'member';
      }

      next();
    }
  );
}


export function protectWorkspace(req, res, next) {
  if (!demo) return next();

  if (!req.user) {
    return res.status(401).json({
      error: 'Login required'
    });
  }

  if (
    !invited.includes(req.user.email) ||
    (
      req.method === 'DELETE' &&
      !admins.includes(req.user.email)
    )
  ) {
    return res.status(403).json({
      error: 'Permission denied'
    });
  }

  next();
}


export async function sendCode(to, code) {
  const response = await fetch(
    'https://api.resend.com/emails',
    {
      method: 'POST',

      headers: {
        Authorization:
          'Bearer ' + env.RESEND_API_KEY,

        'Content-Type': 'application/json'
      },

      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: [to],

        subject: 'WorkPulse verification code',

        text:
          'Your code is ' +
          code +
          '. It expires in 5 minutes.'
      }),

      signal: AbortSignal.timeout(10000)
    }
  );

  return { sent: response.ok };
}


export async function loadWorkspace(
  req,
  res,
  next
) {
  if (!demo) {
    req.workspace = req.app.locals;
    return next();
  }

  const { rows } = await query(
    'SELECT payload, revision FROM demo_workspace WHERE id=1'
  );

  const { payload, revision } = rows[0];

  const keys = [
    'projects',
    'tasks',
    'team'
  ];

  const state = Object.fromEntries(
    keys.map(k => [
      k,
      new Map(payload[k] || [])
    ])
  );

  req.workspace = state;

  if (
    ['POST', 'PATCH', 'DELETE']
      .includes(req.method)
  ) {
    res.locals.saveWorkspace = async () => {
      const out = Object.fromEntries(
        keys.map(k => [
          k,
          [...state[k]]
        ])
      );

      const result = await query(
        `UPDATE demo_workspace
         SET payload=$1,
             revision=revision+1
         WHERE id=1 AND revision=$2`,

        [
          JSON.stringify(out),
          revision
        ]
      );

      return result.rowCount === 1;
    };
  }

  next();
}