-- Track Resend delivery events separately from reviewer-confirmed Telegram report states.
ALTER TABLE report_email_deliveries ADD COLUMN delivery_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE report_email_deliveries ADD COLUMN delivered_at TEXT;
ALTER TABLE report_email_deliveries ADD COLUMN last_event_at TEXT;

CREATE TABLE IF NOT EXISTS resend_webhook_events (
  svix_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  provider_message_id TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_resend_webhook_events_message ON resend_webhook_events(provider_message_id, received_at);
