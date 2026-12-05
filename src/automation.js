/**
 * SAFESHIELD automatic intake and routing.
 *
 * This module automates deterministic workflow decisions only. It does not
 * inspect Telegram content, infer that a person committed a violation, or
 * authorize sending allegations. Missing content/context always routes to
 * human review. Suspected exploitation and non-consensual imagery are never
 * eligible for unattended reporting.
 */
const SENSITIVE_CATEGORIES = new Set([
  "illegal_sexual_exploitation",
  "nonconsensual_intimate_imagery"
]);

export function routeEvidenceAutomatically(evidence = {}) {
  const reasons = [];
  const url = typeof evidence.message_url === "string" ? evidence.message_url : "";
  let parsed = null;
  try {
    parsed = new URL(url);
  } catch {}

  const validPublicReference = !!parsed
    && parsed.protocol === "https:"
    && ["t.me", "www.t.me", "telegram.me", "www.telegram.me"].includes(parsed.hostname.toLowerCase())
    && !parsed.username && !parsed.password && !parsed.port
    && /^\/[A-Za-z0-9_]{5,32}\/\d{1,12}\/?$/.test(parsed.pathname);

  if (!validPublicReference) reasons.push("invalid_or_incomplete_public_reference");
  if (!evidence.category || evidence.category === "other") reasons.push("category_requires_context");
  if (Number(evidence.duplicate_count || 0) > 0) reasons.push("duplicate_submission_detected");

  const sensitive = SENSITIVE_CATEGORIES.has(evidence.category);
  if (sensitive) reasons.push("sensitive_category_requires_specialist_review");

  // A link and user-selected category are not evidence of a policy violation.
  // Therefore the automation can prepare and route, but never auto-send.
  reasons.push("message_context_not_independently_assessed");
  return Object.freeze({
    route: "human_review",
    reference_valid: validPublicReference,
    sensitive,
    report_draft_eligible: false,
    auto_send_authorized: false,
    reasons
  });
}

export function buildAutomationSummary(items = []) {
  const summary = {
    received: items.length,
    validReferences: 0,
    invalidReferences: 0,
    duplicates: 0,
    sensitiveCases: 0,
    queuedForReview: 0,
    autoSent: 0
  };
  for (const item of items) {
    const result = routeEvidenceAutomatically(item);
    if (result.reference_valid) summary.validReferences += 1;
    else summary.invalidReferences += 1;
    if (Number(item?.duplicate_count || 0) > 0) summary.duplicates += 1;
    if (result.sensitive) summary.sensitiveCases += 1;
    if (result.route === "human_review") summary.queuedForReview += 1;
    // Intentionally remains zero: this engine has no send capability.
  }
  return summary;
}
