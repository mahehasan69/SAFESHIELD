import test from "node:test";
import assert from "node:assert/strict";
import { parsePublicChannelInput } from "../src/index.js";

test("accepts and normalizes a public @username", () => {
  assert.deepEqual(parsePublicChannelInput("@Example_Channel"), {
    username: "example_channel",
    url: "https://t.me/example_channel"
  });
});

test("accepts public t.me links", () => {
  assert.equal(parsePublicChannelInput("https://t.me/ExampleChannel").username, "examplechannel");
  assert.equal(parsePublicChannelInput("https://t.me/s/ExampleChannel").url, "https://t.me/examplechannel");
});

test("rejects private invite links and message links", () => {
  assert.equal(parsePublicChannelInput("https://t.me/+abcdef123456"), null);
  assert.equal(parsePublicChannelInput("https://t.me/c/123456/7"), null);
  assert.equal(parsePublicChannelInput("https://t.me/examplechannel/123"), null);
});

test("rejects arbitrary domains and malformed usernames", () => {
  assert.equal(parsePublicChannelInput("https://example.com/channelname"), null);
  assert.equal(parsePublicChannelInput("@ab"), null);
  assert.equal(parsePublicChannelInput("javascript:alert(1)"), null);
  assert.equal(parsePublicChannelInput(""), null);
  assert.equal(parsePublicChannelInput(null), null);
});

test("rejects URL credentials and non-http protocols", () => {
  assert.equal(parsePublicChannelInput("https://user:pass@t.me/channelname"), null);
  assert.equal(parsePublicChannelInput("ftp://t.me/channelname"), null);
});
