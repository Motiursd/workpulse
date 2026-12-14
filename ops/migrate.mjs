import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import db from '../server/db.js';

const env = process.env;

if (
  env.WORKPULSE_DEMO !== 'true' ||
  env.VITE_LIVE_WORKSPACE !== 'true' ||
  env.VITE_USE_MOCK !== 'false' ||
  env.VITE_API_BASE_URL !== '/api'
) {
  throw new Error('Check the US-08 staging flags');
}

if (!db.pool) {
  throw new Error('DATABASE_URL is missing');
}

const sql = await readFile(
  new URL('../server/db/schema.sql', import.meta.url),
  'utf8'
);

const client = await db.pool.connect();

try {
  await client.query('BEGIN');

  await client.query(
    "SET LOCAL lock_timeout = '10s'"
  );

  await client.query(sql);

  await client.query(
    'SELECT id, email, refresh_token FROM users LIMIT 0'
  );

  await client.query(
    'SELECT id, owner_id FROM projects LIMIT 0'
  );

  await client.query(
    'SELECT id, project_id FROM tasks LIMIT 0'
  );

  await client.query(
    'SELECT id, user_id FROM team_members LIMIT 0'
  );

  await client.query(`
    CREATE TABLE IF NOT EXISTS demo_workspace (
      id smallint PRIMARY KEY CHECK (id=1),
      revision bigint NOT NULL DEFAULT 0,
      payload jsonb NOT NULL DEFAULT '{}'::jsonb
    );

    INSERT INTO demo_workspace(id)
    VALUES(1)
    ON CONFLICT(id) DO NOTHING;
  `);

  await client.query('COMMIT');

  console.log(
    'SCHEMA_OK users projects tasks team_members demo_workspace'
  );

} catch (err) {
  await client.query('ROLLBACK');

  console.error('SCHEMA_FAILED', err.code);

  process.exitCode = 1;

} finally {
  client.release();

  await db.pool.end();
}