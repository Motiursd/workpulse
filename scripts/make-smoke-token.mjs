import fs from 'fs';
import crypto from 'crypto';

const env = fs.existsSync('.env')
  ? Object.fromEntries(
      fs.readFileSync('.env', 'utf8')
        .split(/\r?\n/)
        .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
        .map((l) => {
          const i = l.indexOf('=');
          return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')];
        })
    )
  : {};

const secret = (process.env.JWT_SECRET || env.JWT_SECRET || 'dev_workpulse_jwt_secret_change_in_prod').trim();
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const h = b64u({ alg: 'HS256', typ: 'JWT' });
const now = Math.floor(Date.now() / 1000);
const p = b64u({ id: 1, sub: 1, userId: 1, email: 'motiur0883@gmail.com', role: 'admin', iat: now, exp: now + 3600 });
const s = crypto.createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url');
console.log(`${h}.${p}.${s}`);
