import test from "node:test";
import assert from "node:assert/strict";
import {
  parsePublicMessageLink,
  isEvidenceCategory,
  buildEvidenceCoverage
} from "../src/intelligence.js";

test("parses a public message link and normalizes it", () => {
  assert.deepEqual(parsePublicMessageLink("https://t.me/Example_Channel/00123"), {
    username: "example_channel",
    messageId: "123",
    channelUrl: "https://t.me/example_channel",
    messageUrl: "https://t.me/example_channel/123"
  });
});

test("parses public preview message links", () => {
  const parsed = parsePublicMessageLink("https://t.me/s/ExampleChannel/42");
  assert.equal(parsed.username, "examplechannel");
  assert.equal(parsed.messageId, "42");
});

test("rejects private, malformed, and non-Telegram links", () => {
  for (const value of [
    "https://t.me/+invitehash",
    "https://t.me/c/123456/7",
    "https://t.me/channelname",
    "https://t.me/channelname/1/extra",
    "https://example.com/channelname/1",
    "javascript:alert(1)",
    "https://user:pass@t.me/channelname/1",
    "https://t.me/channelname/0",
    "not a link"
  ]) assert.equal(parsePublicMessageLink(value), null);
});

test("accepts only the documented evidence categories", () => {
  assert.equal(isEvidenceCategory("illegal_pornography"), true);
  assert.equal(isEvidenceCategory("made_up_category"), false);
});

test("coverage counts submitted unique links and never claims a full scan", () => {
  const summary = buildEvidenceCoverage([
    { valid: true, username: "sample", messageId: "1", category: "illegal_pornography" },
    { valid: true, username: "sample", messageId: "1", category: "illegal_pornography" },
    { valid: false, username: "sample", messageId: "2" }
  ]);
  assert.equal(summary.validatedLinks, 2);
  assert.equal(summary.uniqueMessages, 1);
  assert.equal(summary.fullChannelScan, false);
  assert.equal(summary.mode, "user_submitted_message_links");
});
