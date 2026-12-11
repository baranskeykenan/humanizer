(() => {
  "use strict";

  const ANTHROPIC_MAX_TOKENS = 32000;

  // Models are tried in order until the key has access to one.
  const PROVIDERS = {
    anthropic: {
      label: "Anthropic (Claude)",
      url: "https://api.anthropic.com/v1/messages",
      models: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"],
    },
    openai: {
      label: "OpenAI",
      url: "https://api.openai.com/v1/chat/completions",
      models: ["gpt-6.2-sol", "gpt-6-luna"],
    },
    gemini: {
      label: "Google Gemini",
      url: "https://generativelanguage.googleapis.com/v1beta/models/",
      models: ["gemini-3.8-flash", "gemini-flash-latest", "gemini-3.5-flash-lite"],
    },
  };

  const TONE_TEXT = {
    neutral: "neutral und sachlich",
    locker: "locker und umgangssprachlich, aber nicht albern",
    freundlich: "freundlich und zugewandt",
    professionell: "professionell und klar",
    direkt: "direkt und knapp",
  };
  const STRENGTH_TEXT = {
    1: "Ändere sanft: nur steife Stellen glätten, Struktur weitgehend lassen.",
    2: "Ändere mittel stark: Satzbau und Wortwahl spürbar natürlicher machen.",
    3: "Ändere stark: Sätze neu formulieren, Rhythmus deutlich variieren.",
  };
  const LENGTH_TEXT = {
    shorter: "Der Text darf etwas kürzer werden.",
    same: "Halte die Länge ungefähr gleich.",
    longer: "Der Text darf etwas ausführlicher werden.",
  };

  function buildSystemPrompt(o) {
    const rules = [
      "Du bist ein Lektor. Du überarbeitest den Text des Nutzers so, dass er natürlich und wie von einem Menschen geschrieben klingt.",
      "Schreibe in derselben Sprache wie der Originaltext.",
      "Ton: " + (TONE_TEXT[o.tone] || TONE_TEXT.neutral) + ".",
      STRENGTH_TEXT[o.strength] || STRENGTH_TEXT[2],
      LENGTH_TEXT[o.lengthMode] || LENGTH_TEXT.same,
      "Erfinde keine Fakten, Zahlen, Zitate oder Quellen. Entferne oder verändere keine vorhandenen Quellenangaben, Zahlen, Namen oder Fachbegriffe.",
      "Behalte Absätze und Überschriften bei.",
    ];
    if (o.keepMeaning) rules.push("Die Bedeutung jeder Aussage muss exakt erhalten bleiben.");
    if (o.variety) rules.push("Variiere Satzlängen und Satzanfänge, vermeide gleichförmigen Rhythmus.");
    if (o.doClean) rules.push("Vermeide typische Floskeln und Füllphrasen wie 'in der heutigen Zeit', 'es ist wichtig zu beachten', 'zusammenfassend lässt sich sagen'.");
    rules.push("Gib ausschließlich den überarbeiteten Text zurück, ohne Einleitung, Erklärung oder Anführungszeichen.");
    return rules.join("\n");
  }

  // HTTP error before any text arrived. keyRejected: another model would not help.
  class ApiError extends Error {
    constructor(message, status, keyRejected) {
      super(message);
      this.status = status;
      this.keyRejected = keyRejected;
    }
  }

  async function readError(res) {
    let error = {};
    try {
      const data = await res.json();
      error = (data && data.error) || {};
    } catch { /* body not JSON */ }
    const detail = error.message || error.type || "";
    // Gemini answers 400 instead of 401 for an invalid key.
    const invalidGeminiKey = (error.details || []).some((d) => d.reason === "API_KEY_INVALID");
    if (res.status === 401 || invalidGeminiKey) {
      return new ApiError("API-Key wurde abgelehnt. Bitte Key und Anbieter prüfen.", res.status, true);
    }
    const prefix = res.status === 429 ? "Limit oder Guthaben erreicht (429)" : "Fehler " + res.status;
    return new ApiError(prefix + (detail ? ": " + detail : "."), res.status, false);
  }

  const TRUNCATED = "Der Text war zu lang, das Ergebnis ist abgeschnitten. Bitte in kleineren Teilen einfügen.";
  const REFUSED = "Die KI hat diesen Text abgelehnt.";

  // Reads a server-sent-events body and calls onData with each "data:" payload.
  async function readSSE(res, onData) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const raw of lines) {
        const line = raw.trim();
        if (line.startsWith("data:")) onData(line.slice(5).trim());
      }
    }
    const rest = buffer.trim();
    if (rest.startsWith("data:")) onData(rest.slice(5).trim());
  }

  async function callAnthropic(cfg, system, text, onDelta, signal) {
    const res = await fetch(PROVIDERS.anthropic.url, {
      method: "POST",
      signal,
      headers: {
        "content-type": "application/json",
        "x-api-key": cfg.apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: ANTHROPIC_MAX_TOKENS,
        output_config: { effort: "low" },
        stream: true,
        system,
        messages: [{ role: "user", content: text }],
      }),
    });
    if (!res.ok) throw await readError(res);
    let full = "";
    await readSSE(res, (payload) => {
      const evt = JSON.parse(payload);
      if (evt.type === "error") {
        throw new Error((evt.error && evt.error.message) || "Stream-Fehler der API.");
      }
      if (evt.type === "content_block_delta" && evt.delta && evt.delta.type === "text_delta") {
        full += evt.delta.text;
        onDelta(full);
      }
      if (evt.type === "message_delta" && evt.delta) {
        if (evt.delta.stop_reason === "refusal") throw new Error(REFUSED);
        if (evt.delta.stop_reason === "max_tokens") throw new Error(TRUNCATED);
      }
    });
    return full.trim();
  }

  async function callOpenAI(cfg, system, text, onDelta, signal) {
    const res = await fetch(PROVIDERS.openai.url, {
      method: "POST",
      signal,
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + cfg.apiKey,
      },
      body: JSON.stringify({
        model: cfg.model,
        stream: true,
        messages: [
          { role: "system", content: system },
          { role: "user", content: text },
        ],
      }),
    });
    if (!res.ok) throw await readError(res);
    let full = "";
    await readSSE(res, (payload) => {
      if (payload === "[DONE]") return;
      const chunk = JSON.parse(payload);
      if (chunk.error) throw new Error(chunk.error.message || "Stream-Fehler der API.");
      const delta = chunk.choices && chunk.choices[0] && chunk.choices[0].delta;
      if (delta && delta.content) {
        full += delta.content;
        onDelta(full);
      }
      const reason = chunk.choices && chunk.choices[0] && chunk.choices[0].finish_reason;
      if (reason === "length") throw new Error(TRUNCATED);
      if (reason === "content_filter") throw new Error(REFUSED);
    });
    return full.trim();
  }

  async function callGemini(cfg, system, text, onDelta, signal) {
    const url =
      PROVIDERS.gemini.url + encodeURIComponent(cfg.model) +
      ":streamGenerateContent?alt=sse";
    const res = await fetch(url, {
      method: "POST",
      signal,
      headers: { "content-type": "application/json", "x-goog-api-key": cfg.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text }] }],
      }),
    });
    if (!res.ok) throw await readError(res);
    let full = "";
    await readSSE(res, (payload) => {
      const chunk = JSON.parse(payload);
      if (chunk.error) throw new Error(chunk.error.message || "Stream-Fehler der API.");
      const cand = chunk.candidates && chunk.candidates[0];
      const parts = (cand && cand.content && cand.content.parts) || [];
      const piece = parts.map((p) => p.text || "").join("");
      if (piece) {
        full += piece;
        onDelta(full);
      }
      if (cand && cand.finishReason === "MAX_TOKENS") throw new Error(TRUNCATED);
      if ((cand && cand.finishReason === "SAFETY") || (chunk.promptFeedback && chunk.promptFeedback.blockReason)) {
        throw new Error(REFUSED);
      }
    });
    return full.trim();
  }

  const CALLERS = { anthropic: callAnthropic, openai: callOpenAI, gemini: callGemini };

  async function callFirstAvailableModel(cfg, system, text, onDelta, signal) {
    const call = CALLERS[cfg.provider];
    const errors = [];
    for (const model of PROVIDERS[cfg.provider].models) {
      try {
        return await call({ ...cfg, model }, system, text, onDelta, signal);
      } catch (err) {
        if (!(err instanceof ApiError) || err.keyRejected) throw err;
        errors.push(err);
      }
    }
    // "Model not found" says less than any other reason, so prefer the other one.
    const useful = errors.find((err) => err.status !== 404);
    throw useful || new Error("Mit diesem Key ist kein passendes Modell verfügbar.");
  }

  // onDelta(fullTextSoFar) is called for every streamed piece.
  async function humanize(text, options, cfg, onDelta, signal) {
    if (!cfg.apiKey) throw new Error("Bitte API-Key eintragen.");
    if (!CALLERS[cfg.provider]) throw new Error("Unbekannter Anbieter.");
    let result;
    try {
      result = await callFirstAvailableModel(cfg, buildSystemPrompt(options), text, onDelta || (() => {}), signal);
    } catch (err) {
      if (err instanceof TypeError) {
        throw new Error("Keine Verbindung zur API (Netzwerk oder Browser-Sperre).");
      }
      throw err;
    }
    if (!result) throw new Error("Die API hat keinen Text zurückgegeben.");
    return result;
  }

  window.AIBackend = { PROVIDERS, humanize };
})();
