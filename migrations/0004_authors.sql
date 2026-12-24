ALTER TABLE charts ADD COLUMN created_by TEXT REFERENCES users (email) ON UPDATE CASCADE;
ALTER TABLE charts ADD COLUMN edited_by TEXT REFERENCES users (email) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE charts ADD COLUMN created_at TEXT;

UPDATE charts SET created_at = updated_at;

CREATE INDEX charts_by_author ON charts (created_by, created_at);
