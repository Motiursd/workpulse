import { query } from './db.js';
import { ensureDatabaseStructure } from './db/seedPermissions.js';

let schemaInitialized = false;

export async function ensureWorkpulseSchema() {
  if (schemaInitialized) return true;

  await query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT,
      role TEXT NOT NULL DEFAULT 'member',
      avatar TEXT DEFAULT '',
      provider TEXT NOT NULL DEFAULT 'email',
      email_verified BOOLEAN NOT NULL DEFAULT FALSE,
      refresh_token TEXT,
      last_login_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email));
  `);

  await ensureDatabaseStructure();

  schemaInitialized = true;
  return true;
}

export default { ensureWorkpulseSchema };
