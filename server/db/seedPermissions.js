import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { query } from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_ROLE_PERMISSIONS = [
  { role: 'admin', key: 'workspace:manage', desc: 'Manage workspace settings and members' },
  { role: 'admin', key: 'project:delete', desc: 'Delete any workspace project' },
  { role: 'admin', key: 'audit:read', desc: 'View activity and audit logs' },
  { role: 'admin', key: 'project:write', desc: 'Create and edit projects' },
  { role: 'admin', key: 'task:write', desc: 'Create, assign, and update tasks' },
  { role: 'admin', key: 'calendar:write', desc: 'Create and manage workspace calendar events' },
  { role: 'admin', key: 'ai:use', desc: 'Run AI assist, planning, and risk analysis' },
  { role: 'member', key: 'project:read', desc: 'View assigned workspace projects' },
  { role: 'member', key: 'task:write', desc: 'Create and update assigned tasks' },
  { role: 'member', key: 'comment:write', desc: 'Post comments and attachments on tasks' },
  { role: 'member', key: 'notification:read', desc: 'Read and manage personal notifications' },
  { role: 'member', key: 'ai:use', desc: 'Run AI task and summary assistance' },
];

let schemaEnsuredPromise = null;

async function ensureLegacyColumnsForIndexes() {
  const checks = [
    {
      table: 'employee_availability',
      columnSql: 'ALTER TABLE employee_availability ADD COLUMN IF NOT EXISTS user_id VARCHAR(64)',
    },
    {
      table: 'projects',
      columnSql: 'ALTER TABLE projects ADD COLUMN IF NOT EXISTS workspace_id TEXT',
    },
    {
      table: 'tasks',
      columnSql: 'ALTER TABLE tasks ADD COLUMN IF NOT EXISTS due_date TIMESTAMPTZ',
    },
  ];

  for (const item of checks) {
    const exists = await query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = $1`,
      [item.table]
    );
    if (exists.rows?.length) {
      await query(item.columnSql).catch(() => {});
    }
  }
}

function splitSqlStatements(sql) {
  const statements = [];
  let current = '';
  let inSingleQuote = false;
  let dollarTag = null;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (dollarTag) {
      current += ch;
      if (sql.startsWith(dollarTag, i)) {
        current += sql.slice(i + 1, i + dollarTag.length);
        i += dollarTag.length - 1;
        dollarTag = null;
      }
      continue;
    }

    if (inSingleQuote) {
      current += ch;
      if (ch === "'" && next === "'") {
        current += next;
        i += 1;
      } else if (ch === "'") {
        inSingleQuote = false;
      }
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
      current += ch;
      continue;
    }

    if (ch === '$') {
      const match = sql.slice(i).match(/^\$[A-Za-z0-9_]*\$/);
      if (match) {
        dollarTag = match[0];
        current += dollarTag;
        i += dollarTag.length - 1;
        continue;
      }
    }

    if (ch === ';') {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = '';
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

export async function applySchemaSql() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  if (!fs.existsSync(schemaPath)) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn('[applySchemaSql] schema.sql not found, skipping file apply:', schemaPath);
    }
    return false;
  }

  const sql = fs.readFileSync(schemaPath, 'utf8');
  await ensureLegacyColumnsForIndexes();

  try {
    await query(sql);
  } catch (err) {
    if (err?.code !== '42703') {
      throw err;
    }

    const statements = splitSqlStatements(sql);
    for (const stmt of statements) {
      const cleaned = stmt.replace(/^\s*(--[^\n]*\n|\s)+/g, '').trim();
      if (!cleaned) continue;

      try {
        await query(cleaned);
      } catch (stmtErr) {
        if (stmtErr?.code === '42703' && /^CREATE\s+(UNIQUE\s+)?INDEX/i.test(cleaned)) {
          console.warn('[applySchemaSql] Skipping index due to missing column:', stmtErr.message);
          continue;
        }
        throw stmtErr;
      }
    }
  }

  return true;
}

export async function seedRolesAndPermissions() {
  const tableExists = await query(
    `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'roles_permissions'`
  );
  if (!tableExists.rows?.length) {
    return false;
  }

  for (const item of DEFAULT_ROLE_PERMISSIONS) {
    const id = `perm-${item.role}-${item.key.replace(/[^a-z0-9]+/gi, '-')}`;
    await query(
      `INSERT INTO roles_permissions (id, role_name, permission_key, description)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (role_name, permission_key) DO NOTHING`,
      [id, item.role, item.key, item.desc]
    );
  }
  return true;
}

export async function ensureDatabaseStructure() {
  if (!schemaEnsuredPromise) {
    schemaEnsuredPromise = (async () => {
      await applySchemaSql();
      await seedRolesAndPermissions();
    })().catch((err) => {
      schemaEnsuredPromise = null;
      throw err;
    });
  }
  return schemaEnsuredPromise;
}
