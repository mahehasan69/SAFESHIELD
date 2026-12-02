PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS scan_jobs (
  id TEXT PRIMARY KEY,
  requester_chat_id TEXT NOT NULL,
  channel_username TEXT NOT NULL,
  channel_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'needs_review', 'completed', 'failed', 'cancelled')),
  scan_coverage_json TEXT,
  result_summary TEXT,
  error_code TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  completed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_scan_jobs_status_created ON scan_jobs(status, created_at);
CREATE INDEX IF NOT EXISTS idx_scan_jobs_requester_created ON scan_jobs(requester_chat_id, created_at);
CREATE INDEX IF NOT EXISTS idx_scan_jobs_channel_created ON scan_jobs(channel_username, created_at);

CREATE TABLE IF NOT EXISTS audit_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id TEXT,
  event_type TEXT NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('system', 'user', 'admin')),
  metadata_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (job_id) REFERENCES scan_jobs(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_events_job_created ON audit_events(job_id, created_at);
