"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../local-grammar.js");
require("../local.js");

const BASE = { tone: "neutral", strength: 2, lengthMode: "same", variety: true, doClean: true, keepMeaning: true };
const run = (text, options = {}) => globalThis.LocalRewriter.humanize(text, { ...BASE, ...options });

const CASES = [
  ["moves the verb when an empty opener is removed",
    "Darüber hinaus ist es wichtig zu beachten, dass klare Sprache die Nutzererfahrung signifikant verbessert.",
    "Außerdem verbessert klare Sprache die Nutzererfahrung deutlich."],
  ["handles modal verbs at the end", "Man sollte bedenken, dass die Daten geschützt werden müssen.", "Die Daten müssen geschützt werden."],
  ["keeps the dass clause when the subject is unclear",
    "Es ist zu beachten, dass die Lehrer aus Berlin Hefte kaufen.",
    "Man darf nicht vergessen, dass die Lehrer aus Berlin Hefte kaufen."],
  ["does not move a double infinitive",
    "Es ist wichtig zu wissen, dass er das hätte machen müssen.",
    "Man darf nicht vergessen, dass er das hätte machen müssen."],
  ["simplifies 'in der Lage'", "Die App ist in der Lage, Texte automatisch anzupassen.", "Die App kann Texte automatisch anpassen."],
  ["uses the group as subject", "Für Anfänger ist es ratsam, langsam zu starten.", "Anfänger sollten langsam starten."],
  ["leaves singular 'für' phrases alone", "Für den Schüler ist es notwendig, früh zu beginnen.", "Für den Schüler ist es notwendig, früh zu beginnen."],
  ["keeps question words", "Es stellt sich die Frage, welche Rolle das spielt.", "Es stellt sich die Frage, welche Rolle das spielt."],
  ["replaces stiff relative pronouns", "Es gibt Systeme, welche auf Daten basieren.", "Es gibt Systeme, die auf Daten basieren."],
  ["tells participle and finite verb apart",
    "Das verdeutlicht den Effekt. Der Effekt wird hier verdeutlicht.", "Das zeigt den Effekt. Der Effekt wird hier verdeutlicht."],
];
for (const [name, input, expected] of CASES) test(name, () => assert.equal(run(input), expected));

test("quotes, citations and links stay unchanged", () => {
  const text = "Er schreibt: „Es ist signifikant.“ (Müller 2021, S. 14) Siehe https://example.org/signifikant.";
  assert.equal(run(text, { strength: 3 }), text);
});

test("headings, lists and paragraphs stay in place", () => {
  assert.equal(run("1. Signifikant\n\n- Kosten senken\n- Hierbei hilft Sport."), "1. Signifikant\n\n- Kosten senken\n- Dabei hilft Sport.");
});

test("joins wrapped lines and words split at the line end", () => {
  assert.equal(run("KI bietet neue Möglich-\nkeiten im\nganzen Unterricht."), "KI bietet neue Möglichkeiten im ganzen Unterricht.");
  assert.equal(run("Das betrifft Haupt-\nund Nebensätze."), "Das betrifft Haupt- und Nebensätze.");
});

test("merges short sentences with the same subject only at full strength", () => {
  const text = "Das Training ist kurz. Es macht Spaß.";
  assert.equal(run(text), text);
  assert.equal(run(text, { strength: 3 }), "Das Training ist kurz und macht Spaß.");
});

test("changes nothing when all options are off", () => {
  const text = "Des Weiteren ist das signifikant.";
  assert.equal(run(text, { doClean: false, variety: false }), text);
});

test("English text is rewritten with English rules", () => {
  assert.equal(run("However, it is important to note that this does not work. The plan is, however, fine."),
    "But this doesn't work. The plan is, however, fine.");
});

test("empty text stays empty", () => assert.equal(run("  \n "), ""));
