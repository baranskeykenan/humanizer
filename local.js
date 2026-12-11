// Key-free mode: rule-based rewriting in the browser. Rules only fire where the grammar stays intact.
(() => {
  "use strict";

  const { mainClause, mainClauseWithLead, stripZu, looksLikeMainClause, upperFirst } = globalThis.LocalGrammar;

  const LIMITS = { wrapLine: 60, splitMedium: 130, splitStrong: 85, mergeEach: 60 };
  const START = "(?<![\\p{L}\\p{N}-])";
  const END = "(?![\\p{L}\\p{N}-])";
  const word = (source) => new RegExp(START + "(?:" + source + ")" + END, "giu");

  // ---- German rules ----
  const BIG = "(?:entscheidende|große|zentrale|besondere|wesentliche|hohe|wichtige|maßgebliche|bedeutende|essenzielle|essentielle)";
  const MID = "((?: (?:dabei|hier|hierbei|heute|auch|oft|immer|somit|jedoch|zudem))?)";

  const PLACE = " ((?:in|im|bei|beim)(?: \\p{L}+){1,5})(?=[.,;!?])";
  const GROWING = "(?:zunehmend|immer mehr|stetig|immer weiter) an bedeutung";

  // [pattern, replacement, minimum strength]
  const PHRASES_DE = [
    ["in der heutigen (?:(?:schnelllebigen|digitalen|modernen|vernetzten|globalisierten),? (?:und )?)*(?:welt|zeit|gesellschaft)", "heute", 1],
    ["in (?:unserer|der) (?:schnelllebigen|digitalen|modernen|vernetzten) (?:welt|zeit)", "heute", 1],
    ["(?:aufgrund|angesichts|in anbetracht) der tatsache, dass", "weil", 1],
    ["trotz der tatsache, dass", "obwohl", 1],
    ["von (?:entscheidender|zentraler|wesentlicher|größter|großer|hoher|besonderer|essenzieller) bedeutung", "sehr wichtig", 1],
    ["spielt" + MID + " eine " + BIG + " rolle" + PLACE, "ist$1 $2 wichtig", 1],
    ["spielen" + MID + " eine " + BIG + " rolle" + PLACE, "sind$1 $2 wichtig", 1],
    ["spielt" + MID + " eine " + BIG + " rolle", "ist$1 wichtig", 1],
    ["spielen" + MID + " eine " + BIG + " rolle", "sind$1 wichtig", 1],
    ["eine " + BIG + " rolle spielt", "wichtig ist", 1],
    ["darüber hinaus|des weiteren|ferner", "außerdem", 1],
    ["zusammenfassend", "insgesamt", 1],
    ["im hinblick auf", "mit Blick auf", 1],
    ["im rahmen von", "bei", 1],
    ["unter verwendung von|mithilfe von|mit hilfe von", "mit", 1],
    ["aus diesem grund", "deshalb", 1],
    ["nichtsdestotrotz|nichtsdestoweniger", "trotzdem", 1],
    ["gewinnt((?: \\p{L}+){0,6}) " + GROWING, "wird$1 immer wichtiger", 1],
    ["gewinnen((?: \\p{L}+){0,6}) " + GROWING, "werden$1 immer wichtiger", 1],
    [GROWING + " gewinnt", "immer wichtiger wird", 1],
    [GROWING + " gewinnen", "immer wichtiger werden", 1],
    ["in diesem zusammenhang", "dabei", 2],
    ["im laufe der zeit", "mit der Zeit", 2],
    ["in vollem umfang", "voll", 2],
    ["kommt((?: \\p{L}+){0,6}) zum einsatz", "wird$1 eingesetzt", 2],
    ["kommen((?: \\p{L}+){0,6}) zum einsatz", "werden$1 eingesetzt", 2],
    ["zum einsatz kommt", "eingesetzt wird", 2],
    ["zum einsatz kommen", "eingesetzt werden", 2],
    ["trägt" + MID + " dazu bei,", "hilft$1,", 2],
    ["tragen" + MID + " dazu bei,", "helfen$1,", 2],
    ["verfügt über", "hat", 2],
    ["verfügen über", "haben", 2],
    ["ermöglicht es", "erlaubt es", 2],
    ["ermöglichen es", "erlauben es", 2],
    ["fungiert als", "dient als", 2],
    ["fungieren als", "dienen als", 2],
    ["(?<=(?:gibt|bietet|bieten|hat|haben) (?:\\p{L}+ ){0,2})eine vielzahl (?:von|an)(?= \\p{L}+(?:ungen|keiten|heiten|schaften|ionen|täten)(?!\\p{L}))", "viele", 2],
  ];

  // Tells a relative clause (", welche die ...") from a question (", welche Rolle ...").
  const AFTER_RELATIVE = "(?:sich|der|die|das|den|dem|ein|eine|einen|in|im|auf|für|mit|nicht|es|sie|er|wir|man|durch|von|am|bis|auch|nur|oft|anfangs)(?!\\p{L})";

  const WORDS_DE = [
    ["signifikant(e[nrsm]?)?", "deutlich$1", 1],
    ["substan[tz]iell(e[nrsm]?)?", "deutlich$1", 1],
    ["essen[tz]iell(e[nrsm]?)?", "wichtig$1", 1],
    ["unerlässlich", "unverzichtbar", 1],
    ["fundamental(e[nrsm]?)?", "grundlegend$1", 2],
    ["zielgerichtet(e[nrsm]?)?", "gezielt$1", 2],
    ["kontinuierlich(e[nrsm]?)?", "ständig$1", 2],
    ["zahlreiche([nrm]?)", "viele$1", 2],
    ["diverse([nrm]?)", "verschiedene$1", 2],
    ["optimier(en|t|te|ten)", (m, e) => "verbesser" + (e === "en" ? "n" : e), 2],
    ["optimierung(en)?", "Verbesserung$1", 2],
    ["zu implementieren", "umzusetzen", 1],
    ["implementieren", "umsetzen", 1],
    ["implementiert(?= (?:wird|werden|wurde|wurden|worden))", "umgesetzt", 1],
    ["erziel(en|t|te|ten)", "erreich$1", 2],
    ["unterstreicht", "zeigt", 2],
    ["unterstreichen", "zeigen", 2],
    ["insbesondere", "vor allem", 2],
    ["beispielsweise", "zum Beispiel", 2],
    ["hierbei", "dabei", 2],
    ["lediglich", "nur", 2],
    ["oftmals", "oft", 2],
    ["dennoch", "trotzdem", 2],
    ["demzufolge|infolgedessen|folglich", "deshalb", 2],
    ["somit", "damit", 2],
    ["erheblich", "deutlich", 2],
    ["stets", "immer", 2],
    ["nahezu", "fast", 3],
    ["zunächst", "zuerst", 3],
    ["häufig", "oft", 3],
    ["ebenfalls", "auch", 3],
    ["aspekt(e|en|s|es)?", "Punkt$1", 3],
    ["relevant(e[nrsm]?)?", "wichtig$1", 3],
    ["zu reduzieren", "zu verringern", 3],
    ["(?<! und [^.;]{0,80})sowie(?![^.;]* und )", "und", 2],
    ["(?<=, )welche(?= " + AFTER_RELATIVE + ")", "die", 2],
    ["(?<=, )welcher(?= " + AFTER_RELATIVE + ")", "der", 2],
    ["(?<=, )welches(?= " + AFTER_RELATIVE + ")", "das", 2],
  ];

  // Formal words stay when the tone is "professionell".
  const PLAIN_WORDS_DE = [
    ["benötigen", "brauchen", 2],
    ["erhalten(?! (?:bleib|geblieben))", "bekommen", 2],
    ["erhält", "bekommt", 2],
    ["bereits", "schon", 3],
    ["dies(?= (?:ist|war|zeigt|führt|liegt|kann|bedeutet|macht|gilt|hilft|sorgt|wird|hat))", "das", 2],
  ];
  const CASUAL_WORDS_DE = [
    ["eventuell|möglicherweise", "vielleicht", 2],
    ["verwenden", "nutzen", 2],
    ["sehr(?= (?:wichtig|gut|schnell|einfach|hilfreich|praktisch|schwer)(?!\\p{L}))", "richtig", 2],
    ["gibt es", "gibt's", 3],
    ["anschließend", "danach", 2],
    ["kostengünstig(e[nrsm]?)?", "günstig$1", 2],
  ];
  // Only removed in the middle of a sentence, so the word order stays correct.
  const FILLERS_DE = "grundsätzlich|prinzipiell|im grunde(?: genommen)?|gewissermaßen|sozusagen|letztendlich|schlussendlich|an dieser stelle|im endeffekt";

  // These look the same as finite verb and participle, so the clause decides.
  const FINITE_OR_PARTICIPLE = {
    benötigt: ["braucht", "gebraucht"],
    gewährleistet: ["sichert", "sichergestellt"],
    verdeutlicht: ["zeigt", null],
    beinhaltet: ["enthält", null],
  };
  const PARTICIPLE_HINT = word("wird|werden|wurde|wurden|worden|hat|haben|hatte|hatten|ist|sind|war|waren|sein");

  const ADDITIVE = ["Außerdem", "Zudem", "Zusätzlich"];
  const CONNECTORS =
    "Darüber hinaus|Des Weiteren|Des weiteren|Zudem|Außerdem|Ferner|Zusätzlich|Weiterhin|Hierbei|Dabei|Allerdings|Dennoch|Gleichzeitig|Somit|Daher|Deshalb";
  const THINK = "zu (?:beachten|betonen|erwähnen|bedenken|verstehen|berücksichtigen|wissen)";
  const SAY = "(?:sagen|festhalten|feststellen|konstatieren|gesagt werden|festgehalten werden|festgestellt werden)";

  const REMINDERS = ["Man darf nicht vergessen, dass", "Zu bedenken ist auch, dass"];

  // Empty openers before "dass". lead: first word of the new sentence, fallback: grammatical short form.
  const OPENERS_DE = [
    {
      re: new RegExp("^(?:(" + CONNECTORS + ") )?(?:[Ee]s ist|ist es|ist|[Ee]s gilt|gilt es|gilt)(?: \\p{Ll}+){0,2} " + THINK + ", dass (.+)$", "u"),
      lead: (conn) => conn,
      fallback: (conn) => (conn ? conn + " darf man nicht vergessen, dass" : REMINDERS[0]),
    },
    {
      re: new RegExp("^(Zusammenfassend|Abschließend|Insgesamt|Letztendlich|Schlussendlich) (?:lässt sich|kann man|kann)(?: \\p{Ll}+)? " + SAY + ", dass (.+)$", "u"),
      lead: () => "Insgesamt",
      fallback: () => "Insgesamt zeigt sich, dass",
    },
    {
      re: new RegExp("^(Grundsätzlich|Generell|Allgemein) (?:(?:lässt sich|kann man|kann)(?: \\p{Ll}+)? " + SAY + "|gilt), dass (.+)$", "u"),
      lead: (word) => word,
      fallback: (word) => word + " gilt, dass",
    },
    {
      re: /^()Man (?:muss|sollte)(?: dabei| auch| jedoch)? (?:bedenken|beachten|berücksichtigen), dass (.+)$/u,
      lead: () => "",
      fallback: () => REMINDERS[0],
    },
    {
      re: new RegExp("^()(?:Es lässt sich|Es kann|Man kann)(?: \\p{Ll}+)? " + SAY + ", dass (.+)$", "u"),
      lead: () => "",
      fallback: () => "Fest steht, dass",
    },
    {
      re: /^()Es ist (?:allgemein )?bekannt, dass (.+)$/u,
      lead: () => "Bekanntlich",
      fallback: () => "Bekannt ist, dass",
    },
    {
      re: /^()Es ist offensichtlich, dass (.+)$/u,
      lead: () => "Offensichtlich",
      fallback: () => "Klar ist, dass",
    },
  ];

  // "Für Anfänger ist es ratsam, ..." -> "Anfänger sollten ...": only nouns that are certainly plural.
  const PLURAL_GROUPS =
    "Schülerinnen und Schüler|Schüler|Lehrer|Lehrkräfte|Eltern|Kinder|Jugendliche|Erwachsene|Menschen|Anfänger|Nutzer|Kunden|" +
    "Studierende|Studenten|Unternehmen|Firmen|Betriebe|Schulen|Städte|Kommunen|Staaten|Länder|Verbraucher|Mitarbeiter|Patienten|Leser";
  const PLURAL_MODAL = { kann: "können", muss: "müssen", sollte: "sollten" };

  const MODALS = {
    möglich: ["kann", "Man kann"],
    notwendig: ["muss", "Man muss"],
    erforderlich: ["muss", "Man muss"],
    unerlässlich: ["muss", "Man muss"],
    unumgänglich: ["muss", "Man muss"],
    ratsam: ["sollte", "Man sollte"],
    empfehlenswert: ["sollte", "Man sollte"],
  };

  // ---- English rules ----
  const PHRASES_EN = [
    ["in today's (?:fast-paced |digital |modern |ever-changing )*(?:world|age|era|society|landscape)", "today", 1],
    ["it is (?:important|worth|crucial|essential) (?:to note|noting|to remember|to mention|mentioning) that", "", 1],
    ["it's (?:important|worth|crucial|essential) (?:to note|noting|to remember|to mention|mentioning) that", "", 1],
    ["due to the fact that", "because", 1],
    ["in order to", "to", 1],
    ["(?:in conclusion|to summarize|in summary),", "overall,", 1],
    ["(?:furthermore|moreover|additionally),", "also,", 1],
    ["plays an? (?:crucial|vital|pivotal|key|significant|important) role in", "is important for", 1],
    ["play an? (?:crucial|vital|pivotal|key|significant|important) role in", "are important for", 1],
    ["a (?:wide range|multitude|plethora|myriad) of", "many", 1],
    ["delve into", "look at", 1],
    ["delves into", "looks at", 1],
    ["utiliz(e|es|ed|ing)", (m, e) => "us" + e, 1],
    ["(?<=(?:to|can|will|should|must|could|would|we|they|you) )leverage", "use", 1],
    ["leveraging", "using", 1],
    ["numerous", "many", 2],
    ["pivotal|crucial", "key", 2],
    ["robust", "solid", 2],
    ["seamless(ly)?", "smooth$1", 2],
    ["^however,", "but", 2],
    ["^consequently,|^therefore,", "so", 2],
  ];
  const CONTRACTIONS_EN = [
    ["(do|does|did|is|are|was|were|have|has|had|would|should|could) not", "$1n't", 2],
    ["cannot|can not", "can't", 2],
    ["will not", "won't", 2],
    ["(?<!(?:what|how|where|as|than|who) )it is(?= \\p{L})", "it's", 2],
    ["(?<!(?:what|how|where|as|than|who) )(they|we|you) are(?= \\p{L})", "$1're", 2],
  ];

  const compile = (rules) => rules.map(([source, to, level]) => ({ re: word(source), to, level }));
  const RULES = {
    phrasesDe: compile(PHRASES_DE),
    wordsDe: compile(WORDS_DE),
    plainDe: compile(PLAIN_WORDS_DE),
    casualDe: compile(CASUAL_WORDS_DE),
    phrasesEn: compile(PHRASES_EN),
    contractionsEn: compile(CONTRACTIONS_EN),
  };
  const FILLER_RE = new RegExp("(?<=\\p{L}) (?:" + FILLERS_DE + ")" + END, "giu");

  function applyRules(sentence, rules, strength) {
    return rules.reduce((text, rule) => {
      if (rule.level > strength) return text;
      return text.replace(rule.re, (...args) => {
        const match = args[0];
        const groups = args.slice(1).filter((a, i, all) => i < all.findIndex((x) => typeof x === "number"));
        const raw = typeof rule.to === "function"
          ? rule.to(match, ...groups)
          : rule.to.replace(/\$(\d)/g, (_, n) => groups[n - 1] || "");
        return /^\p{Lu}/u.test(match) ? upperFirst(raw) : raw;
      });
    }, sentence);
  }

  // ---- Protecting text that must not change ----
  const PROTECTED = [
    /„[^“”"]*[“”"]/gu, /“[^”]*”/gu, /"[^"\n]*"/g, /»[^«]*«/gu, /«[^»]*»/gu,
    /\([^()]*\d[^()]*\)/g, /\[[^\]]*\]/g, /`[^`]+`/g,
    /https?:\/\/[^\s)]+/g, /www\.[^\s)]+/g, /[\w.%+-]+@[\w.-]+\.\p{L}{2,}/gu,
  ];
  const ABBREVIATIONS = /(?<!\p{L})(?:z\. ?B|u\. ?a|d\. ?h|o\. ?ä|i\. ?d\. ?R|v\. ?a|usw|bzw|ca|evtl|ggf|inkl|vgl|Nr|Dr|Prof|Hr|Fr|St|Abb|Kap|Bd|Hrsg|S|vs|e\.g|i\.e|Mr|Mrs|Ms)\./giu;

  function protect(text) {
    const tokens = [];
    const keep = (m) => "\uE000" + (tokens.push(m) - 1) + "\uE001";
    const guarded = PROTECTED.reduce((t, re) => t.replace(re, keep), text);
    return { text: guarded.replace(ABBREVIATIONS, keep), tokens };
  }

  function restore(text, tokens) {
    let out = text;
    // Tokens can contain earlier tokens, so restore from the last one back.
    for (let i = tokens.length - 1; i >= 0; i--) out = out.split("\uE000" + i + "\uE001").join(tokens[i]);
    return out;
  }

  // A number before the dot ("3. Oktober") is not a sentence end.
  const splitSentences = (text) => text.split(/(?<=(?<!\d)[.!?…]+)\s+(?=[\p{Lu}\p{N}\uE000])|(?<=\d{4}\.)\s+(?=\p{Lu})/u).filter(Boolean);

  // ---- Sentence level (German) ----
  function rewriteOpener(sentence) {
    const [, body, end] = sentence.match(/^([\s\S]*?)([.!?…]*)$/u);
    for (const { re, lead, fallback } of OPENERS_DE) {
      const match = body.match(re);
      if (!match) continue;
      const [, connector, clause] = match;
      const start = lead(connector);
      const rewritten = start ? mainClauseWithLead(start, clause) : mainClause(clause);
      return (rewritten || fallback(connector) + " " + clause) + end;
    }
    return sentence;
  }

  function rewriteConstructions(sentence) {
    const PHRASE = "([^,;.!?]+)(?=[,;.!?]|$)";
    const able = new RegExp("(?<!\\p{L})(ist|sind|hat|haben)((?: \\p{Ll}+)?) (?:in der Lage|die Möglichkeit), " + PHRASE, "gu");
    const impersonal = new RegExp("^(?:Es ist|(\\p{Lu}[\\p{L} ]{2,30}?) ist es) (" + Object.keys(MODALS).join("|") + "), " + PHRASE, "u");
    const represents = /(?<!\p{L})(stellt|stellen)((?: (?:dabei|hier|heute|auch|somit))?) (eine|die|das|ein) ([^,;.!?]{2,80}?) dar(?=[,;.!?]|$)/gu;
    return sentence
      .replace(able, (all, verb, adverb, phrase) => {
        const infinitive = stripZu(phrase);
        if (!infinitive) return all;
        return (verb === "ist" || verb === "hat" ? "kann" : "können") + adverb + " " + infinitive;
      })
      .replace(impersonal, (all, lead, adjective, phrase) => {
        const infinitive = stripZu(phrase);
        if (!infinitive) return all;
        const [modal, start] = MODALS[adjective];
        if (!lead) return start + " " + infinitive;
        if (!lead.startsWith("Für ")) return lead + " " + modal + " man " + infinitive;
        const group = lead.slice(4);
        return new RegExp("^(?:" + PLURAL_GROUPS + ")$", "u").test(group)
          ? group + " " + PLURAL_MODAL[modal] + " " + infinitive
          : all;
      })
      .replace(represents, (all, verb, adverb, article, rest) =>
        (verb === "stellt" ? "ist" : "sind") + adverb + " " + article + " " + rest);
  }

  function replaceAmbiguousVerbs(sentence) {
    return sentence.split(/(,)/).map((clause) =>
      clause.replace(/(?<!\p{L})(?:benötigt|gewährleistet|verdeutlicht|beinhaltet)(?!\p{L})/gu, (verb) => {
        PARTICIPLE_HINT.lastIndex = 0;
        const [finite, participle] = FINITE_OR_PARTICIPLE[verb];
        return (PARTICIPLE_HINT.test(clause) ? participle : finite) || verb;
      })
    ).join("");
  }

  // ---- Rhythm ----
  const CLAUSE_LEADS = {
    wodurch: "Dadurch", weshalb: "Deshalb", weswegen: "Deshalb", sodass: "Dadurch", "so dass": "Dadurch",
    "was dazu führt, dass": "Dadurch",
  };

  function splitLong(sentence, limit) {
    if (sentence.length <= limit) return [sentence];
    const semicolon = sentence.match(/^([^;]{25,}); (.{25,})$/u);
    if (semicolon) return [semicolon[1] + ".", ...splitLong(upperFirst(semicolon[2]), limit)];

    const result = sentence.match(/^(.{25,}?), (wodurch|weshalb|weswegen|sodass|so dass|was dazu führt, dass) (.+?)([.!])$/u);
    if (result) {
      const rewritten = mainClauseWithLead(CLAUSE_LEADS[result[2]], result[3]);
      if (rewritten) return [...splitLong(result[1] + ".", limit), rewritten + result[4]];
    }

    for (const match of sentence.matchAll(/, (aber|doch|denn|und) /gu)) {
      const before = sentence.slice(0, match.index);
      const after = sentence.slice(match.index + match[0].length);
      if (before.length < 25 || after.length < 25 || !looksLikeMainClause(after)) continue;
      const start = match[1] === "und" ? upperFirst(after) : upperFirst(match[1]) + " " + after;
      return [before + ".", ...splitLong(start, limit)];
    }
    return [sentence];
  }

  const SUBJECT_VERB =
    "(?:ist|sind|hat|haben|kann|können|wird|werden|muss|müssen|soll|sollte|sollten|bietet|hilft|zeigt|macht|sorgt|führt|war|wurde)";
  const PRONOUN = { Der: "Er", Die: "Sie", Das: "Es" };

  // "Das Training ist kurz. Es macht Spaß." -> "Das Training ist kurz und macht Spaß."
  function mergeShort(sentences) {
    const isShort = (s) => s.length <= LIMITS.mergeEach && /\.$/.test(s) && !/[,;:]/.test(s) && !/ und /.test(s);
    const subject = new RegExp("^(Der|Die|Das) \\p{Lu}[\\p{L}-]+ " + SUBJECT_VERB + " ", "u");
    return sentences.reduce((out, sentence) => {
      const previous = out[out.length - 1];
      const match = previous && previous.match(subject);
      const follows = match && sentence.startsWith(PRONOUN[match[1]] + " ") && !/^Es (?:ist|gibt|war|wird) /.test(sentence);
      if (!follows || !isShort(previous) || !isShort(sentence)) return [...out, sentence];
      return [...out.slice(0, -1), previous.slice(0, -1) + " und " + sentence.slice(sentence.indexOf(" ") + 1)];
    }, []);
  }

  // "ist nicht nur schnell, sondern auch günstig" -> "ist schnell und auch günstig"
  const NOT_ONLY = /(?<=(?<!\p{L})(?!(?:dass|weil|wenn|da|ob|obwohl|und|oder|aber|damit|denn) )\p{Ll}+ )nicht nur ([^,.;]{2,50}), sondern auch /gu;

  // "Die App ... . Die App ..." -> "Die App ... . Sie ..."
  function avoidRepeatedSubject(sentences) {
    const start = new RegExp("^(Der|Die|Das) (\\p{Lu}[\\p{L}-]+) (?=" + SUBJECT_VERB + " )", "u");
    return sentences.map((sentence, i) => {
      const current = sentence.match(start);
      const previous = i > 0 && sentences[i - 1].match(start);
      if (!current || !previous || current[0] !== previous[0]) return sentence;
      return PRONOUN[current[1]] + " " + sentence.slice(current[0].length);
    });
  }

  function rotateStarts(sentences) {
    let used = 0;
    let reminders = 0;
    return sentences.map((sentence) => {
      if (sentence.startsWith(REMINDERS[0])) {
        return REMINDERS[reminders++ % REMINDERS.length] + sentence.slice(REMINDERS[0].length);
      }
      const match = sentence.match(/^(?:Außerdem|Zudem|Zusätzlich)(?= )/u);
      return match ? ADDITIVE[used++ % ADDITIVE.length] + sentence.slice(match[0].length) : sentence;
    });
  }

  // ---- Pipeline ----
  function rewriteGerman(sentences, o) {
    let out = sentences;
    if (o.doClean) {
      const tone = o.tone === "professionell" ? [] : o.tone === "locker" ? [...RULES.plainDe, ...RULES.casualDe] : RULES.plainDe;
      out = out.map((sentence) => {
        let s = rewriteOpener(applyRules(sentence, RULES.phrasesDe, o.strength));
        if (o.strength >= 2) s = replaceAmbiguousVerbs(rewriteConstructions(s));
        if (o.strength === 3) s = s.replace(NOT_ONLY, "$1 und auch ");
        s = applyRules(s, [...RULES.wordsDe, ...tone], o.strength);
        if (o.tone !== "professionell" && o.strength >= 2) {
          s = s.replace(/^Jedoch(?= )/u, "Allerdings").replace(/(?<=\p{L} )jedoch(?= )/gu, "aber");
        }
        if (o.tone === "direkt" || o.lengthMode === "shorter") s = s.replace(FILLER_RE, "");
        if (o.lengthMode === "shorter" && !o.keepMeaning) s = s.replace(/ (?:sehr|wirklich|äußerst|überaus)(?= \p{Ll})/gu, "");
        return s;
      });
      out = rotateStarts(out);
    }
    if (o.variety && o.strength >= 2) {
      const limit = o.strength === 3 ? LIMITS.splitStrong : LIMITS.splitMedium;
      out = out.flatMap((s) => splitLong(s, limit));
      out = avoidRepeatedSubject(out);
      if (o.strength === 3) out = mergeShort(out);
    }
    return out;
  }

  function rewriteEnglish(sentences, o) {
    if (!o.doClean) return sentences;
    const rules = o.tone === "professionell" ? RULES.phrasesEn : [...RULES.phrasesEn, ...RULES.contractionsEn];
    return sentences.map((s) => upperFirst(applyRules(s, rules, o.strength).replace(/ {2,}/g, " ").trim()));
  }

  function detectLanguage(text) {
    const count = (re) => (text.match(re) || []).length;
    const german = count(word("der|die|das|und|ist|nicht|ein|eine|mit|für|auf|zu|dass|sich"));
    const english = count(word("the|and|is|of|to|that|with|for|are|this|it|not|a"));
    return english > german ? "en" : "de";
  }

  // Joins lines that were only wrapped (typical for text copied from a PDF).
  function unwrapLines(lines) {
    return lines.reduce((out, line) => {
      const previous = out[out.length - 1];
      const wrapped = previous && line && !/[.!?:…]$/.test(previous) && !/^\s*(?:[-*•]|\d+[.)])\s/.test(line) &&
        (/^\p{Ll}/u.test(line) || previous.length > LIMITS.wrapLine);
      if (!wrapped) return [...out, line];
      // "Möglich-" + "keiten" is one word, "Haupt-" + "und Nebensatz" is not.
      const splitWord = /\p{Ll}-$/u.test(previous) && /^(?!(?:und|oder|bzw|sowie|and|or)(?!\p{L}))\p{Ll}/u.test(line);
      return [...out.slice(0, -1), splitWord ? previous.slice(0, -1) + line : previous + " " + line];
    }, []);
  }

  function rewriteLine(line, rewrite, o) {
    const [, bullet, content] = line.match(/^(\s*(?:(?:[-*•]|\d+[.)])\s+)?)([\s\S]*)$/u);
    // Headings and short labels stay as they are.
    if (!/[.!?…][“”"»)]?$/u.test(content)) return line;
    const { text, tokens } = protect(content);
    return bullet + restore(rewrite(splitSentences(text), o).join(" "), tokens);
  }

  function humanize(text, options) {
    const clean = text.replace(/\r\n?/g, "\n").replace(/[ \t\u00A0]+/g, " ").replace(/ +\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    const rewrite = detectLanguage(clean) === "en" ? rewriteEnglish : rewriteGerman;
    return unwrapLines(clean.split("\n")).map((line) => rewriteLine(line, rewrite, options)).join("\n");
  }

  globalThis.LocalRewriter = { humanize };
})();
