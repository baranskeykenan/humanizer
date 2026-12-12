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
  const aiKeyEl = document.getElementById("ai-key");
  const aiRememberEl = document.getElementById("ai-remember");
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
    const remembered = storageGet(localStorage, LS_KEY);
    aiRememberEl.checked = Boolean(remembered);
    aiKeyEl.value = remembered || storageGet(sessionStorage, LS_KEY);
  }

  function saveAiSettings() {
    storageSet(localStorage, LS_PROVIDER, aiProviderEl.value);
    const key = aiKeyEl.value.trim();
    storageSet(sessionStorage, LS_KEY, aiRememberEl.checked ? "" : key);
    storageSet(localStorage, LS_KEY, aiRememberEl.checked ? key : "");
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
  }

  function localStatus(source, result, options) {
    const normalize = (text) => text.replace(/\s+/g, " ").trim();
    if (normalize(source) === normalize(result)) {
      return "Nichts gefunden, was die einfachen Regeln verbessern können. Richtig umformulieren kann nur der KI-Modus.";
    }
    return options.lengthMode === "longer" ? "Fertig. Ausführlicher geht nur im KI-Modus." : "Fertig.";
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
          true,
          true
        );
        return;
      } finally {
        setBusy(false);
      }
      setStatus("Fertig.");
    } else {
      result = window.LocalRewriter.humanize(source, options);
      setStatus(localStatus(source, result, options), false, true);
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
  });

  // Init
  loadAiSettings();
  aiEnabledEl.checked = storageGet(localStorage, "hz.ai") === "1";
  onAiToggle();
  setStrengthLabel();
  updateStats();
  copyBtn.disabled = true;
})();
