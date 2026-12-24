CREATE TABLE charts (
  song TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE variations (
  id TEXT PRIMARY KEY,
  song TEXT NOT NULL REFERENCES charts (song),
  name TEXT NOT NULL,
  chords TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX variations_by_song ON variations (song, created_at);
