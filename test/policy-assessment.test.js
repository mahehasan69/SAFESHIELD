import test from "node:test";
import assert from "node:assert/strict";
import { validatePolicyAssessment, policyTriagePriority } from "../src/assessment.js";

const complete = {
  reference_accessible: true,
  public_context_reviewed: true,
  category_supported: true,
  urgency_considered: true,
  reviewer_outcome: "ready_for_report_draft",
  reviewer_confidence: "medium",
  reviewer_notes: "Reviewed the public reference."
};

test("accepts a complete reviewer checklist for report drafting", () => {
  const result = validatePolicyAssessment(complete);
  assert.equal(result.ok, true);
  assert.equal(result.value.reviewer_outcome, "ready_for_report_draft");
});

test("blocks report readiness when any required checklist item is false", () => {
  const result = validatePolicyAssessment({ ...complete, public_context_reviewed: false });
  assert.equal(result.ok, false);
});

test("requires explicit boolean values for every checklist item", () => {
  const result = validatePolicyAssessment({ ...complete, urgency_considered: "yes" });
  assert.equal(result.ok, false);
});

test("supports needs-more-information and not-supported outcomes", () => {
  assert.equal(validatePolicyAssessment({ ...complete, reviewer_outcome: "needs_more_information" }).ok, true);
  assert.equal(validatePolicyAssessment({ ...complete, reviewer_outcome: "not_supported" }).ok, true);
});

test("triage priority is a routing aid and remains undetermined for other", () => {
  assert.equal(policyTriagePriority("illegal_sexual_exploitation"), "priority_review");
  assert.equal(policyTriagePriority("illegal_pornography"), "standard_review");
  assert.equal(policyTriagePriority("other"), "undetermined");
});
