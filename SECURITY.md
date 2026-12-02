# Security Policy

## Reporting vulnerabilities

Do not publish secrets, bot tokens, webhook tokens, personal data, or potentially illegal sexual material in GitHub issues. Contact the repository owner privately with a concise description and safe reproduction steps.

## Project safeguards

- Never commit Telegram bot tokens, webhook secrets, API keys, or Cloudflare credentials.
- Keep Worker secrets in Cloudflare's secret store.
- Validate the Telegram webhook secret header before processing updates.
- Accept only public Telegram channel references; do not fetch arbitrary user-supplied URLs.
- Do not download, store, reproduce, or redistribute suspected child sexual abuse material.
- Treat automated content classifications as leads, not proof.
- Deduplicate reports and use authorized reporting channels only.
- Do not claim Telegram has restricted a channel unless that outcome is independently confirmed.

## Data minimization

The initial queue stores a Telegram chat identifier to support request handling, plus public channel identifiers and operational audit metadata. Before public launch, implement documented retention periods, deletion workflows, access controls, and an administrator audit trail.
