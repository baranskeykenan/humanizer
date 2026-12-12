"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
globalThis.window = globalThis;
require("../ai.js");

const OPTIONS = { tone: "neutral", lengthMode: "same" };
const sse = (...events) => new Response(events.map((e) => "data: " + JSON.stringify(e) + "\n\n").join(""));
const fail = (status, error) => new Response(JSON.stringify({ error }), { status });
const TEXT_EVENT = { type: "content_block_delta", delta: { type: "text_delta", text: "Hallo" } };

// Runs one request against scripted responses and returns the models that were asked.
async function ask(provider, responses) {
  const requests = [];
  globalThis.fetch = async (url, init) => {
    requests.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return responses[requests.length - 1] || sse(TEXT_EVENT);
  };
  const outcome = await window.AIBackend.humanize("Text", OPTIONS, { provider, apiKey: "KEY" }).then(
    ({ text, warning }) => ({ result: text, warning }), (error) => ({ error: error.message }));
  return { ...outcome, requests };
}

test("picks a model without any user input", async () => {
  const { result, requests } = await ask("anthropic", [sse(TEXT_EVENT)]);
  assert.equal(result, "Hallo");
  assert.equal(requests[0].body.model, window.AIBackend.PROVIDERS.anthropic.attempts[0].model);
});

test("falls back when a model or its highest level is not available", async () => {
  const answer = () => sse({ choices: [{ delta: { content: "Hallo" } }] });
  const { result, requests } = await ask("openai", [
    fail(400, { message: "unsupported effort" }), fail(404, { message: "no access" }), answer(), answer(),
  ]);
  assert.equal(result, "Hallo");
  assert.deepEqual(requests.slice(0, 3).map((r) => [r.body.model, r.body.reasoning_effort]),
    [["gpt-6.2-sol", "max"], ["gpt-6.2-sol", "high"], ["gpt-6-luna", "max"]]);
});

test("checks the draft against the original in a second pass", async () => {
  const final = { type: "content_block_delta", delta: { type: "text_delta", text: "Endfassung" } };
  const { result, warning, requests } = await ask("anthropic", [sse(TEXT_EVENT), sse(final)]);
  assert.equal(result, "Endfassung");
  assert.equal(warning, "");
  assert.equal(requests.length, 2);
  assert.equal(requests[1].body.messages[0].content, "<text>\nText\n</text>\n\n<entwurf>\nHallo\n</entwurf>");
  assert.ok(requests.every((r) => r.body.output_config.effort === "max"));
});

test("keeps the draft when the second pass fails", async () => {
  const { result, warning } = await ask("anthropic", [sse(TEXT_EVENT), fail(401, {})]);
  assert.equal(result, "Hallo");
  assert.match(warning, /abgelehnt/);
});

test("does not try other models with a rejected key", async () => {
  const { error, requests } = await ask("gemini", [fail(400, { message: "bad", details: [{ reason: "API_KEY_INVALID" }] })]);
  assert.match(error, /abgelehnt/);
  assert.equal(requests.length, 1);
});

test("sends the Gemini key as header, not in the address", async () => {
  const { requests } = await ask("gemini", [sse({ candidates: [{ content: { parts: [{ text: "Hallo" }] } }] })]);
  assert.equal(requests[0].headers["x-goog-api-key"], "KEY");
  assert.equal(requests[0].body.generationConfig.thinkingConfig.thinkingLevel, "HIGH");
  assert.ok(!requests[0].url.includes("KEY"));
});

test("reports the useful reason when no model works", async () => {
  const { error } = await ask("openai", [fail(429, { message: "quota" }), fail(404, {}), fail(404, {})]);
  assert.match(error, /429.*quota/);
});

test("reports a cut-off answer", async () => {
  const { error } = await ask("anthropic", [sse(TEXT_EVENT, { type: "message_delta", delta: { stop_reason: "max_tokens" } })]);
  assert.match(error, /abgeschnitten/);
});

test("sends the text as marked material and keeps the safety rules", async () => {
  const { requests } = await ask("anthropic", [sse(TEXT_EVENT)]);
  const { system, messages } = requests[0].body;
  assert.equal(messages[0].content, "<text>\nText\n</text>");
  assert.match(system, /Erfinde keine Fakten/);
  assert.ok(!system.includes("undefined"));
});
