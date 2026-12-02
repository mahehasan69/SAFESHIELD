-- Store only public message references and user-supplied review metadata.
-- Never store message bodies, media files, or suspected illegal sexual material.
CREATE TABLE IF NOT EXISTS evidence_submissions (
  id TEXT PRIMARY KEY,
  scan_job_id TEXT,
  requester_chat_id TEXT NOT NULL,
  channel_username TEXT NOT NULL,
  message_id TEXT NOT NULL,
  message_url TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other'
    CHECK (category IN (
      'illegal_sexual_exploitation',
      'nonconsensual_intimate_imagery',
      'illegal_pornography',
      'sexual_solicitation',
      'other'
    )),
  reporter_note TEXT,
  status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review', 'reviewed', 'dismissed', 'report_drafted')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  reviewed_at TEXT,
  FOREIGN KEY (scan_job_id) REFERENCES scan_jobs(id) ON DELETE SET NULL,
  UNIQUE (channel_username, message_id)
);

CREATE INDEX IF NOT EXISTS idx_evidence_channel_created
ON evidence_submissions(channel_username, created_at);

CREATE INDEX IF NOT EXISTS idx_evidence_status_created
ON evidence_submissions(status, created_at);
