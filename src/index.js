import { parsePublicMessageLink, isEvidenceCategory } from "./intelligence.js";
const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function textResponse(body, status = 200) {
  return new Response(body, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
  });
}

/** Accept only a public Telegram channel username or public t.me URL. */
export function parsePublicChannelInput(input) {
  if (typeof input !== "string") return null;
  const value = input.trim();
  if (!value || value.length > 300) return null;

  let username = null;
  if (/^@[A-Za-z0-9_]{5,32}$/.test(value)) {
    username = value.slice(1);
  } else {
    let parsed;
    try {
      parsed = new URL(value);
    } catch {
      return null;
    }

    const host = parsed.hostname.toLowerCase();
    if (!["t.me", "www.t.me", "telegram.me", "www.telegram.me"].includes(host)) return null;
    if (parsed.username || parsed.password) return null;
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;

    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length === 1) {
      [username] = parts;
    } else if (parts.length === 2 && parts[0] === "s") {
      username = parts[1];
    } else {
      return null;
    }
  }

  if (!username || !/^[A-Za-z0-9_]{5,32}$/.test(username)) return null;
  const normalized = username.toLowerCase();
  return { username: normalized, url: `https://t.me/${normalized}` };
}

async function telegramCall(env, method, payload) {
  if (!env.BOT_TOKEN) throw new Error("BOT_TOKEN is not configured");
  const response = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error(`Telegram API returned HTTP ${response.status}`);
  const result = await response.json();
  if (!result.ok) throw new Error("Telegram API rejected the request");
  return result;
}

const SCAN_BUTTON = {
  inline_keyboard: [[{ text: "🔎 Scan Channel", callback_data: "scan_channel" }]]
};

async function sendMessage(env, chatId, message, replyMarkup = null) {
  return telegramCall(env, "sendMessage", {
    chat_id: chatId,
    text: message,
    disable_web_page_preview: true,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {})
  });
}

async function recordAudit(env, jobId, eventType, actorType, metadata = {}) {
  await env.DB.prepare(
    "INSERT INTO audit_events (job_id, event_type, actor_type, metadata_json) VALUES (?, ?, ?, ?)"
  ).bind(jobId, eventType, actorType, JSON.stringify(metadata)).run();
}

async function enqueueScan(env, chatId, channel) {
  const existing = await env.DB.prepare(
    "SELECT id FROM scan_jobs WHERE channel_username = ? AND status IN ('queued', 'running', 'needs_review') ORDER BY created_at DESC LIMIT 1"
  ).bind(channel.username).first();

  if (existing) return { id: existing.id, duplicate: true };

  const id = crypto.randomUUID();
  const inserted = await env.DB.prepare(
    "INSERT OR IGNORE INTO scan_jobs (id, requester_chat_id, channel_username, channel_url, status) VALUES (?, ?, ?, ?, 'queued')"
  ).bind(id, String(chatId), channel.username, channel.url).run();

  if (inserted.meta?.changes === 0) {
    const duplicate = await env.DB.prepare(
      "SELECT id FROM scan_jobs WHERE channel_username = ? AND status IN ('queued', 'running', 'needs_review') ORDER BY created_at DESC LIMIT 1"
    ).bind(channel.username).first();
    if (duplicate) return { id: duplicate.id, duplicate: true };
    throw new Error("Unable to create scan job");
  }

  await recordAudit(env, id, "scan_request_queued", "user", {
    channel_username: channel.username
  });
  return { id, duplicate: false };
}

async function enqueueEvidence(env, chatId, reference, category) {
  const id = crypto.randomUUID();
  const result = await env.DB.prepare(
    "INSERT OR IGNORE INTO evidence_submissions (id, requester_chat_id, channel_username, message_id, message_url, category) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(id, String(chatId), reference.username, reference.messageId, reference.messageUrl, category).run();

  if (result.meta?.changes === 0) {
    const existing = await env.DB.prepare(
      "SELECT id, status FROM evidence_submissions WHERE channel_username = ? AND message_id = ?"
    ).bind(reference.username, reference.messageId).first();
    return { id: existing?.id ?? null, duplicate: true, status: existing?.status ?? "pending_review" };
  }

  await recordAudit(env, null, "evidence_reference_submitted", "user", {
    evidence_id: id,
    channel_username: reference.username,
    message_id: reference.messageId,
    category
  });
  return { id, duplicate: false, status: "pending_review" };
}

async function handleTelegramUpdate(update, env) {
  // Telegram delivers new channel posts to bots that have been added to the
  // channel with appropriate admin permissions. We store only a public
  // message reference and timestamp, never the post body or attached media.
  const channelPost = update?.channel_post;
  if (channelPost) {
    const chat = channelPost.chat;
    const messageId = channelPost.message_id;
    const username = typeof chat?.username === "string" ? chat.username.toLowerCase() : null;
    if (chat?.type === "channel" && username && /^[a-z0-9_]{5,32}$/.test(username)
        && Number.isSafeInteger(messageId) && messageId > 0) {
      const messageUrl = `https://t.me/${username}/${messageId}`;
      const inserted = await env.DB.prepare(
        "INSERT OR IGNORE INTO channel_post_intake (channel_username, message_id, message_url, telegram_date) VALUES (?, ?, ?, ?)"
      ).bind(username, String(messageId), messageUrl,
        Number.isSafeInteger(channelPost.date) ? channelPost.date : null).run();
      if (inserted.meta?.changes > 0) {
        await recordAudit(env, null, "authorized_channel_post_reference_received", "telegram", {
          channel_username: username,
          message_id: String(messageId)
        });
      }
    }
    return;
  }

  const callback = update?.callback_query;
  if (callback) {
    if (callback.data === "scan_channel" && callback.message?.chat?.id) {
      await telegramCall(env, "answerCallbackQuery", {
        callback_query_id: callback.id,
        text: "Ready to review a public channel."
      });
      await sendMessage(env, callback.message.chat.id,
        "Send a public channel username or link, for example @channelname or https://t.me/channelname.\n\nThis creates a review request; it does not scan channel history. SAFESHIELD can review specific public message links you submit, and posts the bot is authorized to receive."
      );
    } else {
      await telegramCall(env, "answerCallbackQuery", {
        callback_query_id: callback.id,
        text: "This button is not available."
      });
    }
    return;
  }

  const message = update?.message;
  const chatId = message?.chat?.id;
  const rawText = message?.text;
  if (!chatId || typeof rawText !== "string") return;

  const input = rawText.trim();
  const firstToken = input.split(/\s+/, 1)[0];
  const command = firstToken.split("@")[0].toLowerCase();

  if (command === "/start") {
    await sendMessage(env, chatId,
      "Welcome to SAFESHIELD. I help organize evidence-based safety assessments of public Telegram channels.\n\nTap Scan Channel to submit a public channel for review, or use /evidence to submit a specific public message link. A queued request is not a completed scan or a confirmed violation.", SCAN_BUTTON
    );
    return;
  }

  if (command === "/help") {
    await sendMessage(env, chatId,
      "Commands:\n/start — introduction and Scan Channel button\n/scan — queue a public channel review request (not a history scan)\n/evidence — submit one public message link for review\n/help — this help\n\nEvidence syntax: /evidence https://t.me/channelname/123 [category]. Categories: illegal_sexual_exploitation, nonconsensual_intimate_imagery, illegal_pornography, sexual_solicitation, other.", SCAN_BUTTON
    );
    return;
  }

  if (command === "/scan") {
    const remainder = input.slice(firstToken.length).trim();
    if (!remainder) {
      await sendMessage(env, chatId,
        "Send a public channel username or link, for example @channelname or https://t.me/channelname."
      );
      return;
    }
    const channel = parsePublicChannelInput(remainder);
    if (!channel) {
      await sendMessage(env, chatId,
        "I couldn't validate that as a public channel. Send @channelname or a public https://t.me/channelname link. Private invite links and message links are not accepted."
      );
      return;
    }
    const job = await enqueueScan(env, chatId, channel);
    await sendMessage(env, chatId, job.duplicate
      ? `A scan request for @${channel.username} is already queued or under review. Request ID: ${job.id}. No scan result is available yet.`
      : `Request received for @${channel.username}.\nRequest ID: ${job.id}\nStatus: queued\n\nThe channel has not been inspected yet. No channel history is scanned. Submit specific public message links with /evidence for human review.`
    );
    return;
  }

  if (command === "/evidence") {
    const remainder = input.slice(firstToken.length).trim();
    const parts = remainder ? remainder.split(/\s+/) : [];
    if (parts.length < 1 || parts.length > 2) {
      await sendMessage(env, chatId,
        "Use /evidence https://t.me/channelname/123 [category]. Categories: illegal_sexual_exploitation, nonconsensual_intimate_imagery, illegal_pornography, sexual_solicitation, other."
      );
      return;
    }
    const reference = parsePublicMessageLink(parts[0]);
    const category = parts[1] ?? "other";
    if (!reference || !isEvidenceCategory(category)) {
      await sendMessage(env, chatId,
        "I couldn't validate that public message link or category. Use a public t.me/channel/message link and one of the listed categories."
      );
      return;
    }
    const evidence = await enqueueEvidence(env, chatId, reference, category);
    await sendMessage(env, chatId, evidence.duplicate
      ? `That message link is already in SAFESHIELD. Evidence ID: ${evidence.id}. Status: ${evidence.status}.`
      : `Evidence reference received for @${reference.username}, message ${reference.messageId}.\nEvidence ID: ${evidence.id}\nStatus: pending review.\n\nOnly the link and category were stored. The message has not been independently verified, and this is not a full-channel scan or a confirmed violation.`
    );
    return;
  }

  const channel = parsePublicChannelInput(input);
  if (channel) {
    const job = await enqueueScan(env, chatId, channel);
    await sendMessage(env, chatId, job.duplicate
      ? `A request for @${channel.username} is already queued or under review. Request ID: ${job.id}.`
      : `Request queued for @${channel.username}. Request ID: ${job.id}. The channel has not been scanned yet.`
    );
    return;
  }

  await sendMessage(env, chatId, "I didn't recognize that request. Use /scan to queue a channel request or /evidence to submit a specific public message link.");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      try {
        await env.DB.prepare("SELECT 1 AS ok").first();
        return json({ ok: true, service: "safeshield", version: "0.1.0", database: "connected" });
      } catch {
        return json({ ok: false, service: "safeshield", database: "unavailable" }, 503);
      }
    }

    if (request.method === "POST" && url.pathname === "/telegram/webhook") {
      const expected = env.TELEGRAM_WEBHOOK_SECRET;
      const received = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
      if (!expected || !received || received !== expected) return textResponse("Unauthorized", 401);

      let update;
      try {
        update = await request.json();
      } catch {
        return textResponse("Invalid JSON", 400);
      }

      try {
        await handleTelegramUpdate(update, env);
        return json({ ok: true });
      } catch (error) {
        // Never log bot tokens, secrets, message bodies, or user content.
        console.error("Webhook processing failed:", error instanceof Error ? error.message : "unknown error");
        return json({ ok: false }, 500);
      }
    }

    if (url.pathname === "/telegram/webhook") return textResponse("Method Not Allowed", 405);
    return json({ error: "Not found" }, 404);
  }
};
