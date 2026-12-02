-- Reviewer-entered policy assessment checklist. This stores no Telegram post content.
CREATE TABLE IF NOT EXISTS policy_assessments (
  id TEXT PRIMARY KEY,
  evidence_id TEXT NOT NULL UNIQUE,
  reviewer_chat_id TEXT NOT NULL,
  reference_accessible INTEGER NOT NULL CHECK (reference_accessible IN (0,1)),
  public_context_reviewed INTEGER NOT NULL CHECK (public_context_reviewed IN (0,1)),
  category_supported INTEGER NOT NULL CHECK (category_supported IN (0,1)),
  urgency_considered INTEGER NOT NULL CHECK (urgency_considered IN (0,1)),
  reviewer_outcome TEXT NOT NULL CHECK (reviewer_outcome IN ('needs_more_information','not_supported','ready_for_report_draft')),
  triage_priority TEXT NOT NULL CHECK (triage_priority IN ('priority_review','standard_review','undetermined')),
  reviewer_notes TEXT,
  assessed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (evidence_id) REFERENCES evidence_submissions(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_policy_assessments_outcome ON policy_assessments(reviewer_outcome, assessed_at);
