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
  { role: 'member', key: 'project:read', desc: 'View assigned workspace projects' },
  { role: 'member', key: 'task:write', desc: 'Create and update assigned tasks' },
  { role: 'member', key: 'comment:write', desc: 'Post comments and attachments on tasks' },
];

export async function applySchemaSql() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  await query(sql);
}

export async function seedRolesAndPermissions() {
  for (const item of DEFAULT_ROLE_PERMISSIONS) {
    const id = `perm-${item.role}-${item.key.replace(/[^a-z0-9]+/gi, '-')}`;
    await query(
      `INSERT INTO roles_permissions (id, role_name, permission_key, description)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (role_name, permission_key) DO NOTHING`,
      [id, item.role, item.key, item.desc]
    );
  }
}

export async function ensureDatabaseStructure() {
  await applySchemaSql();
  await seedRolesAndPermissions();
}
