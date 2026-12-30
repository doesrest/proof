CREATE TABLE keys (
  id TEXT PRIMARY KEY,
  workspace TEXT NOT NULL,
  name TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('agent', 'full')),
  hash TEXT NOT NULL UNIQUE,
  hint TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE INDEX keys_by_workspace ON keys (workspace, created_at);

CREATE TABLE sources (
  id TEXT PRIMARY KEY,
  workspace TEXT NOT NULL,
  name TEXT NOT NULL,
  url TEXT,
  digest TEXT NOT NULL,
  size INTEGER NOT NULL,
  problem TEXT,
  created_at INTEGER NOT NULL,
  read_at INTEGER NOT NULL
);
CREATE INDEX sources_by_workspace ON sources (workspace, created_at);

CREATE TABLE passages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id TEXT NOT NULL REFERENCES sources (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  text TEXT NOT NULL
);
CREATE INDEX passages_by_source ON passages (source_id, position);

CREATE VIRTUAL TABLE passages_search USING fts5 (text, passage UNINDEXED, source UNINDEXED, workspace UNINDEXED, tokenize = 'porter unicode61 remove_diacritics 2');

CREATE TABLE checks (
  id TEXT PRIMARY KEY,
  workspace TEXT NOT NULL,
  title TEXT NOT NULL,
  text TEXT NOT NULL,
  agent TEXT,
  only_sources TEXT,
  status TEXT NOT NULL CHECK (status IN ('waiting', 'working', 'done', 'failed')),
  problem TEXT,
  proven INTEGER NOT NULL DEFAULT 0,
  disputed INTEGER NOT NULL DEFAULT 0,
  unsupported INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  lease_until INTEGER,
  created_at INTEGER NOT NULL,
  finished_at INTEGER
);
CREATE INDEX checks_by_workspace ON checks (workspace, created_at);
CREATE INDEX checks_open ON checks (status, lease_until);

CREATE TABLE claims (
  id TEXT PRIMARY KEY,
  check_id TEXT NOT NULL REFERENCES checks (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  text TEXT NOT NULL,
  verdict TEXT NOT NULL CHECK (verdict IN ('proven', 'disputed', 'unsupported')),
  reason TEXT,
  quote TEXT,
  source_id TEXT REFERENCES sources (id) ON DELETE SET NULL,
  source_name TEXT
);
CREATE INDEX claims_by_check ON claims (check_id, position);
CREATE INDEX claims_by_source ON claims (source_id);
