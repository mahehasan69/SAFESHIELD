-- Human-reviewed report drafts and manually recorded Telegram submission states.
-- SAFESHIELD never submits complaints automatically.
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  evidence_id TEXT NOT NULL UNIQUE,
  created_by_chat_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'approved'
    CHECK (status IN ('approved', 'submitted', 'acknowledged', 'rejected')),
  draft_text TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  submitted_at TEXT,
  acknowledged_at TEXT,
  FOREIGN KEY (evidence_id) REFERENCES evidence_submissions(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_reports_status_created
ON reports(status, created_at);
