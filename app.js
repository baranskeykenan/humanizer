(() => {
  "use strict";

  const inputEl = document.getElementById("input-text");
  const outputEl = document.getElementById("output-text");
  const toneEl = document.getElementById("tone");
  const strengthEl = document.getElementById("strength");
  const strengthValueEl = document.getElementById("strength-value");
  const lengthEl = document.getElementById("length");
  const varietyEl = document.getElementById("opt-variety");
  const cleanEl = document.getElementById("opt-clean");
  const keepEl = document.getElementById("opt-keep");
  const humanizeBtn = document.getElementById("btn-humanize");
  const copyBtn = document.getElementById("btn-copy");
  const clearBtn = document.getElementById("btn-clear");
  const exampleBtn = document.getElementById("btn-example");
  const inputStatsEl = document.getElementById("input-stats");
  const outputStatsEl = document.getElementById("output-stats");
  const copyStatusEl = document.getElementById("copy-status");

  const STRENGTH_LABELS = { 1: "Sanft", 2: "Mittel", 3: "Stark" };

  const EXAMPLE_TEXT =
    "In der heutigen schnelllebigen Welt ist es von entscheidender Bedeutung, effektive Kommunikationsstrategien zu implementieren. " +
    "Darüber hinaus ist es wichtig zu beachten, dass klare Sprache die Nutzererfahrung signifikant verbessert. " +
    "Zusammenfassend lässt sich sagen, dass Unternehmen ihre Inhalte optimieren sollten, um bessere Ergebnisse zu erzielen.";

  // Common AI-sounding / stiff phrases -> more natural alternatives.
  // Each entry: [pattern, replacements[]]
  const PHRASE_REPLACEMENTS = [
    [/\bin der heutigen schnelllebigen welt\b/gi, ["heute", "im Alltag", "in einer Zeit, in der sich viel schnell verändert"]],
    [/\bin der heutigen zeit\b/gi, ["heute", "mittlerweile", "inzwischen"]],
    [/\bvon entscheidender bedeutung\b/gi, ["sehr wichtig", "wirklich wichtig", "entscheidend"]],
    [/\bvon großer bedeutung\b/gi, ["sehr wichtig", "wichtig"]],
    [/\bes ist wichtig zu beachten, dass\b/gi, ["wichtig ist:", "dabei zählt:", "man sollte im Kopf behalten, dass"]],
    [/\bes ist wichtig zu betonen, dass\b/gi, ["wichtig ist:", "ehrlich gesagt", "klar ist:"]],
    [/\bdarüber hinaus\b/gi, ["außerdem", "zusätzlich", "auch"]],
    [/\bdes weiteren\b/gi, ["außerdem", "zusätzlich"]],
    [/\bzusammenfassend lässt sich sagen, dass\b/gi, ["kurz gesagt", "unterm Strich", "alles in allem"]],
    [/\bzusammenfassend\b/gi, ["kurz gesagt", "unterm Strich"]],
    [/\babschließend lässt sich sagen, dass\b/gi, ["am Ende zählt", "unterm Strich"]],
    [/\bin diesem zusammenhang\b/gi, ["dabei", "hier", "in dem Punkt"]],
    [/\bim hinblick auf\b/gi, ["bei", "mit Blick auf"]],
    [/\bhinsichtlich\b/gi, ["bei", "in Sachen"]],
    [/\bgewährleisten\b/gi, ["sicherstellen", "dafür sorgen"]],
    [/\bimplementieren\b/gi, ["umsetzen", "einbauen", "einführen"]],
    [/\boptimieren\b/gi, ["verbessern", "besser machen"]],
    [/\bfacilitieren\b/gi, ["erleichtern"]],
    [/\butilisieren\b/gi, ["nutzen", "verwenden"]],
    [/\bnutzen ziehen aus\b/gi, ["profitieren von"]],
    [/\bmaßgeblich\b/gi, ["stark", "deutlich"]],
    [/\bsignifikant\b/gi, ["deutlich", "spürbar", "merklich"]],
    [/\bgrundlegend\b/gi, ["wichtig", "zentral"]],
    [/\bessentiell\b/gi, ["wichtig", "nötig"]],
    [/\bvielfältig\b/gi, ["verschieden", "unterschiedlich"]],
    [/\binnovativ\b/gi, ["neu", "einfallsreich"]],
    [/\bzielgerichtet\b/gi, ["gezielt"]],
    [/\bsynergien\b/gi, ["gemeinsame Vorteile", "Vorteile"]],
    [/\bmehrwert\b/gi, ["Nutzen", "Vorteil"]],
    [/\baufzeigen\b/gi, ["zeigen"]],
    [/\bunterstreicht\b/gi, ["zeigt", "macht deutlich"]],
    [/\bermöglicht es\b/gi, ["macht es möglich", "erlaubt es"]],
    [/\bstellt sicher, dass\b/gi, ["sorgt dafür, dass"]],
    [/\bim rahmen von\b/gi, ["bei", "im"]],
    [/\baufgrund der tatsache, dass\b/gi, ["weil"]],
    [/\baufgrund dessen, dass\b/gi, ["weil"]],
    [/\bzu dem zweck\b/gi, ["damit"]],
    [/\bin anbetracht der tatsache, dass\b/gi, ["weil"]],
    [/\bes ist offensichtlich, dass\b/gi, ["offenbar", "klar ist, dass"]],
    [/\bes lässt sich feststellen, dass\b/gi, ["man sieht, dass", "fest steht, dass"]],
    [/\bnicht nur .* sondern auch\b/gi, (m) => m], // leave as-is; handled by structure
    [/\bjedoch\b/gi, ["aber", "allerdings", "doch"]],
    [/\bdemzufolge\b/gi, ["deshalb", "darum"]],
    [/\bfolglich\b/gi, ["deshalb", "also"]],
    [/\bsomit\b/gi, ["damit", "also"]],
    [/\bferner\b/gi, ["außerdem", "auch"]],
    [/\bzwecks\b/gi, ["für", "wegen"]],
    [/\bpriorisieren\b/gi, ["an erste Stelle setzen", "wichtiger nehmen"]],
  ];

  // Softer connectors used to join sentences more naturally
  const SOFT_CONNECTORS = ["Dabei", "Außerdem", "Gleichzeitig", "Und", "Auch"];
  const CASUAL_STARTERS = ["Ehrlich gesagt", "Im Grunde", "Kurz gesagt", "Unterm Strich"];
  const FRIENDLY_STARTERS = ["Ganz einfach", "Das Gute ist", "Praktisch gesehen"];
  const PROFESSIONAL_STARTERS = ["Wichtig dabei ist", "Entscheidend ist", "In der Praxis"];
  const DIRECT_STARTERS = ["Klar ist", "Der Punkt ist", "Kurz gesagt"];

  function countStats(text) {
    const trimmed = text.trim();
    if (!trimmed) return { words: 0, chars: 0 };
    const words = trimmed.split(/\s+/).length;
    return { words, chars: text.length };
  }

  function updateStats() {
    const inStats = countStats(inputEl.value);
    const outStats = countStats(outputEl.value);
    inputStatsEl.textContent = `${inStats.words} Wörter · ${inStats.chars} Zeichen`;
    outputStatsEl.textContent = `${outStats.words} Wörter · ${outStats.chars} Zeichen`;
  }

  function setStrengthLabel() {
    strengthValueEl.textContent = STRENGTH_LABELS[strengthEl.value] || "Mittel";
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function chance(p) {
    return Math.random() < p;
  }

  function cleanWhitespace(text) {
    return text
      .replace(/\r\n/g, "\n")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[ \t]{2,}/g, " ")
      .trim();
  }

  function splitParagraphs(text) {
    return cleanWhitespace(text)
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
  }

  function protectTokens(text) {
    // Protect URLs, emails, numbers with units, and code-like tokens from being mangled.
    const tokens = [];
    let out = text;
    const patterns = [
      /https?:\/\/[^\s)]+/g,
      /www\.[^\s)]+/g,
      /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
      /\b\d+(?:[.,]\d+)?(?:\s?(?:%|€|\$|km|m|cm|mm|kg|g|ms|s|min|h|MB|GB|TB))\b/g,
      /`[^`]+`/g,
    ];
    for (const re of patterns) {
      out = out.replace(re, (m) => {
        const key = `@@TOK${tokens.length}@@`;
        tokens.push(m);
        return key;
      });
    }
    return { text: out, tokens };
  }

  function restoreTokens(text, tokens) {
    let out = text;
    tokens.forEach((value, i) => {
      out = out.replaceAll(`@@TOK${i}@@`, value);
    });
    return out;
  }

  function splitSentences(paragraph) {
    // Simple sentence splitter that keeps punctuation.
    const protectedDots = paragraph
      .replace(/\b(z\. ?B|u\. ?a|d\. ?h|etc|bzw|ca|Nr|Dr|Prof|Hr|Fr|vs)\./gi, (m) => m.replace(/\./g, "<DOT>"))
      .replace(/(\d)\.(\d)/g, "$1<DOT>$2");
    const parts = protectedDots.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/g) || [protectedDots];
    return parts
      .map((s) => s.replace(/<DOT>/g, ".").trim())
      .filter(Boolean);
  }

  function applyPhraseReplacements(sentence, strength, doClean) {
    if (!doClean) return sentence;
    let out = sentence;
    for (const [pattern, replacements] of PHRASE_REPLACEMENTS) {
      if (typeof replacements === "function") continue;
      if (pattern.test(out)) {
        // reset lastIndex for global regexes
        pattern.lastIndex = 0;
        const useReplacement = strength >= 2 ? pick(replacements) : replacements[0];
        if (strength === 1 && !chance(0.65)) {
          pattern.lastIndex = 0;
          continue;
        }
        out = out.replace(pattern, useReplacement);
        pattern.lastIndex = 0;
      } else {
        pattern.lastIndex = 0;
      }
    }

    // Light general cleanups
    out = out.replace(/\b(Sehr|wirklich) (sehr|wirklich) \b/gi, "$1 ");
    out = out.replace(/\s+,/g, ",");
    out = out.replace(/\s{2,}/g, " ").trim();
    return out;
  }

  function lowercaseFirst(text) {
    if (!text) return text;
    // Keep acronyms (e.g. "KI", "EU") intact
    if (/^[A-ZÄÖÜ]{2,}\b/.test(text)) return text;
    return text.charAt(0).toLowerCase() + text.slice(1);
  }

  function uppercaseFirst(text) {
    if (!text) return text;
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function ensureSentenceEnd(text) {
    const t = text.trim();
    if (!t) return t;
    if (/[.!?…]$/.test(t)) return t;
    return t + ".";
  }

  function simplifySentence(sentence, strength) {
    let out = sentence.trim();

    // Remove some empty openers
    out = out.replace(/^(Grundsätzlich|Generell|Prinzipiell)\s+(gilt,?\s*dass\s*)/i, "");
    out = out.replace(/^(Es ist zu beachten, dass)\s*/i, "");
    out = out.replace(/^(Es lässt sich sagen, dass)\s*/i, "");

    // "Es ist X, zu Y" -> "X ist, zu Y" lightly (only when safe-ish)
    out = out.replace(/^Es ist (\w+),/i, (_, w) => uppercaseFirst(w) + " ist,");

    // Trim long-winded lead-ins at higher strength
    if (strength >= 3) {
      out = out.replace(/^Man kann sagen, dass\s*/i, "");
      out = out.replace(/^Es zeigt sich, dass\s*/i, "");
    }

    // Collapse double spaces created by removals
    out = out.replace(/\s{2,}/g, " ").trim();
    return uppercaseFirst(out);
  }

  function varySentenceStructure(sentences, options) {
    const { strength, tone, variety, keepMeaning } = options;
    const out = [];
    let i = 0;

    while (i < sentences.length) {
      let s = sentences[i].trim();
      const next = sentences[i + 1] ? sentences[i + 1].trim() : null;

      // Merge two short related sentences occasionally to improve flow.
      const canMerge =
        variety &&
        next &&
        strength >= 2 &&
        s.length < 120 &&
        next.length < 120 &&
        !/[!?]$/.test(s) &&
        !/^(Aber|Doch|Jedoch)\b/i.test(next) &&
        chance(strength === 3 ? 0.35 : 0.2);

      if (canMerge) {
        const a = s.replace(/[.]+$/g, "").trim();
        const bRaw = next.replace(/^[.]+/g, "").trim();
        const b = lowercaseFirst(bRaw);
        const connector = pick([", und ", ", dabei ", ". "]);
        if (connector === ". ") {
          out.push(ensureSentenceEnd(a));
          out.push(ensureSentenceEnd(uppercaseFirst(bRaw)));
        } else {
          out.push(ensureSentenceEnd(a + connector + b));
        }
        i += 2;
        continue;
      }

      // Split an overly long sentence at a comma/semicolon for readability.
      const canSplit =
        variety &&
        strength >= 2 &&
        s.length > 190 &&
        /[,;]\s/.test(s);

      if (canSplit) {
        const splitIdx = findSplitPoint(s);
        if (splitIdx > 40 && splitIdx < s.length - 40) {
          const first = s.slice(0, splitIdx).trim();
          const rest = s.slice(splitIdx + 1).trim();
          out.push(ensureSentenceEnd(first));
          out.push(ensureSentenceEnd(uppercaseFirst(rest)));
          i += 1;
          continue;
        }
      }

      out.push(ensureSentenceEnd(s));
      i += 1;
    }

    // Add a mild tone-appropriate opener on the first sentence for higher strength.
    if (out.length > 0 && strength >= 2 && variety && chance(strength === 3 ? 0.55 : 0.3)) {
      const first = out[0];
      // Avoid adding opener if sentence already starts conversationally.
      if (!/^(Ehrlich gesagt|Kurz gesagt|Im Grunde|Unterm Strich|Ganz einfach|Wichtig dabei|Klar ist|Der Punkt ist)\b/i.test(first)) {
        const starter = pickStarter(tone);
        if (starter && !keepMeaningIsStrict(keepMeaning, strength)) {
          out[0] = starter + ": " + lowercaseFirst(stripFinalPeriodForColon(first));
        } else if (starter && strength === 3 && chance(0.4)) {
          out[0] = starter + " - " + lowercaseFirst(first);
        }
      }
    }

    return out;
  }

  function keepMeaningIsStrict(keepMeaning, strength) {
    return keepMeaning && strength <= 2;
  }

  function stripFinalPeriodForColon(text) {
    return text.replace(/[.]\s*$/, "");
  }

  function findSplitPoint(sentence) {
    // Prefer a split near the middle at comma/semicolon.
    const middle = Math.floor(sentence.length / 2);
    let best = -1;
    let bestDist = Infinity;
    for (let i = 0; i < sentence.length; i++) {
      const ch = sentence[i];
      if (ch === "," || ch === ";" || (ch === "–") || (ch === "-")) {
        const dist = Math.abs(i - middle);
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
        }
      }
    }
    return best;
  }

  function pickStarter(tone) {
    switch (tone) {
      case "locker": return pick(CASUAL_STARTERS);
      case "freundlich": return pick(FRIENDLY_STARTERS);
      case "professionell": return pick(PROFESSIONAL_STARTERS);
      case "direkt": return pick(DIRECT_STARTERS);
      default: return chance(0.5) ? pick(["Kurz gesagt", "Im Grunde"]) : null;
    }
  }

  function applyTone(sentences, tone, strength) {
    if (strength === 1) return sentences;
    return sentences.map((s, idx) => {
      let out = s;

      if (tone === "locker") {
        out = out.replace(/\bAllerdings\b/g, chance(0.5) ? "Aber" : "Allerdings");
        out = out.replace(/\bJedoch\b/g, "Aber");
        out = out.replace(/\bDemzufolge\b/g, "Deshalb");
        out = out.replace(/\bSomit\b/g, "So");
        if (strength >= 3 && idx > 0 && chance(0.12)) {
          out = out.replace(/^Das /, "Das Ganze ");
        }
      } else if (tone === "freundlich") {
        out = out.replace(/\bMan sollte\b/g, "Es lohnt sich,");
        out = out.replace(/\bNutzer\b/g, chance(0.5) ? "Menschen" : "Nutzer");
        if (strength >= 3 && idx === sentences.length - 1 && chance(0.35) && !/[?]$/.test(out)) {
          out = out.replace(/[.]$/, " - das macht den Unterschied.");
        }
      } else if (tone === "professionell") {
        out = out.replace(/\bAber\b/g, "Allerdings");
        out = out.replace(/\bSo\b/g, "Dadurch");
        out = out.replace(/\btotal\b/gi, "sehr");
      } else if (tone === "direkt") {
        out = out.replace(/\bEs wäre sinnvoll, /g, "");
        out = out.replace(/\bEs lohnt sich, /g, "");
        out = out.replace(/\bVielleicht\b/g, "");
        out = out.replace(/\bein bisschen\b/gi, "etwas");
        out = out.replace(/\s{2,}/g, " ").trim();
        out = uppercaseFirst(out);
      }

      return out;
    });
  }

  function applyLength(sentences, mode, strength) {
    if (mode === "same" || sentences.length === 0) return sentences;
    const out = [...sentences];

    if (mode === "shorter") {
      // Drop very generic filler sentences at higher strength.
      const filtered = out.filter((s, idx) => {
        if (strength < 2) return true;
        const isFiller =
          /^(Das ist (sehr )?wichtig\.|Das sollte man beachten\.|Das spielt eine wichtige Rolle\.)$/i.test(s.trim());
        if (isFiller) return false;
        // Keep first and last sentence
        if (idx === 0 || idx === out.length - 1) return true;
        // Slightly trim redundant "auch" / "ebenfalls" starts
        return true;
      });
      return filtered.map((s) => {
        let r = s;
        r = r.replace(/\b(auch|ebenfalls|darüber hinaus)\b,? /i, (m) => (strength >= 3 && chance(0.5) ? "" : m));
        r = r.replace(/\s{2,}/g, " ").trim();
        return uppercaseFirst(ensureSentenceEnd(r));
      });
    }

    if (mode === "longer") {
      // Add a small clarifying tail to one sentence, without inventing facts.
      const idx = Math.max(0, Math.floor(out.length / 2) - 1);
      if (out[idx] && !/konkret bedeutet das|heißt konkret|praktisch heißt das/i.test(out[idx])) {
        const tails = [
          " Konkret heißt das: einfach klar formulieren und unnötige Umwege weglassen.",
          " Praktisch bedeutet das: lieber direkt sagen, was gemeint ist.",
          " Das macht den Text für die Leser sofort greifbarer."
        ];
        if (strength === 1) {
          // very mild: no addition
          return out;
        }
        out[idx] = out[idx].replace(/[.]$/, ".") + (strength >= 3 ? "" : "");
        // append as its own sentence to preserve rhythm
        out.splice(idx + 1, 0, pick(tails).trim());
      }
      return out;
    }

    return out;
  }

  function postProcessParagraph(text) {
    let out = text;
    out = out.replace(/\s+([,.;!?])/g, "$1");
    out = out.replace(/([!?.,]){3,}/g, (m) => m.slice(0, 3));
    out = out.replace(/\(\s+/g, "(").replace(/\s+\)/g, ")");
    out = out.replace(/\s{2,}/g, " ");
    // Fix capitalization after sentence punctuation
    out = out.replace(/([.!?]\s+)([a-zäöü])/g, (m, p, c) => p + c.toUpperCase());
    return out.trim();
  }

  function humanizeParagraph(paragraph, options) {
    const { strength, tone, lengthMode, variety, doClean, keepMeaning } = options;
    const { text: protectedText, tokens } = protectTokens(paragraph);

    let sentences = splitSentences(protectedText);
    if (sentences.length === 0) return "";

    // Step 1: simplify / clean phrases
    sentences = sentences.map((s) => simplifySentence(s, strength));
    sentences = sentences.map((s) => applyPhraseReplacements(s, strength, doClean));

    // Step 2: structure variation
    sentences = varySentenceStructure(sentences, { strength, tone, variety, keepMeaning });

    // Step 3: tone
    sentences = applyTone(sentences, tone, strength);

    // Step 4: length adjustment
    sentences = applyLength(sentences, lengthMode, strength);

    // Step 5: restore tokens and post-process
    let joined = sentences.join(" ");
    joined = restoreTokens(joined, tokens);
    joined = postProcessParagraph(joined);

    // If clean option is off, still do minimal whitespace normalization
    if (!doClean) {
      joined = restoreTokens(sentences.join(" "), tokens);
      joined = postProcessParagraph(joined);
    }

    return joined;
  }

  function humanizeText(text, options) {
    const paragraphs = splitParagraphs(text);
    if (paragraphs.length === 0) return "";
    const out = paragraphs.map((p) => humanizeParagraph(p, options));
    return out.join("\n\n").trim();
  }

  function getOptions() {
    return {
      tone: toneEl.value,
      strength: Number(strengthEl.value),
      lengthMode: lengthEl.value,
      variety: varietyEl.checked,
      doClean: cleanEl.checked,
      keepMeaning: keepEl.checked,
    };
  }

  function setStatus(message, isError, sticky) {
    copyStatusEl.textContent = message;
    copyStatusEl.classList.toggle("error", Boolean(isError));
    window.clearTimeout(setStatus._t);
    if (message && !sticky) {
      window.clearTimeout(setStatus._t);
      setStatus._t = window.setTimeout(() => {
        copyStatusEl.textContent = "";
        copyStatusEl.classList.remove("error");
      }, 2200);
    }
  }

  // ---- KI-Modus (eigener API-Key) ----
  const aiEnabledEl = document.getElementById("ai-enabled");
  const aiFieldsEl = document.getElementById("ai-fields");
  const aiProviderEl = document.getElementById("ai-provider");
  const aiModelEl = document.getElementById("ai-model");
  const aiKeyEl = document.getElementById("ai-key");
  const aiRememberEl = document.getElementById("ai-remember");
  const LS_PROVIDER = "hz.provider";
  const LS_MODEL = "hz.model.";
  const LS_KEY = "hz.key";
  let busy = false;

  function storageGet(store, key) {
    try { return store.getItem(key) || ""; } catch { return ""; }
  }
  function storageSet(store, key, value) {
    try {
      if (value) store.setItem(key, value); else store.removeItem(key);
    } catch { /* storage unavailable */ }
  }

  function loadModelForProvider() {
    const provider = aiProviderEl.value;
    const stored = storageGet(localStorage, LS_MODEL + provider);
    const fallback = window.AIBackend.PROVIDERS[provider].defaultModel;
    aiModelEl.value = stored || fallback;
  }

  function loadAiSettings() {
    const provider = storageGet(localStorage, LS_PROVIDER);
    if (provider && window.AIBackend.PROVIDERS[provider]) aiProviderEl.value = provider;
    loadModelForProvider();
    const remembered = storageGet(localStorage, LS_KEY);
    aiRememberEl.checked = Boolean(remembered);
    aiKeyEl.value = remembered || storageGet(sessionStorage, LS_KEY);
  }

  function saveAiSettings() {
    storageSet(localStorage, LS_PROVIDER, aiProviderEl.value);
    storageSet(localStorage, LS_MODEL + aiProviderEl.value, aiModelEl.value.trim());
    const key = aiKeyEl.value.trim();
    storageSet(sessionStorage, LS_KEY, aiRememberEl.checked ? "" : key);
    storageSet(localStorage, LS_KEY, aiRememberEl.checked ? key : "");
  }

  function getAiConfig() {
    return {
      provider: aiProviderEl.value,
      model: aiModelEl.value.trim(),
      apiKey: aiKeyEl.value.trim(),
    };
  }

  function setBusy(isBusy) {
    busy = isBusy;
    humanizeBtn.disabled = isBusy;
    humanizeBtn.classList.toggle("is-busy", isBusy);
  }

  async function onHumanize() {
    if (busy) return;
    const source = inputEl.value;
    if (!source.trim()) {
      outputEl.value = "";
      updateStats();
      setStatus("Bitte zuerst einen Text eingeben.", true);
      inputEl.focus();
      return;
    }

    const options = getOptions();
    let result;
    if (aiEnabledEl.checked) {
      saveAiSettings();
      setBusy(true);
      setStatus("KI arbeitet ...", false, true);
      outputEl.value = "";
      copyBtn.disabled = true;
      const onDelta = (partial) => {
        outputEl.value = partial;
        outputEl.scrollTop = outputEl.scrollHeight;
        updateStats();
      };
      try {
        result = await window.AIBackend.humanize(source, options, getAiConfig(), onDelta);
      } catch (err) {
        const partial = outputEl.value.trim();
        copyBtn.disabled = !partial;
        setStatus(
          (err.message || "KI-Anfrage fehlgeschlagen.") + (partial ? " Teilergebnis bleibt stehen." : ""),
          true
        );
        return;
      } finally {
        setBusy(false);
      }
      setStatus("Fertig.");
    } else {
      result = humanizeText(source, options);
    }
    outputEl.value = result;
    copyBtn.disabled = !result.trim();
    updateStats();
  }

  function onAiToggle() {
    aiFieldsEl.hidden = !aiEnabledEl.checked;
    storageSet(localStorage, "hz.ai", aiEnabledEl.checked ? "1" : "");
  }

  async function onCopy() {
    const text = outputEl.value;
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Kopiert.");
    } catch {
      // Fallback
      outputEl.removeAttribute("readonly");
      outputEl.select();
      outputEl.setSelectionRange(0, text.length);
      let ok = false;
      try { ok = document.execCommand("copy"); } catch { ok = false; }
      outputEl.setAttribute("readonly", "readonly");
      window.getSelection().removeAllRanges();
      setStatus(ok ? "Kopiert." : "Kopieren nicht möglich.", !ok);
    }
  }

  function onClear() {
    inputEl.value = "";
    outputEl.value = "";
    copyBtn.disabled = true;
    setStatus("");
    updateStats();
    inputEl.focus();
  }

  function onExample() {
    inputEl.value = EXAMPLE_TEXT;
    updateStats();
    setStatus("");
    inputEl.focus();
  }

  // Wire up
  strengthEl.addEventListener("input", setStrengthLabel);
  inputEl.addEventListener("input", updateStats);
  outputEl.addEventListener("input", updateStats);
  humanizeBtn.addEventListener("click", onHumanize);
  copyBtn.addEventListener("click", onCopy);
  clearBtn.addEventListener("click", onClear);
  exampleBtn.addEventListener("click", onExample);

  // Ctrl/Cmd + Enter to humanize
  inputEl.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      onHumanize();
    }
  });

  aiEnabledEl.addEventListener("change", onAiToggle);
  aiProviderEl.addEventListener("change", () => {
    storageSet(localStorage, LS_PROVIDER, aiProviderEl.value);
    loadModelForProvider();
  });

  // Init
  loadAiSettings();
  aiEnabledEl.checked = storageGet(localStorage, "hz.ai") === "1";
  onAiToggle();
  setStrengthLabel();
  updateStats();
  copyBtn.disabled = true;
})();
