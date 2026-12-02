-- Report identifiers, template versioning and a durable status transition log.
ALTER TABLE reports ADD COLUMN report_code TEXT;
ALTER TABLE reports ADD COLUMN template_version TEXT NOT NULL DEFAULT '2026-12';
UPDATE reports SET report_code = 'SSF-' || upper(substr(replace(id,'-',''),1,10)) WHERE report_code IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_report_code ON reports(report_code);
CREATE TABLE IF NOT EXISTS report_status_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  report_id TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('system','admin')),
  actor_reference TEXT,
  details_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (report_id) REFERENCES reports(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_report_status_events_report_created ON report_status_events(report_id, created_at);
INSERT INTO report_status_events (report_id, from_status, to_status, actor_type, details_json, created_at)
SELECT id, NULL, status, 'system', '{"baseline":true,"note":"Earlier report status transitions were not recorded."}', created_at
FROM reports;
