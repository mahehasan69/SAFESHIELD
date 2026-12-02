# SAFESHIELD

A Cloudflare-first Telegram safety-reporting project. The first milestone provides a secure Telegram webhook and a durable scan-request queue. Channel inspection and policy analysis are future milestones; this foundation does not claim to scan channels or submit reports yet.

## Current status

- [x] Secure webhook secret validation
- [x] Telegram /start, /help, and /scan commands
- [x] Public channel-link validation
- [x] D1 scan-job queue with duplicate active-job protection
- [x] Health endpoint and automated unit tests
- [ ] Authorized public-channel content retrieval
- [ ] Coverage-aware multimodal analysis
- [ ] Policy mapping and evidence report generation
- [ ] Authorized Telegram complaint delivery and status tracking
- [ ] Admin dashboard

## Architecture

- Cloudflare Workers — webhook/API runtime
- Cloudflare D1 — scan jobs and audit events
- Telegram Bot API — bot messages and webhook updates

The bot accepts only public channel usernames and public t.me links. Private invite links and arbitrary URLs are rejected. It does not download or store sexual media. Suspected child sexual exploitation must be escalated without downloading, copying, or redistributing the material.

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
- /scan — instructions for submitting a public channel
- Send @channelname or https://t.me/channelname to enqueue a scan request

At this stage, a queued request means only that the request was validated and stored. It does not mean the channel was inspected, a violation was confirmed, or a complaint was sent.

## Data and safety

D1 stores the requester chat ID, normalized public channel username, job status, timestamps, and audit metadata needed to operate the queue. Add a retention/deletion policy before public launch. Do not store credentials, private invite links, explicit media, or suspected child sexual abuse material.

Automated complaints must be factual, deduplicated, policy-grounded, and limited to authorized reporting routes. AI classifications are leads, not proof; ambiguous findings require review. Telegram independently decides whether content violates its rules and what action to take.

## License

No license has been selected yet. Add one before accepting external contributions.
