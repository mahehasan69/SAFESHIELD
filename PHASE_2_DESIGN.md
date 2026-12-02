# Phase 2 — Evidence Intelligence Engine

## Compliance boundary

The first Phase 2 implementation is an evidence-reference workflow, not a channel crawler. Telegram's API Terms prohibit using Telegram platform data to train, fine-tune, or otherwise develop, enhance, or deploy AI/ML systems; Telegram's Terms also prohibit scraping. The project therefore does not scrape channel history or send Telegram message content/media to an AI classifier.

Telegram's MTProto `messages.getHistory` method is user-only, not a Bot API method. Access through a user session would introduce account-security and policy risks and is not part of this implementation.

## Implemented foundation

- Validate public message links in `t.me/username/message_id` and `t.me/s/username/message_id` forms.
- Normalize links and reject private invite links, private channel IDs, message-less channel links, malformed IDs, credentials, ports, and non-Telegram hosts.
- Define a controlled evidence-category vocabulary.
- Produce conservative coverage summaries that count only submitted, validated references.
- Add D1 storage for user-submitted message references, user-selected category, optional short note, review status, and duplicate prevention.
- Store references and metadata only. Do not store message bodies, images, videos, or suspected child sexual abuse material.

## Evidence categories

- `illegal_sexual_exploitation`
- `nonconsensual_intimate_imagery`
- `illegal_pornography`
- `sexual_solicitation`
- `other`

These are intake labels, not automated findings or legal conclusions. Every item remains `pending_review` until a human review process is implemented.

## Coverage language

A report must state that it covers only the public message links submitted by the requester. It must never describe this as a full-channel scan or imply that unsubmitted messages were inspected.

## Next implementation steps

1. Add a Telegram `/evidence` intake command with category selection and clear consent/notice.
2. Persist submissions transactionally and show duplicate/validation outcomes.
3. Add a reviewer workflow to verify the linked public post and produce a factual report draft.
4. Add retention/deletion controls and audit events.
5. Keep final complaint submission user-confirmed through Telegram's official reporting routes.

## Official references

- Telegram API Terms: https://core.telegram.org/api/terms
- Telegram Terms: https://telegram.org/tos
- MTProto `messages.getHistory`: https://core.telegram.org/method/messages.getHistory
- Telegram FAQ, reporting illegal content: https://telegram.org/faq#q-there-s-illegal-content-on-telegram-how-do-i-take-it-down
