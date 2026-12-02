-- Advanced evidence history and transparent reference-quality metadata.
-- No message bodies or media are stored. Existing records are preserved.
ALTER TABLE evidence_submissions
  ADD COLUMN duplicate_count INTEGER NOT NULL DEFAULT 0;

ALTER TABLE evidence_submissions
  ADD COLUMN last_duplicate_at TEXT;

ALTER TABLE evidence_submissions
  ADD COLUMN source_type TEXT NOT NULL DEFAULT 'user_submitted_link'
  CHECK (source_type IN ('user_submitted_link', 'authorized_channel_post_reference'));

CREATE TABLE IF NOT EXISTS evidence_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  evidence_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('system', 'user', 'admin')),
  details_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (evidence_id) REFERENCES evidence_submissions(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_evidence_events_evidence_created
  ON evidence_events(evidence_id, created_at);

CREATE INDEX IF NOT EXISTS idx_evidence_events_created
  ON evidence_events(created_at);

-- Establish a truthful baseline for records that predate event history.
INSERT INTO evidence_events (evidence_id, event_type, actor_type, details_json, created_at)
SELECT id, 'history_baseline_imported', 'system',
       '{"baseline":true,"note":"Earlier actions were not historically recorded."}',
       created_at
FROM evidence_submissions;
