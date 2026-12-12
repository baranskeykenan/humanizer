"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");

globalThis.window = globalThis;
require("../coach.js");
require("../ai.js");

const { splitBlocks, questions, check, assemble, FEEDBACK_PROMPT } = globalThis.WritingCoach;
const SOURCE = "Digitale Tafeln helfen den Lehrkräften dabei, den Unterricht abwechslungsreich zu gestalten.";

test("splits a text into headings, paragraphs and lists", () => {
  const blocks = splitBlocks("Einleitung\n\nKI hilft beim Lernen.\n\n- Kosten\n- Zeit");
  assert.deepEqual(blocks, [
    { original: "Einleitung", heading: true },
    { original: "KI hilft beim Lernen.", heading: false },
    { original: "- Kosten\n- Zeit", heading: false },
  ]);
});

test("treats pure notes as things to write about", () => {
  const blocks = splitBlocks("KI im Unterricht\n\nKosten der Geräte");
  assert.equal(blocks.length, 2);
  assert.ok(blocks.every((block) => !block.heading));
});

test("asks for the source of a number only when none is given", () => {
  assert.match(questions("Etwa 40 Prozent nutzen das.").join(" "), /Woher stammt die Angabe „40 Prozent“/);
  assert.doesNotMatch(questions("Laut Müller nutzen 40 Prozent das (Müller 2021, S. 14).").join(" "), /Woher stammt/);
});

test("finds copied passages but allows quotes", () => {
  assert.match(check("Ich finde: " + SOURCE, SOURCE)[0].hint, /Ausgangstext/);
  assert.deepEqual(check("Müller schreibt dazu in seinem Buch über Schulen: „" + SOURCE + "“", SOURCE), []);
});

test("points out empty phrases", () => {
  const quotes = check("In der heutigen digitalen Welt spielt das Handy eine große Rolle für uns alle.", "").map((f) => f.quote);
  assert.deepEqual(quotes, ["In der heutigen digitalen Welt", "spielt das Handy eine große Rolle"]);
});

test("has nothing to say about plain own sentences", () => {
  const own = "Mich hat überrascht, wie selten die Tafeln benutzt werden. In unserer Klasse war es einmal pro Woche.";
  assert.deepEqual(check(own, SOURCE), []);
});

test("never fills gaps with the source text", () => {
  const heading = { original: "Einleitung", heading: true };
  const written = { original: SOURCE, own: " Meins. " };
  const open = { original: "Fremd.", own: "" };
  assert.deepEqual(assemble([heading, written, open]), { text: "Einleitung\n\nMeins.", missing: 1 });
  assert.deepEqual(assemble([heading, open]), { text: "", missing: 1 });
});

test("asks the AI once, with the short level and the rule against writing for the student", async () => {
  const bodies = [];
  globalThis.fetch = async (_url, init) => {
    bodies.push(JSON.parse(init.body));
    return new Response('data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"- Warum?"}}\n\n');
  };
  const answer = await window.AIBackend.ask(FEEDBACK_PROMPT, "x", { provider: "anthropic", apiKey: "KEY" });
  assert.equal(answer, "- Warum?");
  assert.equal(bodies.length, 1);
  assert.equal(bodies[0].output_config.effort, "medium");
  assert.match(JSON.stringify(bodies[0].system), /niemals Sätze/);
});

test("refuses to ask the AI without a key", async () => {
  await assert.rejects(window.AIBackend.ask("s", "x", { provider: "gemini", apiKey: "" }), /API-Key/);
});

test("finds passages copied from a pasted source", () => {
  const found = check("Ich finde: " + SOURCE, "Ganz anderer Ausgangstext.", "Erste Quelle.\n\n" + SOURCE);
  assert.equal(found.length, 1);
  assert.match(found[0].hint, /deiner Quelle/);
  assert.deepEqual(check("Müller schreibt: „" + SOURCE + "“ Das sehe ich auch so.", "", SOURCE), []);
});

test("asks for a citation when a figure has none", () => {
  const hints = (own) => check(own, "").map((finding) => finding.hint).join(" ");
  assert.match(hints("Bei uns nutzen ungefähr 40 Prozent der Klasse das Gerät."), /Zahl ohne Beleg/);
  assert.doesNotMatch(hints("Es nutzen ungefähr 40 Prozent der Klasse das Gerät (Müller 2021, S. 14)."), /Zahl ohne Beleg/);
  assert.doesNotMatch(hints("Im Jahr 2020 haben wir in der Schule damit angefangen."), /Zahl ohne Beleg/);
});

test("joins wrapped lines and words split at the line end", () => {
  const blocks = splitBlocks("Die neuen Geräte bieten viele Möglich-\nkeiten für den Unterricht an unserer Schule.");
  assert.deepEqual(blocks.map((block) => block.original), ["Die neuen Geräte bieten viele Möglichkeiten für den Unterricht an unserer Schule."]);
});
