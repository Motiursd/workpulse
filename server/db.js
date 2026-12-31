import pg from 'pg';

const { Pool } = pg;

const connectionString = String(process.env.DATABASE_URL || '').trim();

function isLocalConnection(url = '') {
  return /@(localhost|127\.0\.0\.1|::1)(:\d+)?(\/|$)/i.test(url);
}

function normalizeConnectionString(url = '') {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    const sslmode = String(parsed.searchParams.get('sslmode') || '').toLowerCase();
    // Avoid libpq v9+ ambiguity when pg `ssl` option is explicitly configured.
    if (sslmode === 'prefer' || sslmode === 'require' || sslmode === 'verify-ca') {
      parsed.searchParams.delete('sslmode');
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

function resolveSslConfig(url = '') {
  const mode = String(process.env.DATABASE_SSL || '').trim().toLowerCase();
  const isLocal = isLocalConnection(url);

  if (mode === 'disable' || mode === 'false' || isLocal) {
    return false;
  }

  const caPem =
    process.env.DATABASE_SSL_CA ||
    (process.env.DATABASE_SSL_CA_BASE64
      ? Buffer.from(process.env.DATABASE_SSL_CA_BASE64, 'base64').toString('utf8')
      : '');

  const rawReject = String(process.env.DATABASE_SSL_REJECT_UNAUTHORIZED || '')
    .trim()
    .toLowerCase();

  // Default to strict certificate verification unless explicitly opted out.
  const rejectUnauthorized = rawReject ? rawReject !== 'false' : true;

  if (caPem) {
    return {
      ca: caPem,
      rejectUnauthorized: true,
    };
  }

  return {
    rejectUnauthorized,
  };
}

const resolvedConnectionString = connectionString
  ? normalizeConnectionString(connectionString)
  : '';

const poolMaxRaw = Number(process.env.PG_POOL_MAX || 10);
const poolMax = Number.isFinite(poolMaxRaw) ? Math.max(1, Math.min(50, poolMaxRaw)) : 10;

export const pool = resolvedConnectionString
  ? new Pool({
      connectionString: resolvedConnectionString,
      ssl: resolveSslConfig(resolvedConnectionString),
      max: poolMax,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    })
  : null;

if (pool) {
  pool.on('error', (err) => {
    console.error('[PostgreSQL Pool Error]', {
      code: err?.code || 'UNKNOWN',
      message: err?.message || 'Unexpected pool error',
    });
  });
}

export async function query(text, params = []) {
  if (!pool) {
    throw new Error(
      'DATABASE_URL is not configured in .env. Please add your PostgreSQL connection string.'
    );
  }
  return pool.query(text, params);
}

export async function closePool() {
  if (!pool) return;
  await pool.end();
}

export default { query, pool, closePool };
