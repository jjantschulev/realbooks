DROP INDEX charts_by_author;
CREATE INDEX charts_created ON charts (created_by, created_at) WHERE created_by IS NOT NULL;
