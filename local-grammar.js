// German clause helpers for the key-free mode: moves the verb when a "dass" clause becomes a main clause.
(() => {
  "use strict";

  const set = (words) => new Set(words.split(" "));

  // Finite verbs that can be moved as they are.
  const AUX = set(
    "ist sind war waren wäre wären wird werden wurde wurden würde würden hat haben hatte hatten hätte hätten " +
    "kann können konnte konnten könnte könnten muss müssen musste mussten müsste müssten soll sollen sollte sollten " +
    "darf dürfen durfte durften dürfte dürften will wollen wollte wollten möchte möchten " +
    "lässt lassen bleibt bleiben gibt geht gehen steht stehen braucht brauchen"
  );
  const DOUBLE_INFINITIVE = set("hat haben hatte hatten hätte hätten wird würde würden");
  const NOT_VERBS = set(
    "nicht jetzt oft selbst erst recht meist sonst fast insgesamt seit mit statt zuletzt bereits dort samt " +
    "leicht schlecht direkt konkret gesamt bekannt gut weit laut wert neben zwischen gegen wegen oben unten morgen"
  );
  const SEPARABLE = [
    "zusammen", "zurück", "weiter", "wieder", "statt", "fest", "fort", "nach", "teil", "bei", "auf", "aus",
    "dar", "ein", "her", "hin", "los", "mit", "vor", "weg", "bereit", "ab", "an", "zu",
  ];
  const NOT_SEPARABLE = /^(?:antwort|herrsch|einig|hinder|hinter|festig|wiederhol|beicht|beiß|zuck|anker|ander|abonn|auster)/;
  // These prefixes can go either way; only well-known inseparable verbs are accepted.
  const AMBIGUOUS_PREFIX = /^(?:um|über|unter|durch|wider|voll)/;
  const KNOWN_INSEPARABLE =
    /^(?:umfass|umgeb|umgib|unterstütz|unterscheid|untersuch|unterlieg|überzeug|überrasch|übernehm|übernimm|überprüf|überleg|überwieg|übersteig|überwind|widersprech|widersprich|vollzieh|vollend|durchläuf|durchlauf)/;

  const PRONOUN_SUBJECTS = set("ich du er sie es wir man");
  const DETERMINERS = set(
    "der die das den dem ein eine einen einem einer diese dieser dieses diesen jede jeder jedes alle viele manche " +
    "einige mehrere keine kein unsere unser ihre ihr seine sein meine mein solche"
  );
  const PREPOSITIONS = set("in im auf bei beim mit durch für nach vor ohne gegen an am zu zum zur aus über unter seit während");
  const ADVERBS = set(
    "heute gerade immer weiter oben morgen gerne lange bisher daher aber eher sogar schließlich außerdem dabei dadurch " +
    "hier dort oft auch nur noch schon selten wieder mehr besser eben leider teilweise normalerweise möglicherweise"
  );
  // Words that may directly follow the subject. Anything else could still belong to it.
  const AFTER_SUBJECT = set(
    "die das den dem ein eine einen einem einer ihre ihren ihrem seine seinen unsere unseren keine keinen kein sich uns " +
    "nicht nur auch oft immer heute sehr besonders deutlich stark schnell gut besser mehr viele vielen viel meist häufig " +
    "wichtig essenziell essentiell unerlässlich unverzichtbar entscheidend notwendig nötig möglich hilfreich sinnvoll schwierig einfach wieder bereits schon noch selbst"
  );

  const PARTICIPLE = /^\p{Ll}*ge\p{Ll}{2,}(?:t|en)$/u;

  const upperFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const isLowerWord = (w) => /^\p{Ll}+$/u.test(w);

  function splitSeparable(verb) {
    if (NOT_SEPARABLE.test(verb)) return { stem: verb, prefix: "" };
    const prefix = SEPARABLE.find((p) => verb.startsWith(p) && /^[^aeiouäöü]*[aeiouäöü].{2,}/.test(verb.slice(p.length)));
    return prefix ? { stem: verb.slice(prefix.length), prefix } : { stem: verb, prefix: "" };
  }

  function hasCoordinatedVerb(words, verbIsAux) {
    return words.some((word, i) => {
      if (word !== "und" && word !== "oder") return false;
      const before = words[i - 1] || "";
      const after = words[i + 1] || "";
      if (!isLowerWord(before)) return false;
      if (AUX.has(before) || /t$/.test(before)) return true;
      return !verbIsAux && /en$/.test(before) && !/en$/.test(after);
    });
  }

  // Splits "klare Sprache die Wirkung verbessert, weil ..." into its verb and the rest. Returns null if unsure.
  function parseVerbFinal(clause) {
    const comma = clause.indexOf(",");
    const core = (comma < 0 ? clause : clause.slice(0, comma)).trim();
    const tail = comma < 0 ? "" : clause.slice(comma);
    if (/^,\s*(?:und|oder|aber|sondern|sowie)\s/.test(tail)) return null;

    const words = core.split(/\s+/);
    const verb = words.pop();
    if (!words.length || !isLowerWord(verb) || NOT_VERBS.has(verb)) return null;
    if (words.some((w) => w === "als" || w === "wie" || /[:;()]/.test(w))) return null;
    if (words[words.length - 1] === "zu") return null;

    const verbIsAux = AUX.has(verb);
    if (hasCoordinatedVerb(words, verbIsAux)) return null;
    // "hätte machen müssen": the finite verb is not at the end.
    if (/en$/.test(verb) && words.some((w) => DOUBLE_INFINITIVE.has(w))) return null;
    if (verbIsAux) return { words, stem: verb, prefix: "", tail };

    if (!/(?:t|te|ten|en|eln|ern)$/.test(verb) || verb.length < 3) return null;
    if (words.some((w) => AUX.has(w))) return null;
    if (AMBIGUOUS_PREFIX.test(verb)) {
      return KNOWN_INSEPARABLE.test(verb) ? { words, stem: verb, prefix: "", tail } : null;
    }
    return { words, ...splitSeparable(verb), tail };
  }

  const joinWords = (parts) => parts.filter(Boolean).join(" ");

  // "Außerdem" + "klare Sprache die Wirkung verbessert" -> "Außerdem verbessert klare Sprache die Wirkung"
  function mainClauseWithLead(lead, clause) {
    const parsed = parseVerbFinal(clause);
    if (!parsed) return null;
    return joinWords([lead, parsed.stem, ...parsed.words, parsed.prefix]) + parsed.tail;
  }

  function subjectLength(words) {
    if (PRONOUN_SUBJECTS.has(words[0]) && !/^\p{Lu}/u.test(words[1] || "")) return 1;
    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      if (/^\p{Lu}[\p{L}-]*$/u.test(word)) {
        const next = words[i + 1];
        return !next || AFTER_SUBJECT.has(next) || PARTICIPLE.test(next) ? i + 1 : 0;
      }
      const fits = DETERMINERS.has(word) || (i === 0 && PREPOSITIONS.has(word)) || /(?:e|en|er|es|em)$/.test(word);
      if (!fits || ADVERBS.has(word)) return 0;
    }
    return 0;
  }

  // "klare Sprache die Wirkung verbessert" -> "Klare Sprache verbessert die Wirkung"
  function mainClause(clause) {
    const parsed = parseVerbFinal(clause);
    if (!parsed) return null;
    const reflexive = parsed.words[0] === "sich" ? "sich" : "";
    const words = reflexive ? parsed.words.slice(1) : parsed.words;
    const length = subjectLength(words);
    if (!length) return null;
    const sentence = joinWords([
      ...words.slice(0, length), parsed.stem, reflexive, ...words.slice(length), parsed.prefix,
    ]);
    return upperFirst(sentence) + parsed.tail;
  }

  // "Texte anzupassen" -> "Texte anpassen", "Zeit zu sparen" -> "Zeit sparen"
  function stripZu(phrase) {
    if (/ und /.test(phrase) && / zu | \p{Ll}+zu\p{Ll}+n /u.test(phrase.replace(/ zu \p{Ll}+$/u, ""))) return null;
    const plain = phrase.match(/^(?:(.*) )?zu (\p{Ll}+n)$/u);
    if (plain) return joinWords([plain[1], plain[2]]);
    const infix = phrase.match(/^(?:(.*) )?(\p{Ll}+?)zu(\p{Ll}+n)$/u);
    if (infix && (SEPARABLE.includes(infix[2]) || infix[2] === "um")) return joinWords([infix[1], infix[2] + infix[3]]);
    return null;
  }

  // True if the text reads like a complete main clause (verb present, but not at the very end).
  function looksLikeMainClause(text) {
    const words = text.split(",")[0].replace(/[.!?]+$/, "").split(/\s+/);
    if (!/^(?:der|die|das|es|er|sie|wir|man|ich|diese|dieser|dieses|ein|eine|viele)$/i.test(words[0])) return false;
    const at = words.findIndex((w, i) => i > 0 && (AUX.has(w) || (/^\p{Ll}{3,}t$/u.test(w) && !NOT_VERBS.has(w))));
    return at > 0 && at < words.length - 1;
  }

  globalThis.LocalGrammar = { mainClause, mainClauseWithLead, stripZu, looksLikeMainClause, upperFirst };
})();
