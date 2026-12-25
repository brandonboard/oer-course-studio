// AI providers for OER Course Studio. Each user brings their own key, which is
// stored only in their browser and sent only to the provider they choose.
// Every provider is asked for JSON and returns { data, modelUsed }.
(function (global) {
  const PROVIDER_KEY = "iai_ai_provider";
  const keyStorage = (id) => (id === "gemini" ? "iai_gemini_api_key" : "iai_ai_key_" + id);
  const modelStorage = (id) => "iai_ai_model_" + id;

  const get = (k) => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
  const set = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} };

  const cleanKey = (k) => String(k || "").trim().replace(/[^A-Za-z0-9_.:\-]/g, "");

  // Pull the JSON object out of a reply that may be wrapped in a code fence or prose.
  // LaTeX commands whose first letter makes a valid JSON escape (\frac → form feed + "rac", \times → tab…):
  // keep their backslash. Only whole command names, so ordinary escaped newlines and tabs are left alone.
  // A run of backslashes before the command: an odd run means the last one would be read as an escape,
  // so it gets one more (a correctly written "\\\\frac" is left as it is).
  const LATEX_ESCAPES = /(\\+)(?=(?:frac|forall|flat|beta|bar|begin|binom|bmatrix|boxed|big|bigg|bullet|because|bot|times|theta|tan|tau|text|textbf|textit|textrm|tfrac|tilde|to|top|triangle|therefore|neq|nu|nabla|newline|neg|not|notin|right|rightarrow|rightleftharpoons|rho|rangle|rm|rfloor|rceil|rbrace|rvert)(?![A-Za-z]))/g;
  function parseJsonReply(text) {
    const t = String(text || "").trim().replace(LATEX_ESCAPES, (run) => (run.length % 2 ? run + "\\" : run));
    try { return JSON.parse(t); } catch (e) {}
    const fenced = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) { try { return JSON.parse(fenced[1]); } catch (e) {} }
    const first = t.search(/[\[{]/);
    const last = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
    if (first >= 0 && last > first) { try { return JSON.parse(t.slice(first, last + 1)); } catch (e) {} }
    // Math written as LaTeX (\sqrt, \frac, \cdot) leaves backslashes JSON doesn't allow: double any
    // backslash that doesn't start a valid escape, and try once more.
    const body = first >= 0 && last > first ? t.slice(first, last + 1) : t;
    // Read escapes left to right, so a correctly doubled "\\\\(" stays as it is and a lone "\\(" is doubled.
    const repaired = body.replace(/\\(u[0-9a-fA-F]{4}|[\s\S])/g, (m, c) => (c.length === 5 || '"\\/bfnrt'.includes(c) ? m : "\\\\" + c));
    if (repaired !== body) { try { return JSON.parse(repaired); } catch (e) {} }
    const err = new Error("The AI reply wasn't valid JSON; it was probably cut off partway.");
    err.badJson = true;
    throw err;
  }

  async function errorText(res) {
    const raw = await res.text().catch(() => "");
    let msg = "HTTP " + res.status;
    try {
      const j = JSON.parse(raw);
      const m = j?.error?.message || j?.message || (typeof j?.error === "string" ? j.error : "");
      if (m) msg += " (" + m + ")";
    } catch (e) {}
    return msg;
  }

  // fetch with a time limit and an optional cancel signal; turns a browser block (CORS / network)
  // into a plain-language error. ctl: { signal, timeoutMs }.
  // Long JSON replies (a module's questions, a course map) can take a couple of minutes on a busy provider.
  const DEFAULT_TIMEOUT_MS = 180000;
  // Pacing for free-tier keys: requests start at least gapMs apart across the page (about 10 a minute at
  // first, under Gemini's free per-minute limit). A rate-limit reply widens the gap; a run of successes
  // narrows it back toward the start value. Paid keys start with no gap but still slow down after a 429.
  const PACE_FREE_MS = 6000;
  const pacer = { gapMs: 0, baseMs: 0, next: 0, okRun: 0 };
  function setPaceBase(ms) {
    pacer.baseMs = ms;
    pacer.gapMs = Math.max(ms, Math.min(pacer.gapMs, 20000));
  }
  async function paceWait(signal, onWait) {
    const now = Date.now();
    const at = Math.max(now, pacer.next);
    pacer.next = at + pacer.gapMs;
    if (at - now > 250) {
      if (onWait) onWait(at - now);
      await new Promise((resolve, reject) => {
        const t = setTimeout(resolve, at - now);
        if (signal) signal.addEventListener("abort", () => { clearTimeout(t); const e = new Error("Cancelled."); e.cancelled = true; reject(e); }, { once: true });
      });
      if (onWait) onWait(0);
    }
  }
  function paceAfter(status) {
    if (status === 429) {
      pacer.okRun = 0;
      pacer.gapMs = Math.min(20000, Math.max(pacer.gapMs * 1.5, pacer.baseMs, 4000) + 2000);
      pacer.next = Math.max(pacer.next, Date.now() + pacer.gapMs);
    } else if (status >= 200 && status < 300) {
      pacer.okRun += 1;
      if (pacer.okRun >= 8 && pacer.gapMs > pacer.baseMs) { pacer.gapMs = Math.max(pacer.baseMs, Math.round(pacer.gapMs * 0.85)); pacer.okRun = 0; }
    }
  }

  async function reach(providerLabel, url, opts, ctl = {}) {
    if (ctl.paced) await paceWait(ctl.signal, ctl.onWait);
    const ac = new AbortController();
    let why = "";
    const timeoutMs = ctl.timeoutMs || (global.AiProviders && global.AiProviders.timeoutMs) || DEFAULT_TIMEOUT_MS;
    const timer = setTimeout(() => { why = "timeout"; ac.abort(); }, timeoutMs);
    const onCancel = () => { why = "cancel"; ac.abort(); };
    if (ctl.signal) { if (ctl.signal.aborted) onCancel(); else ctl.signal.addEventListener("abort", onCancel, { once: true }); }
    try {
      const res = await fetch(url, { ...opts, signal: ac.signal });
      // Read the body inside the time limit too (a reply can stall midway).
      const text = await res.text();
      // A day's quota used up isn't helped by slowing down, so only per-minute limits widen the gap.
      if (ctl.paced) paceAfter(res.status === 429 && /PerDay|per day|daily/i.test(text) ? 0 : res.status);
      return {
        ok: res.ok, status: res.status, headers: res.headers,
        text: async () => text,
        json: async () => JSON.parse(text)
      };
    } catch (e) {
      if (why === "cancel") { const err = new Error("Cancelled."); err.cancelled = true; throw err; }
      if (why === "timeout") {
        const err = new Error(providerLabel + " didn't reply within " + Math.round(timeoutMs / 1000) + " s.");
        err.timedOut = true;
        throw err;
      }
      const err = new Error(
        "Your browser couldn't reach " + providerLabel + ". This usually means the provider doesn't accept requests from web pages, or you're offline."
      );
      err.blocked = true;
      throw err;
    } finally {
      clearTimeout(timer);
      if (ctl.signal) ctl.signal.removeEventListener("abort", onCancel);
    }
  }

  // A paced wait shows as an ordinary short wait ("Still working… (about N s)"), then clears when sent.
  const paceNotice = (opts) => (ms) => {
    if (!opts.onRetry) return;
    opts.onRetry(ms > 0 ? { waitSec: Math.round(ms / 1000), until: Date.now() + ms, reason: "paced" } : { waitSec: 0, reason: "sent" });
  };
  const JSON_SYSTEM = "You are a curriculum assistant. Reply with only valid JSON that matches the requested shape. No prose, no code fences.";

  // ---- Gemini ----
  const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
  const geminiModelCache = new Map(); // key -> discovered model names (one lookup per session)
  // A wait the Cancel button can stop.
  const pause = (ms, signal) => new Promise((resolve, reject) => {
    if (signal && signal.aborted) { const e = new Error("Cancelled."); e.cancelled = true; reject(e); return; }
    const t = setTimeout(resolve, ms);
    if (signal) signal.addEventListener("abort", () => { clearTimeout(t); const e = new Error("Cancelled."); e.cancelled = true; reject(e); }, { once: true });
  });
  // A 429 that waiting won't fix: the day's (or the free tier's) quota for this model is used up.
  const isDailyQuota = (body) => /PerDay|per day|daily|limit: 0\b|free_tier.*limit: 0/i.test(String(body || ""));

  // How long the provider asks us to wait after "too many requests" (Gemini puts it in the error details).
  function retryDelaySec(res, body) {
    const header = parseFloat(res.headers && res.headers.get && res.headers.get("retry-after"));
    if (header > 0) return header;
    try {
      const det = (JSON.parse(body).error || {}).details || [];
      const info = det.find((d) => /RetryInfo/.test(d["@type"] || ""));
      const sec = info && parseFloat(String(info.retryDelay || "").replace("s", ""));
      if (sec > 0) return sec;
    } catch (e) {}
    return 0;
  }
  // ---- Out for the day, or out of credit: waiting a minute won't help, so the whole app says so ----
  // "daily": a free daily allowance is used up. "credit": a paid account has no credit left. "" otherwise.
  function limitKind(text) {
    const t = String(text || "");
    if (/insufficient_quota|insufficient credits|credit balance is too low|credits? (?:are |is )?(?:depleted|exhausted)|requires more credits/i.test(t)) return "credit";
    if (/free-models-per-day|PerDay|per[- ]day|daily limit/i.test(t)) return "daily";
    return "";
  }
  // The next midnight in Pacific time, when Google resets free daily limits.
  function nextPacificMidnight(now = Date.now()) {
    try {
      const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hourCycle: "h23", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(new Date(now)).map((x) => [x.type, Number(x.value)]));
      return now + (86400 - (p.hour * 3600 + p.minute * 60 + p.second)) * 1000;
    } catch (e) { return now + 12 * 3600 * 1000; }
  }
  const LIMIT_KEY = "iai_ai_limit_v1";
  const sameKey = (l) => l && l.provider === getProvider() && l.tail === String(getKey() || "").slice(-4) && l.model === getModel();
  function setLimit(kind, provider, key) {
    const l = { kind, provider, tail: String(key || "").slice(-4), model: getModel(provider), at: Date.now(), until: provider === "gemini" ? nextPacificMidnight() : Date.now() + 24 * 3600 * 1000 };
    set(LIMIT_KEY, JSON.stringify(l));
    quietUntil = Date.now() + 60000;
    global.dispatchEvent(new Event("oer-ai-limit"));
  }
  function clearLimit() {
    quietUntil = 0;
    if (!get(LIMIT_KEY)) return;
    set(LIMIT_KEY, "");
    global.dispatchEvent(new Event("oer-ai-limit"));
  }
  // For a minute after a limit, further requests fail at once instead of asking every model again.
  let quietUntil = 0;
  // The limit in force for the provider, key and model in use now, with words for it; null when there's none.
  function limit() {
    let l = null;
    try { l = JSON.parse(get(LIMIT_KEY) || "null"); } catch (e) {}
    if (!l || l.until < Date.now() || !sameKey(l)) return null;
    const name = l.provider === "gemini" ? "Google Gemini" : (PROVIDERS[l.provider] || {}).short || "AI";
    const at = new Date(l.until).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    const when = l.provider === "gemini" ? "It resets at midnight Pacific time (" + at + " your time)" : "It resets tomorrow";
    return l.kind === "credit"
      ? { ...l, title: "Your " + name + " account is out of credit", short: "your " + name + " account is out of credit", help: "Add credit on " + name + "'s website, or choose another AI provider in AI settings." }
      : { ...l, title: "Today's free " + name + " limit is used up", short: "today's free " + name + " limit is used up", help: when + ". To keep working now, choose another model or provider in AI settings, or use a paid key." };
  }
  function errorFromBody(prefix, status, body) {
    let msg = "HTTP " + status;
    try {
      const j = JSON.parse(body);
      const m = j?.error?.message || j?.message || (typeof j?.error === "string" ? j.error : "");
      if (m) msg += " (" + m.split("\n")[0].slice(0, 240) + ")";
    } catch (e) {}
    const err = new Error(prefix + msg);
    err.status = status;
    if (status === 429) err.rateLimited = true;
    err.limitKind = limitKind(body); // the short message may leave the reason out
    return err;
  }
  function truncatedError(where) {
    const err = new Error(where + ": the reply was cut off before it finished (too long).");
    err.truncated = true;
    return err;
  }

  // Gemini "thinks" before answering by default, which can make long JSON replies take minutes.
  // These tasks don't need it, so ask for little thinking; if a model rejects the setting, drop it.
  const geminiThinking = new Map(); // model -> index into THINKING_OPTIONS that it accepts
  const THINKING_OPTIONS = [{ thinkingLevel: "low" }, { thinkingBudget: 0 }, null];
  const isThinkingError = (body) => /thinking/i.test(String(body || ""));
  // A model that was just rate-limited (or out of today's quota) goes to the back of the line for a while,
  // so the next request doesn't spend a minute rediscovering the limit before switching.
  const geminiCooldown = new Map(); // model -> time (ms) until which it's tried last
  const coolDown = (m, sec) => geminiCooldown.set(m, Math.max(geminiCooldown.get(m) || 0, Date.now() + sec * 1000));
  const geminiOut = new Map(); // key|model -> when its used-up daily limit resets
  const cooling = (m) => (geminiCooldown.get(m) || 0) > Date.now();

  async function callGemini(key, prompt, model, opts = {}) {
    let discovered = geminiModelCache.get(key);
    if (!model && !discovered) {
      discovered = [];
      try {
        const r = await reach("Google Gemini", GEMINI_BASE, { headers: { "x-goog-api-key": key } }, { signal: opts.signal, timeoutMs: 15000 });
        if (r.ok) {
          const d = await r.json();
          discovered = (d.models || [])
            .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent") && /gemini/i.test(m.name) && !/embedding|imagen|veo|tts|audio|robotics|live|image|2\.0|2\.5/i.test(m.name))
            .map((m) => m.name.replace(/^models\//, ""));
          geminiModelCache.set(key, discovered);
        }
      } catch (e) { if (e.blocked) throw e; }
    }
    const ordered = model
      ? [model]
      : Array.from(new Set(["gemini-3.5-flash-lite", "gemini-3.8-flash", ...(discovered || []).filter((n) => /flash/i.test(n)), ...(discovered || [])])).slice(0, 4);
    // Models already out for the day aren't asked again until the limit resets (or the instructor checks again).
    const outToday = ordered.filter((m) => (geminiOut.get(key + "|" + m) || 0) > Date.now());
    const left = ordered.filter((m) => !outToday.includes(m));
    const candidates = [...left.filter((m) => !cooling(m)), ...left.filter(cooling)];
    const errors = [];
    const dailyOn = [...outToday]; // models whose limit for the day is used up
    let lastErr = null;
    for (let ci = 0; ci < candidates.length; ci++) {
      const m = candidates[ci];
      const another = ci < candidates.length - 1;
      for (let attempt = 0; attempt < 4; attempt++) {
        const tIdx = geminiThinking.get(m) || 0; // the thinking setting this request uses
        const res = await reach("Google Gemini", GEMINI_BASE + "/" + encodeURIComponent(m) + ":generateContent", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              maxOutputTokens: 32768,
              ...(THINKING_OPTIONS[tIdx] ? { thinkingConfig: THINKING_OPTIONS[tIdx] } : {})
            }
          })
        }, { signal: opts.signal, timeoutMs: opts.timeoutMs, paced: true, onWait: paceNotice(opts) }).catch((e) => {
          if (e.timedOut && attempt < 1) { if (opts.onRetry) opts.onRetry({ waitSec: 0, reason: "no reply", model: m, afterSec: Math.round((opts.timeoutMs || (global.AiProviders && global.AiProviders.timeoutMs) || DEFAULT_TIMEOUT_MS) / 1000) }); return null; }
          throw e;
        });
        if (!res) continue; // timed out: try once more
        if (res.ok) {
          const d = await res.json();
          const cand = d?.candidates?.[0];
          const text = (cand?.content?.parts || []).filter((p) => !p.thought && typeof p.text === "string").map((p) => p.text).join("");
          if (cand && cand.finishReason === "MAX_TOKENS") throw truncatedError(m);
          if (!text) {
            // Google answered but withheld the text: too close to published text (RECITATION), a safety filter, and so on.
            const reason = String((cand && cand.finishReason) || (d.promptFeedback && d.promptFeedback.blockReason) || "").toUpperCase();
            const e = new Error(m + ": empty response" + (reason ? " (" + reason + ")" : ""));
            e.withheld = reason && reason !== "STOP" ? reason : "EMPTY";
            throw e;
          }
          try { return { data: parseJsonReply(text), modelUsed: m }; }
          catch (e) { const bad = new Error(m + ": the reply wasn't valid JSON; it was probably cut off partway."); bad.badJson = true; throw bad; }
        }
        const body = await res.text().catch(() => "");
        lastErr = errorFromBody(m + ": ", res.status, body);
        // This model doesn't take that thinking setting: try the next form (or none), without using up an attempt.
        if (res.status === 400 && isThinkingError(body) && tIdx < THINKING_OPTIONS.length - 1) {
          // Step past the setting this request used (two requests rejected at once step only once).
          geminiThinking.set(m, Math.max(geminiThinking.get(m) || 0, tIdx + 1));
          attempt -= 1;
          continue;
        }
        if (res.status === 400 || res.status === 401 || res.status === 403) {
          // A backup model this key can't use doesn't hide that the main one is out for the day.
          if (dailyOn.length) { errors.push(lastErr.message); break; }
          throw lastErr;
        }
        if (res.status === 429 && (isDailyQuota(body) || retryDelaySec(res, body) > 900)) {
          lastErr.daily = true;
          dailyOn.push(m);
          geminiOut.set(key + "|" + m, nextPacificMidnight());
          if (another && opts.onRetry) opts.onRetry({ waitSec: 0, reason: "daily limit", model: m, next: candidates[ci + 1] });
          coolDown(m, 3600);
          errors.push(m + ": today's free-tier limit is used up");
          break; // waiting won't help; try the next model
        }
        // 429 (rate limit) and 503 (busy) get up to three waits; a 500 (server error) gets one.
        if (((res.status === 429 || res.status === 503) && attempt < 3) || (res.status === 500 && attempt < 1)) {
          // "Busy" usually clears in seconds to a minute: wait longer each time.
          const delay = Math.min(60, retryDelaySec(res, body) || (res.status === 429 ? 10 * (attempt + 1) : [5, 15, 30][attempt]));
          // Another model has its own limit: switch instead of sitting out a long wait.
          if (delay > 20 && another) {
            if (res.status === 429) coolDown(m, Math.max(120, delay * 2));
            if (opts.onRetry) opts.onRetry({ waitSec: 0, reason: "switching model", model: m, next: candidates[ci + 1] });
            errors.push(lastErr.message);
            break;
          }
          if (opts.onRetry) opts.onRetry({ waitSec: Math.round(delay), until: Date.now() + delay * 1000, reason: res.status === 429 ? "rate limit" : "busy", model: m, attempt: attempt + 2, of: 4 });
          await pause(delay * 1000, opts.signal);
          if (opts.onRetry) opts.onRetry({ waitSec: 0, reason: "retrying", model: m, attempt: attempt + 2, of: 4 });
          continue;
        }
        errors.push(lastErr.message);
        break;
      }
    }
    // One model out for the day and the rest busy or unavailable still means: today's limit is the problem.
    const allDaily = dailyOn.length > 0;
    const err = new Error(allDaily
      ? "Google Gemini's free daily limit is used up on " + (ordered.length === 1 ? "this model" : dailyOn.length === ordered.length ? "every model tried" : dailyOn.join(" and ") + ", and the other models tried didn't answer") + ". It resets at midnight Pacific time; meanwhile, choose another model or AI provider in AI settings."
      : errors.join(" | ") || "No Gemini model answered.");
    if (lastErr && lastErr.rateLimited) err.rateLimited = true;
    if (allDaily) err.daily = true;
    throw err;
  }

  // ---- Claude (Anthropic). Browser calls need the direct-access header. ----
  const ANTHROPIC = "https://api.anthropic.com/v1";
  const anthropicHeaders = (key) => ({
    "content-type": "application/json",
    "x-api-key": key,
    "anthropic-version": "2023-06-01",
    "anthropic-dangerous-direct-browser-access": "true"
  });
  async function pickAnthropicModel(key) {
    try {
      const r = await reach("Claude", ANTHROPIC + "/models?limit=50", { headers: anthropicHeaders(key) }, { timeoutMs: 15000 });
      if (r.ok) {
        const ids = ((await r.json()).data || []).map((m) => m.id); // newest first
        return ids.find((id) => /sonnet/i.test(id)) || ids.find((id) => /haiku/i.test(id)) || ids[0] || "";
      }
      if (r.status === 401 || r.status === 403) throw new Error("Claude: " + (await errorText(r)));
    } catch (e) { if (e.blocked || /^Claude:/.test(e.message)) throw e; }
    return "";
  }
  async function callAnthropic(key, prompt, model, opts = {}) {
    const chosen = model || (await pickAnthropicModel(key));
    const candidates = Array.from(new Set([chosen, "claude-sonnet-5-5", "claude-haiku-5-5"].filter(Boolean)));
    const errors = [];
    for (const m of candidates) {
      let res;
      for (let attempt = 0; attempt < 3; attempt++) {
        res = await reach("Claude", ANTHROPIC + "/messages", {
          method: "POST",
          headers: anthropicHeaders(key),
          body: JSON.stringify({ model: m, max_tokens: 16000, system: JSON_SYSTEM, messages: [{ role: "user", content: prompt }] })
        }, { signal: opts.signal, timeoutMs: opts.timeoutMs, paced: true, onWait: paceNotice(opts) }).catch((e) => {
          if (e.timedOut && attempt < 1) { if (opts.onRetry) opts.onRetry({ waitSec: 0, reason: "no reply", model: m, afterSec: Math.round((opts.timeoutMs || (global.AiProviders && global.AiProviders.timeoutMs) || DEFAULT_TIMEOUT_MS) / 1000) }); return null; }
          throw e;
        });
        if (!res) continue;
        if ((res.status === 429 || res.status === 529) && attempt < 2 && !limitKind(await res.text())) {
          const wait = Math.min(60, retryDelaySec(res, "") || 10 * (attempt + 1));
          if (opts.onRetry) opts.onRetry({ waitSec: Math.round(wait), reason: "rate limit", model: m });
          await pause(wait * 1000, opts.signal);
          continue;
        }
        break;
      }
      if (res.ok) {
        const d = await res.json();
        if (d.stop_reason === "max_tokens") throw truncatedError(m);
        const text = (d.content || []).filter((c) => c.type === "text").map((c) => c.text).join("");
        if (!text) throw new Error(m + ": empty response");
        return { data: parseJsonReply(text), modelUsed: m };
      }
      errors.push(m + ": " + (await errorText(res)));
      if (res.status !== 404 && res.status !== 400) break; // only fall through for a missing/unknown model
    }
    throw new Error(errors.join(" | "));
  }

  // ---- OpenAI-compatible chat (OpenAI, OpenRouter) ----
  async function callChat({ label, base, key, prompt, model, extraHeaders = {}, jsonMode = true, opts = {} }) {
    let res;
    for (let attempt = 0; attempt < 3; attempt++) {
    res = await reach(label, base + "/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key, ...extraHeaders },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: JSON_SYSTEM }, { role: "user", content: prompt }],
        ...(jsonMode ? { response_format: { type: "json_object" } } : {})
      })
    }, { signal: opts.signal, timeoutMs: opts.timeoutMs, paced: true, onWait: paceNotice(opts) }).catch((e) => {
      if (e.timedOut && attempt < 1) { if (opts.onRetry) opts.onRetry({ waitSec: 0, reason: "no reply", model }); return null; }
      throw e;
    });
    if (!res) continue;
      if (res.status === 429 && attempt < 2 && !limitKind(await res.text())) {
        const wait = Math.min(60, retryDelaySec(res, "") || 10 * (attempt + 1));
        if (opts.onRetry) opts.onRetry({ waitSec: Math.round(wait), reason: "rate limit", model });
        await pause(wait * 1000, opts.signal);
        continue;
      }
      break;
    }
    if (!res.ok) throw errorFromBody(model + ": ", res.status, await res.text().catch(() => ""));
    const d = await res.json();
    if (d?.choices?.[0]?.finish_reason === "length") throw truncatedError(model);
    const text = d?.choices?.[0]?.message?.content;
    if (!text) throw new Error(model + ": empty response");
    return { data: parseJsonReply(text), modelUsed: d.model || model };
  }

  const OPENAI = "https://api.openai.com/v1";
  async function pickOpenAiModel(key) {
    const r = await reach("OpenAI", OPENAI + "/models", { headers: { Authorization: "Bearer " + key } }, { timeoutMs: 15000 });
    if (!r.ok) throw new Error("OpenAI: " + (await errorText(r)));
    const models = ((await r.json()).data || [])
      .filter((m) => /^gpt-\d/i.test(m.id) && !/audio|realtime|image|transcribe|tts|search|instruct|codex|preview|\d{4}-\d{2}-\d{2}/i.test(m.id))
      .sort((a, b) => (b.created || 0) - (a.created || 0));
    const pick = models.find((m) => /mini/i.test(m.id)) || models[0];
    if (!pick) throw new Error("OpenAI: no chat model found for this key. Enter a model name in the settings.");
    return pick.id;
  }
  async function callOpenAi(key, prompt, model, opts = {}) {
    return callChat({ label: "OpenAI", base: OPENAI, key, prompt, model: model || (await pickOpenAiModel(key)), opts });
  }

  const OPENROUTER = "https://openrouter.ai/api/v1";
  async function callOpenRouter(key, prompt, model, opts = {}) {
    return callChat({
      opts,
      label: "OpenRouter",
      base: OPENROUTER,
      key,
      prompt,
      model: model || "openrouter/auto",
      jsonMode: false,
      extraHeaders: { "HTTP-Referer": location.origin, "X-Title": "OER Course Studio" }
    });
  }

  const PROVIDERS = {
    gemini: {
      id: "gemini",
      label: "Google Gemini (free tier, recommended)",
      short: "Gemini",
      keyUrl: "https://aistudio.google.com/apikey",
      keyPlaceholder: "AIza...",
      modelHint: "Leave blank to pick a current Flash model automatically.",
      note: "Recommended: has a free tier, no credit card needed. Sign in with a personal Google account; Waubonsee accounts can't create keys. On the free tier, Google may use your prompts to improve its products.",
      call: callGemini
    },
    anthropic: {
      id: "anthropic",
      label: "Claude (Anthropic)",
      short: "Claude",
      keyUrl: "https://console.anthropic.com/settings/keys",
      keyPlaceholder: "sk-ant-...",
      modelHint: "Leave blank to use the newest Sonnet model your key can access.",
      note: "Pay as you go, billed separately from a Claude.ai subscription.",
      call: callAnthropic
    },
    openai: {
      id: "openai",
      label: "OpenAI (ChatGPT models)",
      short: "OpenAI",
      keyUrl: "https://platform.openai.com/api-keys",
      keyPlaceholder: "sk-...",
      modelHint: "Leave blank to use the newest \"mini\" GPT model your key can access.",
      note: "Pay as you go, billed separately from a ChatGPT subscription. OpenAI may block requests from web pages; use Test key to check, and use OpenRouter if it's blocked.",
      call: callOpenAi
    },
    openrouter: {
      id: "openrouter",
      label: "OpenRouter (many models, one key)",
      short: "OpenRouter",
      keyUrl: "https://openrouter.ai/keys",
      keyPlaceholder: "sk-or-...",
      modelHint: "Leave blank for OpenRouter's automatic choice, or enter a model such as an OpenAI, Claude or Gemini model ID from openrouter.ai/models.",
      note: "One key reaches models from OpenAI, Anthropic, Google and others. Pay as you go; some models are free.",
      call: callOpenRouter
    }
  };
  const ORDER = ["gemini", "anthropic", "openai", "openrouter"];

  function getProvider() {
    const p = get(PROVIDER_KEY);
    return PROVIDERS[p] ? p : "gemini";
  }
  function getKey(id = getProvider()) { return get(keyStorage(id)); }
  function getModel(id = getProvider()) { return get(modelStorage(id)); }
  function save({ provider, key, model }) {
    if (!PROVIDERS[provider]) return;
    set(PROVIDER_KEY, provider);
    set(keyStorage(provider), cleanKey(key));
    set(modelStorage(provider), String(model || "").trim());
  }

  // At most this many AI requests run at once across the whole page; the rest wait their turn.
  // Sending many at once is what trips providers' "busy" and per-minute limits.
  const MAX_AT_ONCE = 2;
  let running = 0;
  const waiting = [];
  function takeSlot(signal) {
    if (running < MAX_AT_ONCE) { running += 1; return Promise.resolve(); }
    return new Promise((resolve, reject) => {
      const entry = { resolve, reject };
      waiting.push(entry);
      if (signal) signal.addEventListener("abort", () => {
        const i = waiting.indexOf(entry);
        if (i >= 0) { waiting.splice(i, 1); const e = new Error("Cancelled."); e.cancelled = true; reject(e); }
      }, { once: true });
    });
  }
  function freeSlot() {
    const next = waiting.shift();
    if (next) next.resolve(); // the slot passes straight to the next request
    else running = Math.max(0, running - 1);
  }

  // "My key is on a free tier": on by default for Gemini (most people use its free tier), off for others.
  const freeTierStorage = (provider) => "iai_ai_free_tier_" + provider;
  function isFreeTier(provider = getProvider()) {
    let v = null;
    try { v = localStorage.getItem(freeTierStorage(provider)); } catch (e) {}
    return v == null ? provider === "gemini" : v === "1";
  }
  function setFreeTier(provider, on) { try { localStorage.setItem(freeTierStorage(provider), on ? "1" : "0"); } catch (e) {} }

  async function callJson(prompt, { provider = getProvider(), key, model, onRetry, signal, timeoutMs, plain } = {}) {
    const p = PROVIDERS[provider] || PROVIDERS.gemini;
    setPaceBase(isFreeTier(p.id) ? (global.AiProviders && global.AiProviders.paceFreeMs != null ? global.AiProviders.paceFreeMs : PACE_FREE_MS) : 0);
    const k = cleanKey(key !== undefined ? key : getKey(p.id));
    if (!k) return null;
    const m = model !== undefined ? String(model || "").trim() : getModel(p.id);
    if (running >= MAX_AT_ONCE && onRetry) onRetry({ waitSec: 0, reason: "queued" });
    await takeSlot(signal);
    try {
      if (onRetry) onRetry({ waitSec: 0, reason: "sent" });
      // Math as LaTeX between \( and \): Canvas and the app typeset it (readable by screen readers). Backslashes
      // must be doubled inside JSON strings; parseJsonReply repairs replies that don't.
      const withMath = plain ? prompt : prompt + "\nWrite any math or chemical formula as LaTeX between \\( and \\), for example \\(x^{2}\\), \\(\\frac{3}{4}\\), \\(\\text{H}_2\\text{O}\\); inside JSON strings write each backslash twice (\"\\\\(x^{2}\\\\)\"). Ordinary numbers and units stay plain text. A typed answer a student enters (\"accepted\", \"answer\") is always plain text, like x^2 or 0.75.";
      const inUse = k === cleanKey(getKey()) && p.id === getProvider() && m === getModel(); // not a key being tested in settings
      const now = inUse && quietUntil > Date.now() && limit();
      if (now) throw Object.assign(new Error(now.title + "."), { daily: now.kind === "daily", limit: now.short });
      const out = await p.call(k, withMath, m, { onRetry, signal, timeoutMs });
      if (inUse) clearLimit(); // it answered, so there's no limit now
      return out;
    } catch (e) {
      if (e && !e.cancelled && !e.limit) {
        const kind = e.daily ? "daily" : e.limitKind === "credit" || (p.id !== "gemini" && e.limitKind) ? e.limitKind : p.id === "gemini" && !/credit/i.test(e.message || "") ? "" : limitKind(e.message);
        if (kind) {
          if (k === cleanKey(getKey()) && p.id === getProvider()) setLimit(kind, p.id, k);
          const l = limit();
          e.daily = kind === "daily";
          e.limit = l ? l.short : kind === "credit" ? "the account is out of credit" : "today's free AI limit is used up";
        }
      }
      throw e;
    } finally {
      freeSlot();
    }
  }

  // Small round trip to check a key (and that the browser can reach the provider).
  async function testKey(provider, key, model) {
    const res = await callJson('Return {"ok": true} as JSON.', { provider, key, model });
    if (!res) throw new Error("Enter a key first.");
    return res.modelUsed;
  }

  const hasAnyKey = () => ORDER.some((id) => !!getKey(id));

  const isStorageKey = (k) => k === PROVIDER_KEY || /^iai_ai_(key|model)_|^iai_gemini_api_key$/.test(k || "");

  global.AiProviders = { PROVIDERS, ORDER, getProvider, getKey, getModel, save, callJson, testKey, parseJsonReply, isStorageKey, hasAnyKey, isFreeTier, setFreeTier, limit, clearLimit, allowRetry: () => { quietUntil = 0; geminiOut.clear(); geminiCooldown.clear(); }, paceState: () => ({ ...pacer }), timeoutMs: DEFAULT_TIMEOUT_MS };
})(window);
