# SAFESHIELD

A Cloudflare-first Telegram safety-reporting project. The first milestone provides a secure Telegram webhook and a durable scan-request queue. The Phase 2 foundation validates user-submitted public message references and stores evidence metadata. It does not crawl channel history, classify Telegram content with AI/ML, or submit complaints.

## Current status

- [x] Secure webhook secret validation
- [x] Telegram /start, /help, and /scan commands
- [x] Public channel-link validation
- [x] D1 scan-job queue with duplicate active-job protection
- [x] Health endpoint and automated unit tests
- [x] Public message-link validation and normalization (Phase 2 foundation)
- [x] Conservative evidence coverage accounting (submitted links only)
- [x] D1 evidence-reference schema with duplicate protection
- [x] Telegram `/evidence` intake command with deduplication and pending-review status
- [x] Authorized new-channel-post reference intake (requires bot admin access; stores links and timestamps only)
- [x] Private-chat reviewer allowlist and pending-evidence queue
- [x] Human approval/rejection and factual report-draft generation
- [x] Manual submission and Telegram-acknowledgement status tracking (reviewer-confirmed only)
- [x] Initial web admin dashboard at /admin (Worker-hosted, same-origin)
- [x] Password login with signed, HttpOnly, Secure, SameSite=Strict sessions
- [x] Dashboard APIs for evidence review, report tracking, statistics, and audit activity

## Architecture

- Cloudflare Workers — webhook/API runtime
- Cloudflare D1 — scan jobs and audit events
- Telegram Bot API — bot messages and webhook updates (new channel posts only when the bot has been added with suitable channel permissions)

The bot currently accepts public channel usernames and public t.me channel links for scan-request queuing. Phase 2 adds a separate parser for individual public message links. Private invite links and arbitrary URLs are rejected. For channels where the bot is explicitly added with suitable admin permissions, Telegram can deliver new `channel_post` updates; SAFESHIELD stores only the public message reference and timestamp for human review, not post text, captions, or media. This does not retrieve historical posts. It does not download or store sexual media. Suspected child sexual exploitation must be escalated without downloading, copying, or redistributing the material.

## Local development

Requirements: Node.js 20+ and npm.

1. Install dependencies: npm install
2. Copy .dev.vars.example to .dev.vars and set local secrets.
3. Create a local D1 database and apply migrations:

   ```sh
   npx wrangler d1 create safeshield-db
   npx wrangler d1 migrations apply safeshield-db --local
   ```

4. Update database_id in wrangler.toml with the ID returned by Cloudflare.
5. Run tests and the local Worker:

   ```sh
   npm test
   npm run dev
   ```

## Cloudflare deployment

1. Create the D1 database with npx wrangler d1 create safeshield-db.
2. Put the returned database ID in wrangler.toml.
3. Apply the production migration:

   ```sh
   npx wrangler d1 migrations apply safeshield-db --remote
   ```

4. Add Worker secrets (never commit these values):

   ```sh
   npx wrangler secret put BOT_TOKEN
   npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
   ```

5. Deploy with npm run deploy.
6. Configure Telegram's webhook to point to https://YOUR-WORKER-DOMAIN/telegram/webhook. Set Telegram's secret_token to exactly the same value stored as TELEGRAM_WEBHOOK_SECRET.

## Bot usage

- /start — introduction
- /help — supported commands
- /scan — queue a public channel review request (not a history scan)
- Scan Channel button — opens the same public-channel request flow
- /evidence https://t.me/channelname/123 [category] — submit one public message reference for review
- /id — show your private chat ID for reviewer allowlist setup
- /review — list pending evidence (reviewer only)
- /approve EVIDENCE_ID — approve evidence and create a report draft (reviewer only)
- /reject EVIDENCE_ID — dismiss pending evidence (reviewer only)
- /marksubmitted REPORT_ID — record a manual Telegram submission (reviewer only)
- /acknowledged REPORT_ID — record a Telegram acknowledgement (reviewer only)
- /reportstatus REPORT_ID — view report status (reviewer only)
- Send @channelname or https://t.me/channelname to enqueue a scan request

The Scan Channel inline button creates the same request as /scan. Tapping it asks for a public channel username or link. To receive future channel posts, add the bot to that public channel with appropriate admin permissions; only posts delivered after access is granted can be captured as references. A queued channel request means only that the request was validated and stored. A Phase 2 evidence reference means only that a user supplied a public message link; it does not mean the post was independently verified, a violation was confirmed, or a complaint was sent. Reviewer commands are restricted to numeric Telegram chat IDs listed in the Cloudflare Worker variable ADMIN_CHAT_IDS (comma-separated). Send /id to the bot in a private chat, then add your numeric ID to that variable in the Cloudflare dashboard. Run /review to inspect pending links, /approve EVIDENCE_ID to create a cautious factual draft, or /reject EVIDENCE_ID to dismiss it. Copy the draft and submit it yourself through Telegram's official reporting interface. Only after doing so, use /marksubmitted REPORT_ID; use /acknowledged REPORT_ID only after you actually receive an acknowledgement. These status changes are reviewer-entered and are not independently verified by SAFESHIELD. SAFESHIELD does not send complaints automatically, cannot confirm Telegram enforcement, and does not mass-report.

## Data and safety

D1 stores the requester chat ID, normalized public channel username, job status, timestamps, audit metadata, and (after migration 0003) submitted public message references plus user-selected categories. Add a retention/deletion policy before public launch. Do not store credentials, private invite links, explicit media, or suspected child sexual abuse material.

SAFESHIELD does not scrape Telegram channel history or run AI/ML classification on Telegram content. Telegram's API Terms restrict using platform data to develop, enhance, or deploy AI/ML systems, and Telegram's Terms prohibit scraping. See PHASE_2_DESIGN.md. Complaint drafts must be factual, deduplicated, policy-grounded, and limited to authorized reporting routes. User-selected categories are intake labels, not verified findings; every submission remains pending human review. Telegram independently decides whether content violates its rules and what action to take.

## License

No license has been selected yet. Add one before accepting external contributions.


## Web admin dashboard

Open `https://safeshield.wonderlin.online/admin`. The initial dashboard is served by the same Worker and uses the existing D1 database, so the bot and web interface share the same evidence and report records.

Before signing in, add these as **Worker secrets** in Cloudflare Dashboard → Workers & Pages → safeshield → Settings → Variables and Secrets:

- `ADMIN_PASSWORD`: choose a unique password of at least 16 characters. Do not send it in chat or commit it.
- `ADMIN_SESSION_SECRET`: generate a separate random secret of at least 32 random bytes (for example, `openssl rand -hex 32`).

Save both as secrets, then reload `/admin`. Sessions expire after 8 hours and are stored in a Secure, HttpOnly, SameSite=Strict cookie. The dashboard exposes only reviewer operations and uses same-origin checks for state-changing requests. Keep the dashboard private and rotate credentials if they are exposed.

The dashboard shows pending evidence, approved drafts, manually submitted reports, acknowledgements, and recent audit events. Approval creates a report draft only. You must inspect the linked public message and submit the report yourself through Telegram's official process; status changes are based on your confirmation. No Telegram post body or media is downloaded or stored.
