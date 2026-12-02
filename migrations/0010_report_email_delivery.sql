-- Track transactional Telegram report email handoffs through Resend.
CREATE TABLE IF NOT EXISTS report_email_deliveries (
  report_id TEXT NOT NULL,
  destination TEXT NOT NULL CHECK (destination IN ('abuse@telegram.org','stopCA@telegram.org')),
  status TEXT NOT NULL CHECK (status IN ('sending','sent','failed')),
  provider_message_id TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (report_id, destination),
  FOREIGN KEY (report_id) REFERENCES reports(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_report_email_deliveries_status ON report_email_deliveries(status, updated_at);
