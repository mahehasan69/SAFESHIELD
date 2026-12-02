/**
 * Deterministic, reviewer-entered assessment utilities.
 * No Telegram content is fetched, stored, or sent to an AI model.
 */
export const ASSESSMENT_FIELDS = Object.freeze([
  "reference_accessible",
  "public_context_reviewed",
  "category_supported",
  "urgency_considered"
]);

export function validatePolicyAssessment(input) {
  if (!input || typeof input !== "object") return { ok: false, error: "Assessment is required." };
  for (const field of ASSESSMENT_FIELDS) {
    if (typeof input[field] !== "boolean") return { ok: false, error: "Complete every checklist item." };
  }
  const allowed = new Set(["needs_more_information", "not_supported", "ready_for_report_draft"]);
  if (!allowed.has(input.reviewer_outcome)) return { ok: false, error: "Choose a reviewer outcome." };
  if (input.reviewer_outcome === "ready_for_report_draft" && !ASSESSMENT_FIELDS.every(field => input[field] === true)) {
    return { ok: false, error: "A draft can be prepared only when every checklist item is confirmed by the reviewer." };
  }
  const confidence = ["low", "medium", "high", "undetermined"].includes(input.reviewer_confidence) ? input.reviewer_confidence : null;
  if (!confidence) return { ok: false, error: "Choose a reviewer confidence level or undetermined." };
  const notes = typeof input.reviewer_notes === "string" ? input.reviewer_notes.trim().slice(0, 2000) : "";
  return { ok: true, value: { ...Object.fromEntries(ASSESSMENT_FIELDS.map(field => [field, input[field]])), reviewer_outcome: input.reviewer_outcome, reviewer_confidence: confidence, reviewer_notes: notes } };
}

export function policyTriagePriority(category) {
  if (["illegal_sexual_exploitation", "nonconsensual_intimate_imagery"].includes(category)) return "priority_review";
  if (["illegal_pornography", "sexual_solicitation"].includes(category)) return "standard_review";
  return "undetermined";
}

export function policyGuidance(category) {
  return ({
    illegal_sexual_exploitation: "Review for credible indicators of exploitation. Never download, copy, or redistribute suspected child sexual abuse material; retain only the public reference and safe metadata.",
    nonconsensual_intimate_imagery: "Consider whether the public post appears to distribute intimate imagery without consent. Do not save or share the media.",
    illegal_pornography: "Check applicable law and platform rules; adult content alone does not establish illegality.",
    sexual_solicitation: "Review surrounding public context for coercion, exploitation, trafficking, or prohibited solicitation. Do not infer intent from isolated wording.",
    other: "Describe only observable public context and explain why the selected policy concern may apply; avoid unsupported conclusions."
  })[category] || "No category-specific guidance available.";
}
