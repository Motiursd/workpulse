CREATE TABLE IF NOT EXISTS calendar_connections (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL,
  provider VARCHAR(32) NOT NULL DEFAULT 'google',
  access_token_enc TEXT NOT NULL,
  refresh_token_enc TEXT,
  calendar_id VARCHAR(255) DEFAULT 'primary',
  synced_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS webhooks (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL,
  target_url TEXT NOT NULL,
  secret_hash VARCHAR(255) NOT NULL,
  events TEXT[] NOT NULL DEFAULT ARRAY['task.created'],
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS api_keys (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL,
  name VARCHAR(100) NOT NULL,
  key_prefix VARCHAR(16) NOT NULL,
  key_hash VARCHAR(255) NOT NULL,
  scopes TEXT[] NOT NULL DEFAULT ARRAY['read:tasks'],
  last_used_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);
