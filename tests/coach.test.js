"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");

globalThis.window = globalThis;
require("../coach.js");
require("../ai.js");

const { splitBlocks, questions, check, assemble, normalizeText, analyze, exportProof, FEEDBACK_PROMPT } = globalThis.WritingCoach;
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

test("normalizeText joins PDF line wraps while preserving paragraph breaks", () => {
  const input = "Erster Absatz bleibt\nhier zusammen.\n\nDie neuen Geräte bieten viele Möglich-\nkeiten für den Unterricht.";
  assert.equal(
    normalizeText(input),
    "Erster Absatz bleibt hier zusammen.\n\nDie neuen Geräte bieten viele Möglichkeiten für den Unterricht."
  );
});

test("analyze distinguishes monotonous sentence rhythm and repeated openers from varied prose", () => {
  const monotonous =
    "Der erste Satz hat zehn Wörter in genau dieser Form. " +
    "Der zweite Satz hat zehn Wörter in genau dieser Form. " +
    "Der dritte Satz hat zehn Wörter in genau dieser Form.";
  const mRes = analyze(monotonous);
  assert.equal(mRes.rhythm.status, "warn");
  assert.equal(mRes.rhythm.monotonousRuns.length, 1);
  assert.ok(mRes.rhythm.repeatedOpeners.includes("der"));
  assert.equal(mRes.needsRepair, true);

  const varied =
    "Das stimmt nicht immer. " +
    "Wenn Schüler selbst im Unterricht nachdenken, entstehen oft deutlich bessere Fragen als vorab erwartet. " +
    "Kurze Pausen helfen dabei enorm.";
  const vRes = analyze(varied);
  assert.equal(vRes.rhythm.status, "good");
  assert.equal(vRes.rhythm.monotonousRuns.length, 0);
  assert.equal(vRes.needsRepair, false);
});

test("analyze detects extended AI template cliches", () => {
  const text =
    "Dieser Wandel stellt eine große Herausforderung dar. " +
    "Zugleich gewinnt die Methode zunehmend an Bedeutung. " +
    "Im Text lässt sich feststellen, dass vieles hakt.";
  const res = analyze(text);
  assert.ok(res.patterns.cliches.length >= 3);
  assert.equal(res.needsRepair, true);
});

test("analyze flags source copies and keeps uncited figures out of AI auto-repair", () => {
  const uncitedOnly = "Im Unterricht nutzen rund 40 Prozent der Jugendlichen digitale Geräte täglich.";
  const figRes = analyze(uncitedOnly, "");
  assert.equal(figRes.originality.uncitedClaims.length, 1);
  assert.equal(figRes.needsRepair, false);
  assert.equal(figRes.promptHints.length, 0);

  const copied = SOURCE + " Das funktioniert im Alltag.";
  const copyRes = analyze(copied, { sources: SOURCE });
  assert.equal(copyRes.originality.sourceCopies.length, 1);
  assert.equal(copyRes.needsRepair, true);
  assert.ok(copyRes.promptHints.some((h) => /Wörtliche Übernahme/.test(h)));
});

test("exportProof builds a verifiable plain-text work log", () => {
  const proof = exportProof(
    [
      { original: "Einleitung", heading: true, own: "" },
      { original: "Notiz zum Thema", heading: false, own: "Mein eigener Absatz." },
      { original: "Zweite Notiz", heading: false, own: "" },
    ],
    "Quelle A"
  );
  assert.match(proof, /Arbeitsnachweis/);
  assert.match(proof, /Absätze bearbeitet: 1 von 2 \(noch offen: 1\)/);
  assert.match(proof, /Quellenabgleich hinterlegt: Ja/);
  assert.match(proof, /\[Ausgangspunkt \/ Notiz\]\nNotiz zum Thema/);
  assert.match(proof, /\[Eigene Formulierung\]\nMein eigener Absatz\./);
  assert.match(proof, /=== Zusammengesetzter Text ===\nEinleitung\n\nMein eigener Absatz\./);
});
