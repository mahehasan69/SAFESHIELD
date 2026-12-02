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
  const notes = typeof input.reviewer_notes === "string" ? input.reviewer_notes.trim().slice(0, 2000) : "";
  return { ok: true, value: { ...Object.fromEntries(ASSESSMENT_FIELDS.map(field => [field, input[field]])), reviewer_outcome: input.reviewer_outcome, reviewer_notes: notes } };
}

export function policyTriagePriority(category) {
  if (["illegal_sexual_exploitation", "nonconsensual_intimate_imagery"].includes(category)) return "priority_review";
  if (["illegal_pornography", "sexual_solicitation"].includes(category)) return "standard_review";
  return "undetermined";
}
