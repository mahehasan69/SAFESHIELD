import { handleAdmin } from "./admin.js";
import { parsePublicMessageLink, isEvidenceCategory } from "./intelligence.js";
import { validatePolicyAssessment } from "./assessment.js";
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

function mainKeyboard(reviewer = false) {
  const rows = [
    [{ text: "🔎 Scan Channel", callback_data: "scan_channel" }],
    [{ text: "📥 Submit Evidence", callback_data: "submit_evidence" }]
  ];
  if (reviewer) rows.push(
    [{ text: "📋 Review Evidence", callback_data: "review_evidence" }],
    [{ text: "📄 My Reports", callback_data: "my_reports" }]
  );
  rows.push([{ text: "❓ Help", callback_data: "show_help" }]);
  return { inline_keyboard: rows };
}
function evidenceKeyboard(id) {
  return { inline_keyboard: [[
    { text: "✅ Approve & Draft", callback_data: "ev_approve:" + id },
    { text: "❌ Reject", callback_data: "ev_reject:" + id }
  ]] };
}
function reportKeyboard(id, status) {
  const rows = [];
  if (status === "approved") rows.push([{ text: "📤 Mark Submitted", callback_data: "rp_submitted:" + id }]);
  if (status === "submitted") rows.push([{ text: "📨 Record Acknowledgement", callback_data: "rp_ack:" + id }]);
  rows.push([{ text: "🔄 Refresh Status", callback_data: "rp_status:" + id }]);
  return { inline_keyboard: rows };
}

async function sendMessage(env, chatId, message, replyMarkup = null) {
  return telegramCall(env, "sendMessage", {
    chat_id: chatId,
    text: message,
    disable_web_page_preview: true,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {})
  });
}

async function recordAudit(env, jobId, eventType, actorType, metadata = {}) {
  const normalizedActor = actorType === "reviewer" ? "admin" : actorType === "telegram" ? "system" : actorType;
  await env.DB.prepare(
    "INSERT INTO audit_events (job_id, event_type, actor_type, metadata_json) VALUES (?, ?, ?, ?)"
  ).bind(jobId, eventType, normalizedActor, JSON.stringify(metadata)).run();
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

async function recordEvidenceEvent(env, evidenceId, eventType, actorType, details = {}) {
  const normalizedActor = actorType === "reviewer" ? "admin" : actorType === "telegram" ? "system" : actorType;
  await env.DB.prepare(
    "INSERT INTO evidence_events (evidence_id, event_type, actor_type, details_json) VALUES (?, ?, ?, ?)"
  ).bind(evidenceId, eventType, normalizedActor, JSON.stringify(details)).run();
}

async function enqueueEvidence(env, chatId, reference, category) {
  const id = crypto.randomUUID();
  const result = await env.DB.prepare(
    "INSERT OR IGNORE INTO evidence_submissions (id, requester_chat_id, channel_username, message_id, message_url, category) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(id, String(chatId), reference.username, reference.messageId, reference.messageUrl, category).run();

  if (result.meta?.changes === 0) {
    const existing = await env.DB.prepare(
      "SELECT id, status, duplicate_count FROM evidence_submissions WHERE channel_username = ? AND message_id = ?"
    ).bind(reference.username, reference.messageId).first();
    if (existing) {
      await env.DB.prepare(
        "UPDATE evidence_submissions SET duplicate_count = duplicate_count + 1, last_duplicate_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?"
      ).bind(existing.id).run();
      await recordEvidenceEvent(env, existing.id, "duplicate_submission", "user", {
        category,
        duplicate_count: Number(existing.duplicate_count || 0) + 1
      });
      await recordAudit(env, null, "duplicate_evidence_submission", "user", {
        evidence_id: existing.id,
        channel_username: reference.username,
        message_id: reference.messageId
      });
    }
    return { id: existing?.id ?? null, duplicate: true, status: existing?.status ?? "pending_review",
      duplicateCount: Number(existing?.duplicate_count || 0) + (existing ? 1 : 0) };
  }

  await recordEvidenceEvent(env, id, "evidence_received", "user", {
    category,
    source_type: "user_submitted_link",
    source_reference: reference.messageUrl
  });
  await recordAudit(env, null, "evidence_reference_submitted", "user", {
    evidence_id: id,
    channel_username: reference.username,
    message_id: reference.messageId,
    category
  });
  return { id, duplicate: false, status: "pending_review" };
}


function isAdmin(env, chatId) {
  return String(env.ADMIN_CHAT_IDS || "").split(",").map(x => x.trim()).filter(Boolean).includes(String(chatId));
}
function categoryLabel(category) {
  return ({
    illegal_sexual_exploitation: "Potential illegal sexual exploitation",
    nonconsensual_intimate_imagery: "Potential non-consensual intimate imagery",
    illegal_pornography: "Potential illegal pornography",
    sexual_solicitation: "Potential sexual solicitation",
    other: "Other / requires review"
  })[category] || "Other / requires review";
}
async function createReportDraft(env, chatId, evidenceId) {
  const e = await env.DB.prepare("SELECT id, message_url, category, status FROM evidence_submissions WHERE id = ?").bind(evidenceId).first();
  if (!e) return { error: "Evidence ID not found." };
  if (e.status !== "pending_review") return { error: "Only pending evidence can be approved." };
  const assessment = await env.DB.prepare("SELECT reviewer_outcome, reference_accessible, public_context_reviewed, category_supported, urgency_considered, triage_priority, reviewer_confidence FROM policy_assessments WHERE evidence_id = ?").bind(evidenceId).first();
  if (!assessment || assessment.reviewer_outcome !== "ready_for_report_draft"
      || !assessment.reference_accessible || !assessment.public_context_reviewed
      || !assessment.category_supported || !assessment.urgency_considered) {
    return { error: "Complete the policy assessment checklist and select 'Ready for report draft' before approval." };
  }
  const id = crypto.randomUUID();
  const reportCode = "SSF-" + id.replace(/-/g, "").slice(0, 10).toUpperCase();
  const draft = [
    "SAFESHIELD — TELEGRAM REVIEW REQUEST",
    "Report reference: " + reportCode,
    "Prepared: " + new Date().toISOString(),
    "",
    "PUBLIC MESSAGE REFERENCE",
    e.message_url,
    "",
    "REVIEWER-SELECTED CONCERN",
    categoryLabel(e.category),
    "Triage: " + assessment.triage_priority + " (routing aid only; not a finding)",
    "Reviewer confidence: " + assessment.reviewer_confidence + " (subjective reviewer estimate; not a model score)",
    "",
    "REVIEW CHECKLIST",
    "Public reference accessible: Yes",
    "Public context reviewed: Yes",
    "Selected category supported by reviewer: Yes",
    "Urgency considered: Yes",
    "",
    "REQUEST",
    "Please independently review this public message under Telegram's applicable rules. This is a reviewer-submitted concern, not an independently verified finding. SAFESHIELD has not determined that a policy violation occurred. Telegram makes its own assessment and enforcement decision."
  ].join("\n");
  const result = await env.DB.prepare("INSERT INTO reports (id, evidence_id, created_by_chat_id, status, draft_text, report_code, template_version) VALUES (?, ?, ?, 'approved', ?, ?, '2026-12')").bind(id, e.id, String(chatId), draft, reportCode).run();
  if (result.meta?.changes !== 1) throw new Error("Unable to create report draft");
  await env.DB.prepare("UPDATE evidence_submissions SET status = 'report_drafted', reviewed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND status = 'pending_review'").bind(e.id).run();
  await recordEvidenceEvent(env, e.id, "status_changed", "reviewer", { from: "pending_review", to: "report_drafted", report_id: id });
  await env.DB.prepare("INSERT INTO report_status_events (report_id,from_status,to_status,actor_type,actor_reference,details_json) VALUES (?,NULL,'approved','admin',?,?)").bind(id,String(chatId),JSON.stringify({event:"draft_created",template_version:"2026-12"})).run();
  await recordAudit(env, null, "report_draft_approved", "reviewer", { report_id: id, report_code: reportCode, evidence_id: e.id });
  return { id, reportCode, draft };
}
async function setReportStatus(env, chatId, id, from, to, eventType) {
  const r = await env.DB.prepare("UPDATE reports SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), submitted_at = CASE WHEN ? = 'submitted' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE submitted_at END, acknowledged_at = CASE WHEN ? = 'acknowledged' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE acknowledged_at END WHERE id = ? AND status = ?").bind(to, to, to, id, from).run();
  if (r.meta?.changes !== 1) return false;
  await env.DB.prepare("INSERT INTO report_status_events (report_id,from_status,to_status,actor_type,actor_reference,details_json) VALUES (?,?,?,'admin',?,?)").bind(id,from,to,String(chatId),JSON.stringify({event:eventType,manual_confirmation:true})).run();
  await recordAudit(env, null, eventType, "reviewer", { report_id: id, actor_chat_id: String(chatId) });
  return true;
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
    const chatId = callback.message?.chat?.id;
    const data = typeof callback.data === "string" ? callback.data : "";
    const reviewer = callback.message?.chat?.type === "private" && isAdmin(env, chatId);
    await telegramCall(env, "answerCallbackQuery", { callback_query_id: callback.id, text: "Opening SAFESHIELD..." });
    if (!chatId) return;

    if (data === "scan_channel") {
      await sendMessage(env, chatId, "Send a public channel username or link, for example @channelname or https://t.me/channelname.\\n\\nThis queues a review request; it does not scan channel history.");
    } else if (data === "submit_evidence") {
      await sendMessage(env, chatId, "Submit one public post using this format:\\n/evidence https://t.me/channelname/123 other\\n\\nOnly the reference and category are stored.");
    } else if (data === "show_help") {
      await sendMessage(env, chatId, "SAFESHIELD dashboard\\n\\nScan Channel queues a review request, not a history scan. Submit Evidence accepts a specific public post link. Reviewer tools are restricted to your configured private account.", mainKeyboard(reviewer));
    } else if (data === "review_evidence" || data === "my_reports" || data.startsWith("ev_") || data.startsWith("rp_")) {
      if (!reviewer) {
        await sendMessage(env, chatId, "Reviewer access is restricted.");
        return;
      }
      if (data === "review_evidence") {
        const result = await env.DB.prepare("SELECT id, channel_username, message_id, message_url, category, duplicate_count, source_type, created_at FROM evidence_submissions WHERE status = 'pending_review' ORDER BY created_at ASC LIMIT 10").all();
        const items = result.results || [];
        await sendMessage(env, chatId, items.length ? "Pending evidence (up to 10):\\n\\n" + items.map(e => "Evidence ID: " + e.id + "\\n@" + e.channel_username + "/" + e.message_id + "\\nCategory: " + e.category + "\\nSource: " + e.source_type + "\\nDuplicate submissions: " + e.duplicate_count + "\\nReceived: " + e.created_at + "\\n" + e.message_url).join("\\n\\n") : "There is no pending evidence to review.", mainKeyboard(true));
        for (const e of items) await sendMessage(env, chatId, "Choose an action for " + e.id, evidenceKeyboard(e.id));
        return;
      }
      if (data === "my_reports") {
        const result = await env.DB.prepare("SELECT id, report_code, evidence_id, status, created_at FROM reports ORDER BY created_at DESC LIMIT 10").all();
        const items = result.results || [];
        await sendMessage(env, chatId, items.length ? "Latest reports (up to 10):\\n\\n" + items.map(r => "Report: " + (r.report_code || r.id) + "\\nInternal ID: " + r.id + "\\nEvidence: " + r.evidence_id + "\\nStatus: " + r.status + "\\nCreated: " + r.created_at).join("\\n\\n") : "No report drafts yet.", mainKeyboard(true));
        for (const r of items) await sendMessage(env, chatId, "Report " + (r.report_code || r.id) + "\\nStatus: " + r.status, reportKeyboard(r.id, r.status));
        return;
      }
      const sep = data.indexOf(":");
      const action = data.slice(0, sep);
      const id = data.slice(sep + 1);
      if (!/^[0-9a-f-]{36}$/i.test(id)) {
        await sendMessage(env, chatId, "Invalid item ID.");
        return;
      }
      if (action === "ev_approve") {
        const result = await createReportDraft(env, chatId, id);
        await sendMessage(env, chatId, result.error || ("✅ Report draft created.\\nReport ID: " + result.id + "\\nStatus: approved — ready for manual submission.\\n\\n" + result.draft + "\\n\\nAfter submitting through Telegram yourself, tap Mark Submitted. SAFESHIELD has not sent this report."), result.id ? reportKeyboard(result.id, "approved") : mainKeyboard(true));
      } else if (action === "ev_reject") {
        const r = await env.DB.prepare("UPDATE evidence_submissions SET status = 'dismissed', reviewed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND status = 'pending_review'").bind(id).run();
        if (r.meta?.changes === 1) {
          await recordEvidenceEvent(env, id, "status_changed", "reviewer", { from: "pending_review", to: "dismissed" });
          await recordAudit(env, null, "evidence_rejected_by_reviewer", "reviewer", { evidence_id: id, actor_chat_id: String(chatId) });
        }
        await sendMessage(env, chatId, r.meta?.changes === 1 ? "❌ Evidence dismissed. No Telegram report was sent." : "Evidence not found or no longer pending.", mainKeyboard(true));
      } else if (action === "rp_submitted") {
        const ok = await setReportStatus(env, chatId, id, "approved", "submitted", "report_marked_submitted");
        await sendMessage(env, chatId, ok ? "📤 Marked submitted based on your confirmation. SAFESHIELD cannot independently verify Telegram received it." : "Report not found or not in approved state.", reportKeyboard(id, ok ? "submitted" : "approved"));
      } else if (action === "rp_ack") {
        const ok = await setReportStatus(env, chatId, id, "submitted", "acknowledged", "telegram_acknowledgement_recorded");
        await sendMessage(env, chatId, ok ? "📨 Acknowledgement recorded. This does not mean Telegram found a violation or took action." : "Report not found or not marked submitted.", reportKeyboard(id, ok ? "acknowledged" : "submitted"));
      } else if (action === "rp_status") {
        const report = await env.DB.prepare("SELECT id, report_code, evidence_id, status, created_at, submitted_at, acknowledged_at FROM reports WHERE id = ?").bind(id).first();
        await sendMessage(env, chatId, report ? "Report: " + (report.report_code || report.id) + "\\nInternal ID: " + report.id + "\\nEvidence ID: " + report.evidence_id + "\\nStatus: " + report.status + "\\nCreated: " + report.created_at + "\\nSubmitted: " + (report.submitted_at || "Not recorded") + "\\nAcknowledged: " + (report.acknowledged_at || "Not recorded") : "Report ID not found.", report ? reportKeyboard(id, report.status) : mainKeyboard(true));
      }
    } else {
      await sendMessage(env, chatId, "That button is unavailable.", mainKeyboard(reviewer));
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


  if (command === "/id") {
    await sendMessage(env, chatId, message.chat?.type === "private" ? "Your Telegram chat ID is: " + chatId + "\nAdd this number to the Cloudflare Worker variable ADMIN_CHAT_IDS to enable reviewer commands." : "For safety, use /id in a private chat with SAFESHIELD.");
    return;
  }

  if (["/review", "/approve", "/reject", "/marksubmitted", "/acknowledged", "/reportstatus", "/reports"].includes(command)) {
    if (message.chat?.type !== "private" || !isAdmin(env, chatId)) {
      await sendMessage(env, chatId, "Reviewer access is restricted. Configure ADMIN_CHAT_IDS in Cloudflare Worker settings and use SAFESHIELD in a private chat.");
      return;
    }
    const args = input.slice(firstToken.length).trim().split(/\s+/).filter(Boolean);
    if (command === "/review") {
      const result = await env.DB.prepare("SELECT id, channel_username, message_id, message_url, category, duplicate_count, source_type, created_at FROM evidence_submissions WHERE status = 'pending_review' ORDER BY created_at ASC LIMIT 10").all();
      const items = result.results || [];
      await sendMessage(env, chatId, items.length ? "Pending evidence (up to 10):\\n\\n" + items.map(e => "Evidence ID: " + e.id + "\\n@" + e.channel_username + "/" + e.message_id + "\\nCategory: " + e.category + "\\nSource: " + e.source_type + "\\nDuplicate submissions: " + e.duplicate_count + "\\nReceived: " + e.created_at + "\\n" + e.message_url).join("\\n\\n") : "There is no pending evidence to review.", mainKeyboard(true));
      for (const e of items) await sendMessage(env, chatId, "Choose an action for " + e.id, evidenceKeyboard(e.id));
      return;
    }
    if (command === "/reports") {
      const result = await env.DB.prepare("SELECT id, report_code, evidence_id, status, created_at FROM reports ORDER BY created_at DESC LIMIT 10").all();
      const items = result.results || [];
      await sendMessage(env, chatId, items.length ? "Latest reports (up to 10):\\n\\n" + items.map(r => "Report: " + (r.report_code || r.id) + "\\nInternal ID: " + r.id + "\\nEvidence: " + r.evidence_id + "\\nStatus: " + r.status + "\\nCreated: " + r.created_at).join("\\n\\n") : "No report drafts yet.", mainKeyboard(true));
      for (const r of items) await sendMessage(env, chatId, "Report " + (r.report_code || r.id) + "\\nStatus: " + r.status, reportKeyboard(r.id, r.status));
      return;
    }
    if (args.length !== 1) {
      const usage = { "/approve": "/approve EVIDENCE_ID", "/reject": "/reject EVIDENCE_ID", "/marksubmitted": "/marksubmitted REPORT_ID", "/acknowledged": "/acknowledged REPORT_ID", "/reportstatus": "/reportstatus REPORT_ID", "/reports": "/reports" };
      await sendMessage(env, chatId, "Usage: " + usage[command]);
      return;
    }
    const id = args[0];
    if (command === "/approve") {
      const result = await createReportDraft(env, chatId, id);
      await sendMessage(env, chatId, result.error || ("Report draft created.\nReport ID: " + result.id + "\nStatus: approved (ready for manual submission).\n\n" + result.draft + "\n\nAfter submitting it yourself through Telegram, use /marksubmitted " + result.id + ". SAFESHIELD has not sent this report."));
      return;
    }
    if (command === "/reject") {
      const r = await env.DB.prepare("UPDATE evidence_submissions SET status = 'dismissed', reviewed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND status = 'pending_review'").bind(id).run();
      if (r.meta?.changes === 1) {
        await recordEvidenceEvent(env, id, "status_changed", "reviewer", { from: "pending_review", to: "dismissed" });
        await recordAudit(env, null, "evidence_rejected_by_reviewer", "reviewer", { evidence_id: id, actor_chat_id: String(chatId) });
        await sendMessage(env, chatId, "Evidence " + id + " dismissed. No Telegram report was sent.");
      } else await sendMessage(env, chatId, "Evidence ID not found or it is no longer pending review.");
      return;
    }
    if (command === "/marksubmitted") {
      const ok = await setReportStatus(env, chatId, id, "approved", "submitted", "report_marked_submitted");
      await sendMessage(env, chatId, ok ? "Report " + id + " marked submitted based on your confirmation. SAFESHIELD cannot independently verify Telegram received it." : "Report ID not found or not in approved state.");
      return;
    }
    if (command === "/acknowledged") {
      const ok = await setReportStatus(env, chatId, id, "submitted", "acknowledged", "telegram_acknowledgement_recorded");
      await sendMessage(env, chatId, ok ? "Telegram acknowledgement recorded for " + id + ". This does not mean Telegram found a violation or took action." : "Report ID not found or not marked submitted.");
      return;
    }
    const report = await env.DB.prepare("SELECT id, report_code, evidence_id, status, created_at, submitted_at, acknowledged_at FROM reports WHERE id = ?").bind(id).first();
    await sendMessage(env, chatId, report ? "Report: " + (report.report_code || report.id) + "\\nInternal ID: " + report.id + "\nEvidence ID: " + report.evidence_id + "\nStatus: " + report.status + "\nCreated: " + report.created_at + "\nSubmitted: " + (report.submitted_at || "Not recorded") + "\nAcknowledged: " + (report.acknowledged_at || "Not recorded") + "\n\nThese statuses are based on reviewer confirmation, not independently verified by SAFESHIELD." : "Report ID not found.");
    return;
  }

  if (command === "/start") {
    await sendMessage(env, chatId,
      "Welcome to SAFESHIELD. I help organize evidence-based safety assessments of public Telegram channels.\\n\\nUse the buttons below to submit a channel or message. Reviewer tools appear only in your authorized private chat. A queued request is not a completed scan or a confirmed violation.",
      mainKeyboard(isAdmin(env, chatId))
    );
    return;
  }

  if (command === "/help") {
    await sendMessage(env, chatId,
      "SAFESHIELD commands:\\n/start — open the button dashboard\\n/scan — queue a public channel review request (not a history scan)\\n/evidence — submit one public message link\\n/id — show your private chat ID\\n/review — list pending evidence\\n/reports — list report drafts and statuses\\n/approve EVIDENCE_ID — create a report draft\\n/reject EVIDENCE_ID — dismiss pending evidence\\n/marksubmitted REPORT_ID — record manual submission\\n/acknowledged REPORT_ID — record Telegram acknowledgement\\n/reportstatus REPORT_ID — show report status\\n/help — this help\\n\\nEvidence syntax: /evidence https://t.me/channelname/123 [category]. Categories: illegal_sexual_exploitation, nonconsensual_intimate_imagery, illegal_pornography, sexual_solicitation, other.",
      mainKeyboard(isAdmin(env, chatId))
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
      ? `That message link is already in SAFESHIELD. Evidence ID: ${evidence.id}. Status: ${evidence.status}. Repeat submissions recorded: ${evidence.duplicateCount}.`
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

function base64ToBytes(value){const raw=atob(value);return Uint8Array.from(raw,c=>c.charCodeAt(0));}
async function verifyResendWebhook(request, rawBody, secret){
 const id=request.headers.get("svix-id"),timestamp=request.headers.get("svix-timestamp"),signature=request.headers.get("svix-signature");
 if(!id||!timestamp||!signature||!secret)return false;
 const seconds=Number(timestamp);
 if(!Number.isFinite(seconds)||Math.abs(Date.now()/1000-seconds)>300)return false;
 let keyBytes;
 try{keyBytes=base64ToBytes(secret.replace(/^whsec_/, ""));}catch{return false;}
 const key=await crypto.subtle.importKey("raw",keyBytes,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const signed=id+"."+timestamp+"."+rawBody;
 const digest=new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(signed)));
 let binary="";for(const b of digest)binary+=String.fromCharCode(b);
 const expected=btoa(binary);
 return signature.split(" ").some(part=>{const pieces=part.split(",");return pieces.length===2&&pieces[0]==="v1"&&pieces[1]===expected;});
}
async function handleResendWebhook(request,env){
 if(request.method!=="POST")return new Response("Method Not Allowed",{status:405});
 if(!env.RESEND_WEBHOOK_SECRET)return new Response("Webhook not configured",{status:503});
 const raw=await request.text();
 if(raw.length>65536)return new Response("Payload too large",{status:413});
 if(!(await verifyResendWebhook(request,raw,env.RESEND_WEBHOOK_SECRET)))return new Response("Unauthorized",{status:401});
 let event;try{event=JSON.parse(raw)}catch{return new Response("Invalid JSON",{status:400});}
 const eventId=request.headers.get("svix-id");
 const eventType=typeof event.type==="string"?event.type.slice(0,120):"unknown";
 const messageId=typeof event.data?.email_id==="string"?event.data.email_id:"";
 // Persist every signature-verified delivery, including unexpected payloads, so a 200 response
 // can never silently hide an event from our audit trail. Do not store the raw payload or PII.
 const inserted=await env.DB.prepare("INSERT OR IGNORE INTO resend_webhook_events (svix_id,event_type,provider_message_id) VALUES (?,?,?)").bind(eventId,eventType,messageId).run();
 if(inserted.meta?.changes!==1)return json({ok:true,duplicate:true});
 const states={"email.delivered":"delivered","email.bounced":"bounced","email.complained":"complained","email.delivery_delayed":"delayed","email.failed":"failed","email.sent":"sent"};
 const state=states[eventType];
 if(!state||!messageId)return json({ok:true,recorded:true,matched:0,reason:!state?"unsupported_event":"missing_email_id"});
 const update=await env.DB.prepare("UPDATE report_email_deliveries SET delivery_status=?,delivered_at=CASE WHEN ?='delivered' THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') ELSE delivered_at END,last_event_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE provider_message_id=?").bind(state,state,messageId).run();
 return json({ok:true,recorded:true,matched:update.meta?.changes||0});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if(url.pathname==="/resend/webhook")return handleResendWebhook(request,env);
    const adminResponse = await handleAdmin(request, env);
    if (adminResponse) return adminResponse;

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
