-- Intake references for new posts delivered by Telegram to a bot
-- that has been added to a public channel with appropriate permissions.
-- Never store post text, captions, media, or suspected illegal material.
CREATE TABLE IF NOT EXISTS channel_post_intake (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_username TEXT NOT NULL,
  message_id TEXT NOT NULL,
  message_url TEXT NOT NULL,
  telegram_date INTEGER,
  status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review', 'reviewed', 'dismissed')),
  received_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (channel_username, message_id)
);

CREATE INDEX IF NOT EXISTS idx_channel_post_intake_status_received
ON channel_post_intake(status, received_at);

CREATE INDEX IF NOT EXISTS idx_channel_post_intake_channel_received
ON channel_post_intake(channel_username, received_at);
