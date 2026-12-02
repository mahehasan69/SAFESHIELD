/**
 * SAFESHIELD Phase 2: evidence-link intelligence primitives.
 *
 * This module deliberately does not scrape Telegram, fetch message bodies,
 * download media, or run AI/ML on Telegram content. It validates user-submitted
 * public message references and records review metadata only.
 */
const PUBLIC_HOSTS = new Set(["t.me", "www.t.me", "telegram.me", "www.telegram.me"]);

export const EVIDENCE_CATEGORIES = Object.freeze([
  "illegal_sexual_exploitation",
  "nonconsensual_intimate_imagery",
  "illegal_pornography",
  "sexual_solicitation",
  "other"
]);

export function parsePublicMessageLink(input) {
  if (typeof input !== "string") return null;
  const value = input.trim();
  if (!value || value.length > 500) return null;

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }

  if (!["https:", "http:"].includes(parsed.protocol)) return null;
  if (!PUBLIC_HOSTS.has(parsed.hostname.toLowerCase())) return null;
  if (parsed.username || parsed.password || parsed.port) return null;

  const parts = parsed.pathname.split("/").filter(Boolean);
  let username;
  let messageId;
  if (parts.length === 2) {
    [username, messageId] = parts;
  } else if (parts.length === 3 && parts[0] === "s") {
    [, username, messageId] = parts;
  } else {
    return null;
  }

  if (!/^[A-Za-z0-9_]{5,32}$/.test(username)) return null;
  if (!/^\d{1,12}$/.test(messageId) || Number(messageId) < 1) return null;

  const normalizedUsername = username.toLowerCase();
  const normalizedMessageId = String(Number(messageId));
  return Object.freeze({
    username: normalizedUsername,
    messageId: normalizedMessageId,
    channelUrl: `https://t.me/${normalizedUsername}`,
    messageUrl: `https://t.me/${normalizedUsername}/${normalizedMessageId}`
  });
}

export function isEvidenceCategory(value) {
  return typeof value === "string" && EVIDENCE_CATEGORIES.includes(value);
}

/**
 * Coverage is explicit and conservative: only links actually submitted and
 * validated are counted. It never implies full-channel inspection.
 */
export function buildEvidenceCoverage(submissions = []) {
  const valid = submissions.filter(item => item && item.valid === true);
  const unique = new Set(valid.map(item => `${item.username}/${item.messageId}`));
  const categories = {};
  for (const item of valid) {
    if (isEvidenceCategory(item.category)) {
      categories[item.category] = (categories[item.category] || 0) + 1;
    }
  }
  return {
    mode: "user_submitted_message_links",
    submittedLinks: submissions.length,
    validatedLinks: valid.length,
    uniqueMessages: unique.size,
    categoryCounts: categories,
    fullChannelScan: false,
    coverageNote: "Only user-submitted public message links were assessed; channel history was not crawled."
  };
}
