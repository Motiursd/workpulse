import pg from 'pg';

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL;

export const pool = connectionString
  ? new Pool({
      connectionString,
      ssl: connectionString.includes('localhost')
        ? false
        : { rejectUnauthorized: false },
    })
  : null;

export async function query(text, params = []) {
  if (!pool) {
    throw new Error(
      'DATABASE_URL is not configured in .env. Please add your PostgreSQL connection string.'
    );
  }
  return pool.query(text, params);
}

export default { query, pool };
