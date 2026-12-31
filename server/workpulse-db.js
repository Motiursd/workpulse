import { query } from './db.js';
import { ensureDatabaseStructure } from './db/seedPermissions.js';

let schemaInitialized = false;

async function ensureCompositeWorkspaceConstraints() {
  // Ensure workspace_members has columns expected by RBAC & Search queries
  await query(`
    ALTER TABLE workspace_members
      ADD COLUMN IF NOT EXISTS email TEXT,
      ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_workspace_members_email_lower
      ON workspace_members (LOWER(email));
  `);

  // Ensure default workspace exists so legacy/default records satisfy FKs
  await query(`
    INSERT INTO workspaces (id, name, slug)
    VALUES ('ws-default', 'Default Workspace', 'default-workspace')
    ON CONFLICT (id) DO NOTHING;
  `);

  // Ensure projects has workspace_id and composite uniqueness (id, workspace_id)
  await query(`
    ALTER TABLE projects
      ADD COLUMN IF NOT EXISTS workspace_id TEXT REFERENCES workspaces(id) ON DELETE CASCADE;
  `);

  await query(`
    UPDATE projects
    SET workspace_id = 'ws-default'
    WHERE workspace_id IS NULL;
  `);

  await query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'projects_id_workspace_id_key'
      ) THEN
        ALTER TABLE projects
          ADD CONSTRAINT projects_id_workspace_id_key UNIQUE (id, workspace_id);
      END IF;
    END $$;
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_projects_workspace_id
      ON projects (workspace_id);
  `);

  // Ensure tasks has workspace_id and same-workspace composite FK to projects
  await query(`
    ALTER TABLE tasks
      ADD COLUMN IF NOT EXISTS workspace_id TEXT REFERENCES workspaces(id) ON DELETE CASCADE;
  `);

  await query(`
    UPDATE tasks t
    SET workspace_id = COALESCE(
      (SELECT p.workspace_id FROM projects p WHERE p.id = t.project_id LIMIT 1),
      'ws-default'
    )
    WHERE t.workspace_id IS NULL;
  `);

  await query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_tasks_project_workspace'
      ) THEN
        ALTER TABLE tasks
          ADD CONSTRAINT fk_tasks_project_workspace
          FOREIGN KEY (project_id, workspace_id)
          REFERENCES projects (id, workspace_id)
          ON DELETE CASCADE;
      END IF;
    EXCEPTION
      WHEN others THEN
        -- Skip if legacy orphan rows exist; fix orphan rows before enforcing FK
        RAISE NOTICE '[WorkPulse DB] Skipped fk_tasks_project_workspace: %', SQLERRM;
    END $$;
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_tasks_workspace_workspace_status
      ON tasks (workspace_id, status);
  `);

  // Ensure calendar_events also scopes by workspace_id
  await query(`
    ALTER TABLE calendar_events
      ADD COLUMN IF NOT EXISTS workspace_id TEXT REFERENCES workspaces(id) ON DELETE CASCADE;
  `);

  await query(`
    UPDATE calendar_events
    SET workspace_id = 'ws-default'
    WHERE workspace_id IS NULL;
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_calendar_events_workspace_range
      ON calendar_events (workspace_id, starts_at, ends_at);
  `);
}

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

  await query(`
    CREATE TABLE IF NOT EXISTS auth_otps (
      email TEXT PRIMARY KEY,
      purpose TEXT NOT NULL DEFAULT 'register',
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 5,
      verified BOOLEAN NOT NULL DEFAULT FALSE,
      verified_at TIMESTAMPTZ,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_auth_otps_expires_at ON auth_otps (expires_at);
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      email TEXT PRIMARY KEY,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 5,
      expires_at TIMESTAMPTZ NOT NULL,
      used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS revoked_tokens (
      jti TEXT PRIMARY KEY,
      user_id TEXT,
      token_type TEXT NOT NULL DEFAULT 'access',
      expires_at TIMESTAMPTZ NOT NULL,
      revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires_at
      ON revoked_tokens (expires_at);
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id BIGSERIAL PRIMARY KEY,
      request_id TEXT,
      actor_id TEXT,
      actor_email TEXT,
      action TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT,
      meta JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
      ON audit_logs (created_at DESC);
  `);

  // Phase 1: Workspaces & Membership
  await query(`
    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS workspace_members (
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      email TEXT,
      role TEXT NOT NULL DEFAULT 'member',
      status TEXT NOT NULL DEFAULT 'active',
      joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (workspace_id, user_id)
    );
  `);

  // Phase 1: Core Projects & Tasks
  await query(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (id, workspace_id)
    );
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_projects_workspace_id ON projects (workspace_id);
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'todo',
      priority TEXT NOT NULL DEFAULT 'medium',
      assignee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      due_date TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT fk_tasks_project_workspace
        FOREIGN KEY (project_id, workspace_id)
        REFERENCES projects (id, workspace_id)
        ON DELETE CASCADE
    );
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_tasks_project_status ON tasks (project_id, status);
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_tasks_workspace_id ON tasks (workspace_id);
  `);

  // Phase 1: Task Comments & File Attachments
  await query(`
    CREATE TABLE IF NOT EXISTS task_comments (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      body TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_task_comments_task_id
      ON task_comments (task_id, created_at ASC);
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS task_attachments (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
      size_bytes BIGINT NOT NULL DEFAULT 0,
      storage_key TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // Phase 1: Database-Backed Calendar & Persistent Notifications
  await query(`
    CREATE TABLE IF NOT EXISTS calendar_events (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      starts_at TIMESTAMPTZ NOT NULL,
      ends_at TIMESTAMPTZ NOT NULL,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_calendar_events_range
      ON calendar_events (starts_at, ends_at);
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL DEFAULT 'info',
      title TEXT NOT NULL,
      body TEXT DEFAULT '',
      href TEXT DEFAULT '',
      read_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await query(`
    ALTER TABLE notifications ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
      ON notifications (user_id, created_at DESC)
      WHERE read_at IS NULL;
  `);

  await ensureCompositeWorkspaceConstraints();
  await ensureDatabaseStructure();

  schemaInitialized = true;
  return true;
}

export async function cleanupExpiredAuthRecords() {
  await query(`DELETE FROM auth_otps WHERE expires_at <= NOW()`);
  await query(
    `DELETE FROM password_reset_tokens
     WHERE expires_at <= NOW() OR (used_at IS NOT NULL AND used_at < NOW() - INTERVAL '7 days')`
  );
  await query(`DELETE FROM revoked_tokens WHERE expires_at <= NOW()`);
}

export default { ensureWorkpulseSchema, cleanupExpiredAuthRecords };
