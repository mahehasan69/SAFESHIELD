CREATE UNIQUE INDEX IF NOT EXISTS idx_scan_jobs_one_active_per_channel
ON scan_jobs(channel_username)
WHERE status IN ('queued', 'running', 'needs_review');
