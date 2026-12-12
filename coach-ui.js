// Screen for the mode "Selbst schreiben". Own text is stored on this device only.
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const { WritingCoach, AIBackend, AppShared } = window;
  const LS_MODE = "hz.mode";
  const LS_COACH = "hz.coach";

  let blocks = []; // { original, heading, own }
  let current = 0; // index in blocks, never a heading
  let sources = ""; // pasted source texts, only for the local copy check
  let notes = {}; // feedback per block index, not stored
  let session = 0; // answers from an earlier session are ignored
  let loading = false;
  let liveTimer = 0;

  const steps = () => blocks.flatMap((block, index) => (block.heading ? [] : [index]));
  const isWritten = (block) => Boolean((block.own || "").trim());
  const countParagraphs = (count, plural) => count + (count === 1 ? " Absatz" : " " + plural);

  function setStatus(message, isError) {
    $("coach-status").textContent = message;
    $("coach-status").classList.toggle("error", Boolean(isError));
  }

  // ---- Storage ----
  function save() {
    try {
      if (blocks.length) localStorage.setItem(LS_COACH, JSON.stringify({ blocks, current, sources }));
      else localStorage.removeItem(LS_COACH);
    } catch {
      setStatus("Dein Text kann hier nicht gespeichert werden. Kopiere ihn, bevor du die Seite schließt.", true);
    }
  }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_COACH));
      if (!saved || !Array.isArray(saved.blocks)) return;
      blocks = saved.blocks
        .filter((block) => block && typeof block.original === "string")
        .map(({ original, heading, own }) => ({ original, heading: Boolean(heading), own: typeof own === "string" ? own : "" }));
      sources = typeof saved.sources === "string" ? saved.sources : "";
      current = steps().includes(saved.current) ? saved.current : steps()[0] || 0;
    } catch {
      blocks = []; // storage unavailable or entry unreadable: start empty
    }
  }

  // ---- Rendering ----
  function listItem(...content) {
    const item = document.createElement("li");
    item.append(...content);
    return item;
  }

  function renderNotes() {
    const { findings = [], ai = "" } = notes[current] || {};
    $("coach-findings").replaceChildren(...findings.map(({ quote, hint }) => {
      const mark = document.createElement("q");
      mark.textContent = quote;
      return listItem(mark, " " + hint);
    }));
    $("coach-ai").textContent = ai;
    $("coach-feedback").hidden = !findings.length && !ai;
  }

  function renderButtons() {
    const list = steps();
    const position = list.indexOf(current);
    $("coach-prev").disabled = position <= 0;
    $("coach-next").disabled = position >= list.length - 1;
    $("coach-ask").disabled = loading;
    $("coach-check").disabled = loading;
    $("coach-ask").hidden = !AppShared.aiActive();
    $("coach-proof").disabled = !blocks.some(isWritten);
    $("coach-reset").disabled = !blocks.length;
    $("coach-copy").disabled = !blocks.some(isWritten);
  }

  function render() {
    const list = steps();
    $("coach-empty").hidden = list.length > 0;
    $("coach-work").hidden = !list.length;
    renderButtons();
    if (!list.length) return;
    const { original, own } = blocks[current];
    $("coach-position").textContent = "Absatz " + (list.indexOf(current) + 1) + " von " + list.length;
    $("coach-original").textContent = original;
    $("coach-source").open = true;
    $("coach-questions").replaceChildren(...WritingCoach.questions(original).map((question) => listItem(question)));
    $("coach-own").value = own;
    $("coach-sources").value = sources;
    renderNotes();
  }

  // ---- Actions ----
  function replaceBlocks(next) {
    window.clearTimeout(liveTimer);
    blocks = next;
    current = steps()[0] || 0;
    notes = {};
    session += 1;
    setStatus("");
    save();
    render();
  }

  function onStart() {
    const source = $("input-text").value;
    if (!source.trim()) {
      setStatus("Füge zuerst deinen Text oder Stichpunkte als Original ein.", true);
      $("input-text").focus();
      return;
    }
    // Own text stays with its paragraph when the source is split again.
    const written = new Map(blocks.filter(isWritten).map((block) => [block.original, block.own]));
    const fresh = WritingCoach.splitBlocks(source)
      .map((block) => ({ ...block, own: (!block.heading && written.get(block.original)) || "" }));
    const kept = new Set(fresh.filter(isWritten).map((block) => block.original));
    const lost = [...written.keys()].filter((original) => !kept.has(original)).length;
    const question = "Der Ausgangstext hat sich geändert. Was du zu " + countParagraphs(lost, "Absätzen") + " geschrieben hast, geht dabei verloren. Trotzdem neu aufteilen?";
    if (lost && !window.confirm(question)) return;
    replaceBlocks(fresh);
    $("coach-work").scrollIntoView({ block: "nearest" });
  }

  function onReset() {
    if (blocks.some(isWritten) && !window.confirm("Deinen geschriebenen Text wirklich löschen?")) return;
    sources = "";
    replaceBlocks([]);
  }

  function move(offset) {
    window.clearTimeout(liveTimer);
    const list = steps();
    const target = list[list.indexOf(current) + offset];
    if (target === undefined) return;
    current = target;
    setStatus("");
    save();
    render();
  }

  // The answer belongs to the paragraph it was asked for, even if the writer moves on meanwhile.
  async function askAi(system, message, done) {
    const index = current;
    const startedIn = session;
    const isOpen = () => startedIn === session && index === current;
    const show = (text) => {
      if (startedIn !== session) return;
      notes = { ...notes, [index]: { ...notes[index], ai: text } };
      if (isOpen()) renderNotes();
    };
    loading = true;
    show("");
    renderButtons();
    setStatus("KI liest ...");
    try {
      show(await AIBackend.ask(system, message, AppShared.currentAiConfig(), { onDelta: show }));
      if (isOpen()) setStatus(done);
    } catch (err) {
      if (isOpen()) setStatus(err.message || "KI-Anfrage fehlgeschlagen.", true);
      else show("KI-Anfrage fehlgeschlagen. Bitte noch einmal versuchen.");
    } finally {
      loading = false;
      renderButtons();
    }
  }

  function onAsk() {
    askAi(WritingCoach.QUESTIONS_PROMPT, AIBackend.tagged("text", blocks[current].original), "Fragen stehen im Feld Rückmeldung.");
  }

  function onCheck() {
    const { original, own } = blocks[current];
    if (!own.trim()) {
      setStatus("Schreib zuerst ein paar Sätze oder Stichpunkte.", true);
      $("coach-own").focus();
      return;
    }
    const findings = WritingCoach.check(own, original, sources);
    notes = { ...notes, [current]: { findings, ai: "" } };
    renderNotes();
    if (!AppShared.aiActive()) {
      setStatus(findings.length ? "Schau dir die Stellen oben an." : "Keine auffälligen Stellen gefunden. Den Inhalt prüft erst die KI, dafür braucht es den API-Key.");
      return;
    }
    const message = AIBackend.tagged("text", original) + "\n\n" + AIBackend.tagged("eigener_text", own);
    askAi(WritingCoach.FEEDBACK_PROMPT, message, "Rückmeldung ist da.");
  }

  async function onCopy() {
    const { text, missing } = WritingCoach.assemble(blocks);
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Kopiert." + (missing ? " Noch ohne deinen Text: " + countParagraphs(missing, "Absätze") + "." : ""));
    } catch {
      setStatus("Kopieren nicht möglich. Dein Browser blockiert die Zwischenablage.", true);
    }
  }

  function scheduleLiveCheck() {
    window.clearTimeout(liveTimer);
    liveTimer = window.setTimeout(() => {
      const block = blocks[current];
      if (!block || block.heading) return;
      const own = (block.own || "").trim();
      const wordCount = own ? own.split(/\s+/).length : 0;
      const prevAi = (notes[current] && notes[current].ai) || "";
      const findings = wordCount >= 8 ? WritingCoach.check(own, block.original, sources) : [];
      notes = { ...notes, [current]: { findings, ai: prevAi } };
      renderNotes();
    }, 300);
  }

  function onProof() {
    if (!blocks.some(isWritten)) return;
    const text = WritingCoach.exportProof(blocks, sources);
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "arbeitsnachweis.txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("Arbeitsnachweis heruntergeladen.");
  }

  function onWrite(event) {
    blocks = blocks.map((block, index) => (index === current ? { ...block, own: event.target.value } : block));
    save();
    renderButtons();
    scheduleLiveCheck();
  }

  function onSources(event) {
    sources = event.target.value;
    save();
    scheduleLiveCheck();
  }

  // ---- Mode switch ----
  function setMode(mode) {
    const coach = mode === "coach";
    document.body.classList.toggle("mode-coach", coach);
    $("mode-coach").checked = coach;
    $("mode-rewrite").checked = !coach;
    try { localStorage.setItem(LS_MODE, mode); } catch { /* storage unavailable */ }
  }

  $("mode-rewrite").addEventListener("change", () => setMode("rewrite"));
  $("mode-coach").addEventListener("change", () => setMode("coach"));
  $("coach-start").addEventListener("click", onStart);
  $("coach-reset").addEventListener("click", onReset);
  $("coach-prev").addEventListener("click", () => move(-1));
  $("coach-next").addEventListener("click", () => move(1));
  $("coach-ask").addEventListener("click", onAsk);
  $("coach-check").addEventListener("click", onCheck);
  $("coach-proof").addEventListener("click", onProof);
  $("coach-copy").addEventListener("click", onCopy);
  $("coach-own").addEventListener("input", onWrite);
  $("coach-sources").addEventListener("input", onSources);
  $("ai-key").addEventListener("input", renderButtons);

  let savedMode = null;
  try { savedMode = localStorage.getItem(LS_MODE); } catch { /* storage unavailable */ }
  load();
  $("coach-sources").value = sources;
  setMode(savedMode === "coach" ? "coach" : "rewrite");
  render();
})();
