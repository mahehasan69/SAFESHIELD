import test from "node:test";
import assert from "node:assert/strict";
import { routeEvidenceAutomatically, buildAutomationSummary } from "../src/automation.js";

test("valid public references are routed for review, never auto-sent", () => {
  const result = routeEvidenceAutomatically({
    message_url: "https://t.me/examplechannel/123",
    category: "illegal_pornography",
    duplicate_count: 0
  });
  assert.equal(result.reference_valid, true);
  assert.equal(result.route, "human_review");
  assert.equal(result.report_draft_eligible, false);
  assert.equal(result.auto_send_authorized, false);
});

test("sensitive categories always require specialist review", () => {
  for (const category of ["illegal_sexual_exploitation", "nonconsensual_intimate_imagery"]) {
    const result = routeEvidenceAutomatically({
      message_url: "https://t.me/examplechannel/123",
      category
    });
    assert.equal(result.sensitive, true);
    assert.ok(result.reasons.includes("sensitive_category_requires_specialist_review"));
    assert.equal(result.auto_send_authorized, false);
  }
});

test("invalid references and duplicates are explicitly flagged", () => {
  const result = routeEvidenceAutomatically({
    message_url: "https://example.com/not-telegram",
    category: "other",
    duplicate_count: 2
  });
  assert.equal(result.reference_valid, false);
  assert.ok(result.reasons.includes("invalid_or_incomplete_public_reference"));
  assert.ok(result.reasons.includes("duplicate_submission_detected"));
  assert.ok(result.reasons.includes("category_requires_context"));
});

test("summary accounts for every item and never reports automatic sends", () => {
  const summary = buildAutomationSummary([
    { message_url: "https://t.me/examplechannel/1", category: "other" },
    { message_url: "https://bad.example/x", category: "illegal_sexual_exploitation" }
  ]);
  assert.equal(summary.received, 2);
  assert.equal(summary.validReferences, 1);
  assert.equal(summary.invalidReferences, 1);
  assert.equal(summary.sensitiveCases, 1);
  assert.equal(summary.queuedForReview, 2);
  assert.equal(summary.autoSent, 0);
});
