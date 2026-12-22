import crypto from 'node:crypto';

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a ?? ''), 'utf8');
  const bufB = Buffer.from(String(b ?? ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateBase32Secret(bytes = 20) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const raw = crypto.randomBytes(bytes);
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of raw) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += alphabet[(value << (5 - bits)) & 31];
  }
  return output;
}

export function generateRecoveryCodes(count = 8) {
  return Array.from({ length: count }, () =>
    crypto.randomBytes(4).toString('hex').toUpperCase()
  );
}

export const securityStore = {
  twoFactor: new Map(), // userId -> { enabled, secret, tempSecret, recoveryHashes, updatedAt }
  sessions: new Map(), // sessionId -> { id, userId, deviceId, ip, userAgent, createdAt, lastSeenAt, revokedAt }
  devices: new Map(), // deviceId -> { id, userId, name, platform, trusted, lastIp, lastSeenAt }
  loginHistory: [],
  alerts: [],
  permissions: {
    owner: ['*'],
    admin: [
      'users.read',
      'users.invite',
      'roles.manage',
      'backups.run',
      'recovery.restore',
      'security.read',
      'security.manage',
      'retention.manage',
    ],
    member: ['projects.read', 'projects.write', 'tasks.write', 'backups.read'],
    viewer: ['projects.read', 'tasks.read'],
  },
  backupSchedule: {
    enabled: true,
    cron: '0 2 * * *',
    retentionDays: 30,
    destination: 's3://workpulse-backups-prod',
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  backups: [
    {
      id: 'bk-1001',
      status: 'completed',
      engine: 'postgresql',
      sizeMb: 148.4,
      checksumSha256: sha256('bk-1001-seed'),
      createdAt: '2026-12-22T02:00:00.000Z',
    },
  ],
  recoveryJobs: [],
  securityEvents: [
    {
      id: 'evt-1',
      severity: 'info',
      category: 'system',
      message: 'Security monitoring initialized',
      actor: 'system',
      createdAt: '2026-12-22T00:00:00.000Z',
    },
  ],
  scans: [],
  retentionPolicy: {
    auditLogDays: 365,
    sessionLogDays: 90,
    deletedAccountGraceDays: 30,
    autoPurgeEnabled: true,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  deletionRequests: [],
};

export function recordSecurityEvent({ severity = 'info', category, message, actor = 'system', meta = {} }) {
  const entry = {
    id: `evt-${crypto.randomUUID().slice(0, 8)}`,
    severity,
    category,
    message,
    actor,
    meta,
    createdAt: new Date().toISOString(),
  };
  securityStore.securityEvents.unshift(entry);
  if (securityStore.securityEvents.length > 500) {
    securityStore.securityEvents.length = 500;
  }
  return entry;
}
