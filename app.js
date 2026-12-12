(() => {
  "use strict";

  const inputEl = document.getElementById("input-text");
  const outputEl = document.getElementById("output-text");
  const toneEl = document.getElementById("tone");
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
  const sourcesEl = document.getElementById("coach-sources");
  const inputScanEl = document.getElementById("input-scan");
  const outputCheckEl = document.getElementById("output-check");
  const checkPillsEl = document.getElementById("check-pills");
  const checkFindingsEl = document.getElementById("check-findings");
  const refineBtn = document.getElementById("btn-refine");
  const toCoachBtn = document.getElementById("btn-to-coach");

  const EXAMPLE_TEXT =
    "In der heutigen schnelllebigen Welt ist es von entscheidender Bedeutung, effektive Kommunikationsstrategien zu implementieren. " +
    "Darüber hinaus ist es wichtig zu beachten, dass klare Sprache die Nutzererfahrung signifikant verbessert. " +
    "Zusammenfassend lässt sich sagen, dass Unternehmen ihre Inhalte optimieren sollten, um bessere Ergebnisse zu erzielen.";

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

  function getOptions() {
    return {
      tone: toneEl.value,
      variety: varietyEl.checked,
      doClean: cleanEl.checked,
      keepMeaning: keepEl.checked,
      sources: sourcesEl ? sourcesEl.value : "",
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
  const aiProviderEl = document.getElementById("ai-provider");
  const aiKeyEl = document.getElementById("ai-key");
  const LS_PROVIDER = "hz.provider";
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

  function loadAiSettings() {
    const provider = storageGet(localStorage, LS_PROVIDER);
    if (provider && window.AIBackend.PROVIDERS[provider]) aiProviderEl.value = provider;
    // Older versions kept an unremembered key for the tab only.
    aiKeyEl.value = storageGet(localStorage, LS_KEY) || storageGet(sessionStorage, LS_KEY);
    saveAiSettings();
  }

  // The key stays on this device until the field is emptied.
  function saveAiSettings() {
    storageSet(localStorage, LS_PROVIDER, aiProviderEl.value);
    storageSet(localStorage, LS_KEY, aiKeyEl.value.trim());
  }

  function getAiConfig() {
    return {
      provider: aiProviderEl.value,
      apiKey: aiKeyEl.value.trim(),
    };
  }

  function setBusy(isBusy) {
    busy = isBusy;
    humanizeBtn.disabled = isBusy;
    humanizeBtn.classList.toggle("is-busy", isBusy);
    outputEl.readOnly = isBusy;
    if (refineBtn) {
      refineBtn.disabled = isBusy;
      refineBtn.classList.toggle("is-busy", isBusy);
    }
    if (toCoachBtn) toCoachBtn.disabled = isBusy;
  }

  const STEP_TEXT = {
    1: "Schritt 1: Text wird aus den Kernaussagen neu aufgebaut ...",
    2: "Schritt 2: Faktenabgleich & gefundene Stilmuster werden korrigiert ...",
    3: "Schritt 3: Restliche Vorlagen-Nähe & Satzrhythmus werden automatisch nachgeschärft ...",
  };

  function makePill(text, tone) {
    const span = document.createElement("span");
    span.className = "pill pill-" + tone;
    span.textContent = text;
    return span;
  }

  function updateDiagnostics() {
    const coach = window.WritingCoach;
    if (!coach || !coach.analyze) return;
    const sources = sourcesEl ? sourcesEl.value : "";

    const inWords = countStats(inputEl.value).words;
    if (inputScanEl) {
      if (inWords >= 10) {
        const scan = coach.analyze(inputEl.value, { sources });
        const styleCount = scan.findings.filter((f) => f.category === "style").length;
        const copyCount = scan.findings.filter((f) => f.category === "copy").length;
        const citeCount = scan.findings.filter((f) => f.category === "citation").length;
        const parts = [];
        if (styleCount) parts.push(styleCount + (styleCount === 1 ? " Stil-Schablone" : " Stil-Schablonen"));
        if (scan.rhythm.status === "warn") parts.push("Satzrhythmus gleichförmig");
        if (copyCount) parts.push("Quellen-Übernahmen erkannt");
        if (citeCount) parts.push(citeCount + (citeCount === 1 ? " Angabe ohne Beleg" : " Angaben ohne Beleg"));
        inputScanEl.textContent = parts.length ? "Vorlagen-Scan: " + parts.join(" · ") : "Vorlagen-Scan: unauffälliger Satzbau";
        inputScanEl.hidden = false;
      } else {
        inputScanEl.hidden = true;
        inputScanEl.textContent = "";
      }
    }

    if (!outputCheckEl || !checkPillsEl || !checkFindingsEl) return;
    if (busy || !outputEl.value.trim()) {
      outputCheckEl.hidden = true;
      checkPillsEl.replaceChildren();
      checkFindingsEl.replaceChildren();
      checkFindingsEl.hidden = true;
      if (refineBtn) refineBtn.hidden = true;
      return;
    }

    const res = coach.analyze(outputEl.value, {
      original: inputEl.value,
      sources,
      checkRhythm: varietyEl.checked,
      checkStyle: cleanEl.checked,
    });
    const styleCount = res.findings.filter((f) => f.category === "style").length;
    const copyCount = res.findings.filter((f) => f.category === "copy").length;
    const citeCount = res.findings.filter((f) => f.category === "citation").length;
    const fixableCount = res.findings.filter((f) => f.category !== "citation").length;

    const rhythmPill =
      res.rhythm.status === "short"
        ? makePill("Satzrhythmus: zu kurz", "neutral")
        : res.rhythm.status === "good"
        ? makePill("Satzrhythmus: abwechslungsreich (" + res.rhythm.minWords + "–" + res.rhythm.maxWords + " W.)", "ok")
        : makePill("Satzrhythmus: gleichförmig", "warn");
    const stylePill =
      styleCount === 0
        ? makePill("Stil & Floskeln: sauber", "ok")
        : makePill("Stil & Floskeln: " + styleCount + " Auffälligkeit" + (styleCount === 1 ? "" : "en"), "warn");
    const copyPill =
      copyCount === 0
        ? makePill("Vorlagen-Abstand: eigenständig", "ok")
        : makePill("Vorlagen-Abstand: noch nah an Vorlage", "warn");
    const citePill =
      citeCount === 0
        ? makePill("Quellenbelege: unauffällig", "ok")
        : makePill("Quellenbelege: " + citeCount + " Angabe" + (citeCount === 1 ? "" : "n") + " prüfen", "warn");

    checkPillsEl.replaceChildren(rhythmPill, stylePill, copyPill, citePill);

    const shown = res.findings.slice(0, 5);
    if (shown.length) {
      checkFindingsEl.replaceChildren(
        ...shown.map((f) => {
          const li = document.createElement("li");
          const q = document.createElement("q");
          q.textContent = f.quote;
          li.append(q, " " + f.hint);
          return li;
        })
      );
      checkFindingsEl.hidden = false;
    } else {
      checkFindingsEl.replaceChildren();
      checkFindingsEl.hidden = true;
    }

    if (refineBtn) {
      refineBtn.textContent = fixableCount > 0 ? "Auffällige Stellen nachbessern" : "Nochmals sprachlich schärfen";
      refineBtn.hidden = false;
    }
    outputCheckEl.hidden = false;
  }

  let diagTimer = 0;
  function scheduleDiagnostics() {
    window.clearTimeout(diagTimer);
    diagTimer = window.setTimeout(updateDiagnostics, 220);
  }

  function showResult(text) {
    outputEl.value = text;
    copyBtn.disabled = !text.trim();
    updateStats();
    if (!busy) updateDiagnostics();
  }

  async function runAi(source, options) {
    saveAiSettings();
    setBusy(true);
    showResult("");
    copyBtn.disabled = true;
    updateDiagnostics();
    try {
      const { text, warning, steps } = await window.AIBackend.humanize(source, options, getAiConfig(), {
        onStep: (step) => setStatus(STEP_TEXT[step], false, true),
        onDelta: (partial) => {
          outputEl.value = partial;
          outputEl.scrollTop = outputEl.scrollHeight;
          updateStats();
        },
      });
      showResult(text);
      if (warning) setStatus("Nur Schritt " + (steps || 1) + " hat geklappt, du siehst den letzten Stand. Grund: " + warning, true, true);
      else setStatus("Fertig (" + (steps || 2) + " Durchgänge).");
    } catch (err) {
      const partial = outputEl.value.trim();
      copyBtn.disabled = !partial;
      setStatus((err.message || "KI-Anfrage fehlgeschlagen.") + (partial ? " Teilergebnis bleibt stehen." : ""), true, true);
    } finally {
      setBusy(false);
      updateDiagnostics();
    }
  }

  async function onRefine() {
    if (busy || document.body.classList.contains("mode-coach")) return;
    const draft = outputEl.value;
    if (!draft.trim()) return;
    if (!getAiConfig().apiKey) {
      setStatus("Bitte zuerst unten deinen API-Key eingeben.", true);
      aiKeyEl.focus();
      return;
    }
    saveAiSettings();
    setBusy(true);
    updateDiagnostics();
    setStatus("Ausgewählte Stellen werden gezielt nachgebessert ...", false, true);
    const previous = draft;
    try {
      const { text } = await window.AIBackend.refine(draft, inputEl.value, getOptions(), getAiConfig(), {
        onDelta: (partial) => {
          outputEl.value = partial;
          outputEl.scrollTop = outputEl.scrollHeight;
          updateStats();
        },
      });
      showResult(text);
      setStatus("Nachgebessert.");
    } catch (err) {
      if (!outputEl.value.trim()) outputEl.value = previous;
      copyBtn.disabled = !outputEl.value.trim();
      setStatus(err.message || "Nachbessern fehlgeschlagen.", true, true);
    } finally {
      setBusy(false);
      updateDiagnostics();
    }
  }

  function onToCoach() {
    if (busy) return;
    if (!inputEl.value.trim() && outputEl.value.trim()) {
      inputEl.value = outputEl.value.trim();
      updateStats();
      updateDiagnostics();
    }
    const coachRadio = document.getElementById("mode-coach");
    const coachStart = document.getElementById("coach-start");
    if (coachRadio) {
      coachRadio.checked = true;
      coachRadio.dispatchEvent(new Event("change"));
    }
    if (coachStart && inputEl.value.trim()) {
      coachStart.click();
    }
  }

  async function onHumanize() {
    if (busy || document.body.classList.contains("mode-coach")) return;
    const source = inputEl.value;
    if (!source.trim()) {
      showResult("");
      setStatus("Bitte zuerst einen Text eingeben.", true);
      inputEl.focus();
      return;
    }
    if (!getAiConfig().apiKey) {
      setStatus("Bitte zuerst unten deinen API-Key eingeben.", true);
      aiKeyEl.focus();
      return;
    }
    await runAi(source, getOptions());
  }

  async function onCopy() {
    const text = outputEl.value;
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Kopiert.");
    } catch {
      // Fallback
      const wasReadOnly = outputEl.readOnly;
      outputEl.readOnly = false;
      outputEl.select();
      outputEl.setSelectionRange(0, text.length);
      let ok = false;
      try { ok = document.execCommand("copy"); } catch { ok = false; }
      outputEl.readOnly = wasReadOnly;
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
    updateDiagnostics();
    inputEl.focus();
  }

  function onExample() {
    inputEl.value = EXAMPLE_TEXT;
    updateStats();
    updateDiagnostics();
    setStatus("");
    inputEl.focus();
  }

  // Wire up
  inputEl.addEventListener("input", () => { updateStats(); scheduleDiagnostics(); });
  outputEl.addEventListener("input", () => {
    copyBtn.disabled = !outputEl.value.trim();
    updateStats();
    scheduleDiagnostics();
  });
  if (sourcesEl) sourcesEl.addEventListener("input", scheduleDiagnostics);
  varietyEl.addEventListener("change", updateDiagnostics);
  cleanEl.addEventListener("change", updateDiagnostics);
  humanizeBtn.addEventListener("click", onHumanize);
  copyBtn.addEventListener("click", onCopy);
  clearBtn.addEventListener("click", onClear);
  exampleBtn.addEventListener("click", onExample);
  if (refineBtn) refineBtn.addEventListener("click", onRefine);
  if (toCoachBtn) toCoachBtn.addEventListener("click", onToCoach);

  // Ctrl/Cmd + Enter to humanize
  inputEl.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      onHumanize();
    }
  });

  aiProviderEl.addEventListener("change", saveAiSettings);
  aiKeyEl.addEventListener("input", saveAiSettings);

  // Used by coach-ui.js
  window.AppShared = {
    aiActive: () => Boolean(aiKeyEl.value.trim()),
    currentAiConfig: () => {
      saveAiSettings();
      return getAiConfig();
    },
  };

  // Init
  loadAiSettings();
  updateStats();
  updateDiagnostics();
  copyBtn.disabled = true;
})();
