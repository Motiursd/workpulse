import pg from 'pg';

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL;

function isLocalConnection(url = '') {
  return /@(localhost|127\.0\.0\.1|::1)(:\d+)?(\/|$)/i.test(url);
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

  const rejectUnauthorized =
    String(process.env.DATABASE_SSL_REJECT_UNAUTHORIZED || 'true')
      .trim()
      .toLowerCase() !== 'false';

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

export const pool = connectionString
  ? new Pool({
      connectionString,
      ssl: resolveSslConfig(connectionString),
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

export default { query, pool };
