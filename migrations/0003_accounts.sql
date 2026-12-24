CREATE TABLE users (
  email TEXT PRIMARY KEY,
  whop_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  picture TEXT,
  role TEXT NOT NULL CHECK (role IN ('waiting', 'member', 'admin')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL REFERENCES users (email) ON UPDATE CASCADE ON DELETE CASCADE,
  access_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  checked_at INTEGER NOT NULL
);

CREATE INDEX sessions_by_email ON sessions (email);

CREATE TABLE saved (
  email TEXT NOT NULL REFERENCES users (email) ON UPDATE CASCADE ON DELETE CASCADE,
  name TEXT NOT NULL,
  value TEXT NOT NULL,
  changed_at INTEGER NOT NULL,
  revision INTEGER NOT NULL,
  PRIMARY KEY (email, name)
) WITHOUT ROWID;

DROP TABLE variations;

CREATE TABLE variations (
  id TEXT PRIMARY KEY,
  song TEXT NOT NULL REFERENCES charts (song),
  author TEXT NOT NULL REFERENCES users (email) ON UPDATE CASCADE ON DELETE CASCADE,
  name TEXT NOT NULL,
  chords TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX variations_by_song ON variations (song, created_at);
CREATE INDEX variations_by_author ON variations (author);
