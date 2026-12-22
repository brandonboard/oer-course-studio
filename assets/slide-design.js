// Designed slide decks: a theme (colors, fonts, look), a set of slide layouts, an AI
// prompt that picks layouts per slide, a no-AI deck built from the book's section data,
// PPTX rendering (PptxGenJS) and an HTML preview. Text colors are checked for contrast
// against their backgrounds, so any theme stays readable.
(function (global) {
  const esc = (t) => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  // Fonts that are installed on nearly every Windows and Mac computer.
  const FONTS = ["Calibri", "Arial", "Georgia", "Verdana", "Trebuchet MS", "Tahoma", "Times New Roman", "Century Gothic", "Garamond", "Segoe UI"];

  const PRESETS = {
    clean: { label: "Clean academic", look: "light", bg: "FFFFFF", text: "1F2937", primary: "1E3A8A", accent: "D97706", headingFont: "Georgia", bodyFont: "Calibri" },
    bold: { label: "Bold modern", look: "bold", bg: "FFFFFF", text: "111827", primary: "6D28D9", accent: "0891B2", headingFont: "Trebuchet MS", bodyFont: "Calibri" },
    warm: { label: "Warm minimal", look: "light", bg: "FFFBF5", text: "3B2A1E", primary: "9A3412", accent: "0F766E", headingFont: "Georgia", bodyFont: "Verdana" },
    dark: { label: "Dark, high contrast", look: "dark", bg: "111827", text: "F9FAFB", primary: "93C5FD", accent: "FBBF24", headingFont: "Segoe UI", bodyFont: "Segoe UI" },
    fresh: { label: "Fresh and friendly", look: "bold", bg: "F8FAFC", text: "0F172A", primary: "047857", accent: "E11D48", headingFont: "Century Gothic", bodyFont: "Calibri" }
  };
  const LOOKS = { light: "Light with a top accent bar", bold: "Color blocks", dark: "Dark background" };

  // ---------- colors ----------
  const hex = (v, fallback) => {
    const m = String(v || "").trim().replace(/^#/, "");
    if (/^[0-9a-f]{6}$/i.test(m)) return m.toUpperCase();
    if (/^[0-9a-f]{3}$/i.test(m)) return m.split("").map((c) => c + c).join("").toUpperCase();
    return fallback;
  };
  function luminance(h) {
    const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(a, b) {
    const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  }
  // The most readable of the candidates on a background, or black/white.
  function readableOn(bg, candidates, min = 4.5) {
    for (const c of candidates) if (c && contrast(c, bg) >= min) return c;
    return contrast("000000", bg) >= contrast("FFFFFF", bg) ? "111111" : "FFFFFF";
  }
  function mix(a, b, t) {
    const p = (h, i) => parseInt(h.slice(i, i + 2), 16);
    return [0, 2, 4].map((i) => Math.round(p(a, i) * (1 - t) + p(b, i) * t).toString(16).padStart(2, "0")).join("").toUpperCase();
  }

  // Fills in and repairs a theme. Every text color is checked against what it sits on.
  function normalizeTheme(raw) {
    const r = raw || {};
    const base = PRESETS[r.preset] || PRESETS.clean;
    const look = LOOKS[r.look] ? r.look : base.look;
    const bg = hex(r.bg, base.bg);
    const text = readableOn(bg, [hex(r.text, base.text)]);
    const primary = hex(r.primary, base.primary);
    const accent = hex(r.accent, base.accent);
    const font = (f, d) => (typeof f === "string" && f.trim() ? f.trim().slice(0, 40) : d);
    const t = {
      preset: PRESETS[r.preset] ? r.preset : "custom",
      look, bg, text, primary, accent,
      headingFont: font(r.headingFont, base.headingFont),
      bodyFont: font(r.bodyFont, base.bodyFont),
      footer: r.footer !== false
    };
    t.heading = readableOn(bg, [primary, text], 3); // large text needs 3:1
    t.onPrimary = readableOn(primary, ["FFFFFF", "111111"]);
    t.onAccent = readableOn(accent, ["FFFFFF", "111111"]);
    t.accentText = readableOn(bg, [accent, primary, text], 3);
    t.card = look === "dark" ? mix(bg, "FFFFFF", 0.08) : mix(bg, primary, 0.06);
    t.cardText = readableOn(t.card, [text]);
    t.muted = readableOn(bg, [mix(text, bg, 0.35), text]);
    return t;
  }

  // Reads colors and fonts from a PowerPoint file's theme, to match a deck the user already has.
  async function themeFromPptx(file) {
    await global.needLib("jszip");
    const zip = await global.JSZip.loadAsync(file);
    const name = Object.keys(zip.files).find((n) => /^ppt\/theme\/theme\d*\.xml$/.test(n));
    if (!name) throw new Error("No theme was found in that file.");
    const xml = new DOMParser().parseFromString(await zip.file(name).async("string"), "application/xml");
    const color = (tag) => {
      const el = xml.getElementsByTagNameNS("*", tag)[0];
      if (!el) return "";
      const srgb = el.getElementsByTagNameNS("*", "srgbClr")[0];
      if (srgb) return srgb.getAttribute("val");
      const sys = el.getElementsByTagNameNS("*", "sysClr")[0];
      return sys ? sys.getAttribute("lastClr") : "";
    };
    const fontOf = (tag) => {
      const el = xml.getElementsByTagNameNS("*", tag)[0];
      const latin = el && el.getElementsByTagNameNS("*", "latin")[0];
      const tf = latin && latin.getAttribute("typeface");
      return tf && !/^\+/.test(tf) ? tf : "";
    };
    const lt1 = hex(color("lt1"), "FFFFFF");
    const dk1 = hex(color("dk1"), "111111");
    const dark = luminance(lt1) < 0.3;
    return {
      preset: "custom",
      look: dark ? "dark" : "light",
      bg: lt1,
      text: dk1,
      primary: hex(color("accent1"), hex(color("dk2"), "1E3A8A")),
      accent: hex(color("accent2"), "D97706"),
      headingFont: fontOf("majorFont") || "Calibri",
      bodyFont: fontOf("minorFont") || "Calibri",
      importedFrom: file.name || "PowerPoint file"
    };
  }

  // ---------- slides ----------
  const LAYOUT_SPEC = [
    'title: {"layout":"title","title":"...","subtitle":"..."}',
    'section: {"layout":"section","title":"...","subtitle":"..."} (divider between big parts)',
    'bullets: {"layout":"bullets","title":"...","bullets":["..."]} (max 5 short bullets)',
    'two_column: {"layout":"two_column","title":"...","left":{"heading":"...","bullets":["..."]},"right":{"heading":"...","bullets":["..."]}}',
    'process: {"layout":"process","title":"...","steps":[{"title":"...","text":"..."}]} (3-5 steps, for procedures or sequences)',
    'key_term: {"layout":"key_term","term":"...","definition":"...","example":"..."}',
    'quote: {"layout":"quote","text":"...","attribution":"..."} (a key idea or callout, under 30 words)',
    'big_number: {"layout":"big_number","value":"...","label":"...","context":"..."} (a striking number or formula, only if real)',
    'comparison: {"layout":"comparison","title":"...","columns":["...","..."],"rows":[["...","..."]]} (2-3 columns, up to 5 rows)',
    'question: {"layout":"question","question":"...","options":["...","...","...","..."],"answer":0} (check for understanding)',
    'summary: {"layout":"summary","title":"...","points":["..."]}'
  ];
  const LAYOUTS = ["title", "section", "bullets", "two_column", "process", "key_term", "quote", "big_number", "comparison", "question", "summary"];

  // Slide text is plain: PowerPoint can't typeset LaTeX, so math becomes readable text (x², ¾, √(x)).
  const plain = (v) => (global.CourseExtras && global.CourseExtras.plainMath ? global.CourseExtras.plainMath(v) : v);
  const str = (v, n) => String(plain(v == null ? "" : v)).replace(/\s+/g, " ").trim().slice(0, n);
  const arr = (v, n, len) => (Array.isArray(v) ? v : []).map((x) => str(x, len)).filter(Boolean).slice(0, n);

  // Makes any slide object (AI or older {title, bullets}) safe to render.
  function normalizeSlide(raw) {
    const s = raw || {};
    let layout = LAYOUTS.includes(s.layout) ? s.layout : "bullets";
    const out = { layout, title: str(s.title, 110), notes: str(s.notes, 1500) };
    switch (layout) {
      case "title":
      case "section":
        out.subtitle = str(s.subtitle, 160);
        break;
      case "two_column": {
        const col = (c) => ({ heading: str(c && c.heading, 60), bullets: arr(c && c.bullets, 4, 120) });
        out.left = col(s.left); out.right = col(s.right);
        if (!out.left.bullets.length && !out.right.bullets.length) { out.layout = "bullets"; out.bullets = arr(s.bullets, 5, 160); }
        break;
      }
      case "process":
        out.steps = (Array.isArray(s.steps) ? s.steps : []).map((x) => ({ title: str(x && (x.title || x), 50), text: str(x && x.text, 140) })).filter((x) => x.title).slice(0, 5);
        if (out.steps.length < 2) { out.layout = "bullets"; out.bullets = out.steps.map((x) => x.title); }
        break;
      case "key_term":
        out.term = str(s.term || s.title, 60); out.definition = str(s.definition, 300); out.example = str(s.example, 220);
        if (!out.term || !out.definition) { out.layout = "bullets"; out.bullets = [out.term, out.definition].filter(Boolean); }
        break;
      case "quote":
        out.text = str(s.text, 240); out.attribution = str(s.attribution, 100);
        if (!out.text) { out.layout = "bullets"; out.bullets = []; }
        break;
      case "big_number":
        out.value = str(s.value, 24); out.label = str(s.label, 90); out.context = str(s.context, 200);
        if (!out.value) { out.layout = "bullets"; out.bullets = [out.label, out.context].filter(Boolean); }
        break;
      case "comparison": {
        out.columns = arr(s.columns, 3, 40);
        out.rows = (Array.isArray(s.rows) ? s.rows : []).map((r) => arr(r, out.columns.length || 3, 90)).filter((r) => r.length).slice(0, 5);
        if (out.columns.length < 2 || !out.rows.length) { out.layout = "bullets"; out.bullets = out.rows.map((r) => r.join(" — ")); }
        break;
      }
      case "question":
        out.question = str(s.question || s.title, 240); out.options = arr(s.options, 4, 100);
        out.answer = Number.isInteger(s.answer) && s.answer >= 0 && s.answer < out.options.length ? s.answer : -1;
        if (out.answer >= 0 && !out.notes) out.notes = "Answer: " + String.fromCharCode(65 + out.answer) + ". " + out.options[out.answer];
        break;
      case "summary":
        out.points = arr(s.points || s.bullets, 5, 140);
        break;
      default:
        out.bullets = arr(s.bullets, 6, 180);
    }
    return out;
  }

  // Plain text of a slide (for HTML exports and LMS pages).
  function slideText(s) {
    const n = normalizeSlide(s);
    const lines = [];
    if (n.subtitle) lines.push(n.subtitle);
    (n.bullets || []).forEach((b) => lines.push(b));
    if (n.left) [n.left, n.right].forEach((c) => c.bullets.length && lines.push((c.heading ? c.heading + ": " : "") + c.bullets.join("; ")));
    (n.steps || []).forEach((x, i) => lines.push((i + 1) + ". " + x.title + (x.text ? ": " + x.text : "")));
    if (n.term) lines.push(n.term + ": " + n.definition + (n.example ? " Example: " + n.example : ""));
    if (n.layout === "quote") lines.push("“" + n.text + "”" + (n.attribution ? " — " + n.attribution : ""));
    if (n.value) lines.push(n.value + (n.label ? " " + n.label : "") + (n.context ? ". " + n.context : ""));
    if (n.columns) { lines.push(n.columns.join(" | ")); n.rows.forEach((r) => lines.push(r.join(" | "))); }
    if (n.question) { lines.push(n.question); n.options.forEach((o, i) => lines.push(String.fromCharCode(65 + i) + ". " + o)); }
    (n.points || []).forEach((p) => lines.push(p));
    return { title: n.title || n.term || (n.layout === "question" ? "Check your understanding" : ""), lines };
  }

  // A designed deck without AI, from the book's section data.
  function localDeck(mod, sections, outcomes, course, cleanTitle) {
    const slides = [];
    const modTitle = cleanTitle || mod.title;
    slides.push({ layout: "title", title: modTitle, subtitle: (course ? course + " · " : "") + "Module " + mod.moduleNumber + (mod.pacing ? " · " + mod.pacing : "") });
    const objectives = sections.flatMap((s) => s.objectives || []);
    const goals = objectives.length ? objectives : (outcomes || []).map((o) => o.description || o.label);
    if (goals.length) slides.push({ layout: "bullets", title: "By the end of this module, you can", bullets: goals.slice(0, 5) });
    sections.forEach((s, si) => {
      slides.push({ layout: "section", title: s.number + " " + s.title, subtitle: s.bookTitle || "" });
      // Distinct, meaningful headings ("Proof" or "Example" on their own say little).
      const heads = Array.from(new Set((s.headings || []).map((h) => String(h).trim()).filter((h) => h && !/^(proof|examples?|solution|media|try it|checkpoint)$/i.test(h))));
      if (heads.length >= 3 && heads.length <= 5) slides.push({ layout: "process", title: "How this section builds", steps: heads.map((h) => ({ title: h, text: "" })) });
      else if (heads.length) slides.push({ layout: "bullets", title: "In this section", bullets: heads.slice(0, 5) });
      (s.glossary || []).slice(0, 2).forEach(([t, d]) => slides.push({ layout: "key_term", term: t, definition: d, notes: "Definition from the book's glossary." }));
      if (!(s.glossary || []).length && (s.terms || []).length) slides.push({ layout: "bullets", title: "Key terms", bullets: s.terms.slice(0, 6) });
      if (si === 0 && (s.objectives || []).length >= 2) {
        slides.push({ layout: "two_column", title: "What to focus on", left: { heading: "Understand", bullets: s.objectives.slice(0, 2) }, right: { heading: "Practice", bullets: s.objectives.slice(2, 4).length ? s.objectives.slice(2, 4) : ["Work the section's examples", "Try the end-of-section exercises"] } });
      }
    });
    const gl = sections.flatMap((s) => s.glossary || []);
    if (gl.length >= 4) {
      const [term, def] = gl[0];
      const options = [term, ...gl.slice(1, 4).map((g) => g[0])].sort();
      slides.push({ layout: "question", question: "Which term matches this definition? “" + def + "”", options, answer: options.indexOf(term) });
    }
    if (goals.length) slides.push({ layout: "summary", title: "Before next class", points: goals.slice(0, 4).map((g) => "Can you " + g.charAt(0).toLowerCase() + g.slice(1).replace(/\.$/, "") + "?") });
    return slides.map(normalizeSlide);
  }

  // AI prompt. Only titles, objectives, headings and key terms are sent.
  function aiPrompt(mod, sections, outcomes, course, style, cleanTitle) {
    const s = style || {};
    return (
      "Design a lecture slide deck for one module of a college course. Vary the layouts so it's visually engaging, and keep text short: slides support a talk, they aren't a script.\n" +
      "Course: " + course + "\nModule " + mod.moduleNumber + ": " + (cleanTitle || mod.title) + "\n" +
      "Outcomes: " + (outcomes || []).map((o) => o.description || o.label).join(" | ") + "\n" +
      sections.map((x) => "Reading " + x.bookTitle + " " + x.number + " " + x.title +
        (x.objectives?.length ? "\n  Objectives: " + x.objectives.join(" | ") : "") +
        (x.headings?.length ? "\n  Headings: " + x.headings.slice(0, 10).join(" | ") : "") +
        (x.terms?.length ? "\n  Key terms: " + x.terms.slice(0, 20).join(", ") : "")).join("\n") +
      "\nStay within what this reading covers. Don't invent statistics, quotes or sources; a quote slide can state a key idea in your own words with no attribution.\n" +
      (s.describe ? "The instructor describes the style they want: \"" + str(s.describe, 400) + "\". Match its tone and pacing.\n" : "") +
      "Use 12-18 slides: start with a title slide, use section dividers between big parts, include at least one process or two_column slide, at least two key_term slides, one question slide, and end with a summary. Put what the instructor should say in \"notes\".\n" +
      "Slide layouts (JSON shapes):\n" + LAYOUT_SPEC.map((l) => "- " + l).join("\n") + "\n" +
      (s.aiColors
        ? 'Also choose colors and fonts for the style described: "theme":{"bg":"RRGGBB","text":"RRGGBB","primary":"RRGGBB","accent":"RRGGBB","headingFont":"one of ' + FONTS.join(", ") + '","bodyFont":"one of the same","look":"light|bold|dark"}. Keep text readable.\n'
        : "") +
      'Return JSON {' + (s.aiColors ? '"theme":{...},' : "") + '"slides":[ ... ]}.'
    );
  }

  // A deck in smaller requests: first a plan (short reply), then each part's slides.
  // Short replies come back faster, and one part failing doesn't lose the whole deck.
  function deckContext(mod, sections, outcomes, course, style, cleanTitle) {
    const s = style || {};
    return "Course: " + course + "\nModule " + mod.moduleNumber + ": " + (cleanTitle || mod.title) + "\n" +
      "Outcomes: " + (outcomes || []).map((o) => o.description || o.label).join(" | ") + "\n" +
      sections.map((x) => "Reading " + x.bookTitle + " " + (x.number ? x.number + " " : "") + x.title +
        (x.objectives?.length ? "\n  Objectives: " + x.objectives.join(" | ") : "") +
        (x.headings?.length ? "\n  Headings: " + x.headings.slice(0, 10).join(" | ") : "") +
        (x.terms?.length ? "\n  Key terms: " + x.terms.slice(0, 20).join(", ") : "")).join("\n") +
      "\nStay within what this reading covers. Don't invent statistics, quotes or sources.\n" +
      (s.describe ? "The instructor describes the style they want: \"" + str(s.describe, 400) + "\". Match its tone and pacing.\n" : "");
  }
  // About one slide per 3 minutes of lecture.
  function slideRange(minutes) {
    if (!(minutes > 0)) return [12, 18];
    const n = Math.max(6, Math.min(40, Math.round(minutes / 3)));
    return [Math.max(5, n - 2), n + 2];
  }
  function outlinePrompt(mod, sections, outcomes, course, style, cleanTitle, opts = {}) {
    const s = style || {};
    const n = Math.max(1, opts.meetings || 1);
    // Several class meetings: one deck, with each class's slides sized for one lecture and starting on its own section slide.
    const each = slideRange(opts.lectureMinutes);
    const perClass = Math.min(each[1], Math.floor(80 / n));
    const [lo, hi] = n > 1 ? [n * Math.max(4, perClass - 4), n * perClass] : each;
    return "Plan a lecture slide deck for one module of a college course. Don't write the slides yet: only the plan.\n" +
      deckContext(mod, sections, outcomes, course, style, cleanTitle) +
      (n > 1 ? "This module is taught over " + n + " class meetings" + (opts.lectureMinutes ? ", about " + opts.lectureMinutes + " minutes of lecture each" : "") + ". Make one deck split by meeting: spread the reading across them in order, give each meeting 1 to 3 parts of at most 8 slides, set \"meeting\" on every part, and start each meeting with a section slide titled \"Class 1: topic\", \"Class 2: topic\" and so on.\n" +
        (opts.classPlans ? "The instructor's plan for the meetings (follow its topics):\n" + str(opts.classPlans, 2500) + "\n" : "") : "") +
      (n === 1 && opts.lectureMinutes ? "The lecture is about " + opts.lectureMinutes + " minutes long. " : "") +
      "Plan " + lo + "-" + hi + " slides in " + (n > 1 ? n + " to " + n * 3 : hi > 24 ? "4 to 6" : "3 or 4") + " parts. The first part starts with a title slide; the last part ends with a summary slide. Across the deck, include at least one process or two_column slide, at least two key_term slides and one question slide, and start each part after the first with a section slide.\n" +
      "Layouts: " + LAYOUTS.join(", ") + ".\n" +
      (s.aiColors
        ? 'Also choose colors and fonts for the style described: "theme":{"bg":"RRGGBB","text":"RRGGBB","primary":"RRGGBB","accent":"RRGGBB","headingFont":"one of ' + FONTS.join(", ") + '","bodyFont":"one of the same","look":"light|bold|dark"}. Keep text readable.\n'
        : "") +
      'Return JSON {' + (s.aiColors ? '"theme":{...},' : "") + '"parts":[{"heading":"...",' + (n > 1 ? '"meeting":1,' : "") + '"slides":[{"layout":"...","topic":"what this slide covers, in a few words"}]}]}.';
  }
  // Keeps only usable parts and slide plans; returns null if the plan is unusable.
  function normalizeOutline(d, { meetings = 1 } = {}) {
    const parts = (Array.isArray(d && d.parts) ? d.parts : []).map((p) => ({
      heading: str(p && p.heading, 120),
      slides: (Array.isArray(p && p.slides) ? p.slides : []).map((x) => ({ layout: LAYOUTS.includes(x && x.layout) ? x.layout : "bullets", topic: str(x && x.topic, 200) })).slice(0, 8)
    })).filter((p) => p.slides.length).slice(0, meetings > 1 ? Math.min(24, meetings * 3) : 5);
    // Each meeting's first part opens on its own "Class N" slide, whether or not the plan remembered to.
    if (meetings > 1) {
      const raw = (Array.isArray(d && d.parts) ? d.parts : []).filter((p) => p && Array.isArray(p.slides) && p.slides.length);
      let last = 0;
      parts.forEach((p, i) => {
        const m = Math.max(last, Math.min(meetings, parseInt(raw[i] && raw[i].meeting, 10) || Math.floor((i * meetings) / parts.length) + 1));
        if (m !== last) {
          const topic = p.heading.replace(/^Class \d+:?\s*/i, "") || "Class " + m;
          p.heading = "Class " + m + ": " + topic;
          const at = p.slides.findIndex((x) => x.layout === "section");
          const slide = { layout: "section", topic: "titled exactly \"Class " + m + ": " + topic + "\"" };
          if (at >= 0 && at < 2) p.slides[at] = slide; else p.slides.splice(i === 0 && p.slides[0].layout === "title" ? 1 : 0, 0, slide);
          last = m;
        }
      });
    }
    return parts.length && parts.reduce((t, p) => t + p.slides.length, 0) >= 3 ? { parts } : null;
  }
  function partPrompt(mod, sections, outcomes, course, style, cleanTitle, outline, i) {
    const part = outline.parts[i];
    return "Write some of the slides of a lecture deck for one module of a college course. Keep text short: slides support a talk, they aren't a script.\n" +
      deckContext(mod, sections, outcomes, course, style, cleanTitle) +
      "The deck's parts: " + outline.parts.map((p, k) => (k + 1) + ". " + p.heading).join(" | ") + "\n" +
      "Write only part " + (i + 1) + " (\"" + part.heading + "\"), exactly these " + part.slides.length + " slides in this order:\n" +
      part.slides.map((x, k) => (k + 1) + ". " + x.layout + ": " + x.topic).join("\n") + "\n" +
      "Put what the instructor should say in \"notes\" on each slide. A quote slide states a key idea in your own words with no attribution.\n" +
      "Slide layouts (JSON shapes):\n" + LAYOUT_SPEC.map((l) => "- " + l).join("\n") + "\n" +
      'Return JSON {"slides":[ ... ]}.';
  }

  // ---------- PPTX ----------
  let pptxLoad = null;
  function loadPptx() {
    if (global.PptxGenJS) return Promise.resolve(global.PptxGenJS);
    if (!pptxLoad) {
      pptxLoad = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js";
        s.onload = () => resolve(global.PptxGenJS);
        s.onerror = () => { pptxLoad = null; reject(new Error("Couldn't load the PowerPoint writer.")); };
        document.head.appendChild(s);
      });
    }
    return pptxLoad;
  }
  // Shrinks font size for longer text so it stays inside its box.
  const fit = (text, base, perChars, min) => Math.max(min, Math.round(base - Math.max(0, String(text || "").length - perChars) / perChars * 4));

  async function renderPptx(deck, themeRaw, meta = {}) {
    const Pptx = await loadPptx();
    const t = normalizeTheme(themeRaw);
    const pptx = new Pptx();
    pptx.layout = "LAYOUT_WIDE"; // 13.33 x 7.5 in
    pptx.title = meta.title || "Slides";
    const W = 13.333, H = 7.5;
    const H_FONT = t.headingFont, B_FONT = t.bodyFont;
    const slides = (deck || []).map(normalizeSlide);
    const total = slides.length;

    // Every slide has one title box, named so markForReaders can make it the slide's real title: screen readers
    // use it to name slides and move between them.
    const titled = (slide, text, o) => slide.addText(text, { align: "left", ...o, objectName: "Title" });
    // Background shapes go in first; the footer and slide number last, so they're read after the slide's content.
    const footer = (slide, i) => {
      if (!t.footer) return;
      if (meta.footer) slide.addText(meta.footer, { x: 0.6, y: H - 0.45, w: 9, h: 0.3, fontSize: 10, color: t.muted, fontFace: B_FONT });
      slide.addText(String(i + 1) + " / " + total, { x: W - 1.6, y: H - 0.45, w: 1.0, h: 0.3, fontSize: 10, color: t.muted, fontFace: B_FONT, align: "right" });
    };
    const frame = (slide, i, opts = {}) => {
      slide.background = { color: opts.bg || t.bg };
      if (opts.plain) return;
      if (t.look === "bold") slide.addShape("rect", { x: 0, y: 0, w: 0.28, h: H, fill: { color: t.primary }, line: { color: t.primary } });
      else slide.addShape("rect", { x: 0, y: 0, w: W, h: 0.12, fill: { color: t.primary }, line: { color: t.primary } });
    };
    const heading = (slide, text, y = 0.45) =>
      titled(slide, text || "Slide", { x: 0.7, y, w: W - 1.4, h: 0.9, fontSize: fit(text, 32, 45, 22), bold: true, color: t.heading, fontFace: H_FONT, valign: "middle" });
    const bulletList = (slide, items, box) =>
      slide.addText(items.map((b) => ({ text: b, options: { bullet: { code: "25A0" }, breakLine: true } })), {
        ...box, fontSize: items.join(" ").length > 420 ? 17 : items.join(" ").length > 260 ? 20 : items.length > 4 ? 22 : 26, color: t.text, fontFace: B_FONT, valign: "top", paraSpaceAfter: 10
      });

    slides.forEach((s, i) => {
      const slide = pptx.addSlide();
      switch (s.layout) {
        case "title": {
          frame(slide, i, { bg: t.primary, plain: true });
          slide.addShape("rect", { x: 0, y: H - 1.6, w: W, h: 1.6, fill: { color: t.accent }, line: { color: t.accent } });
          titled(slide, s.title, { x: 0.9, y: 1.6, w: W - 1.8, h: 2.4, fontSize: fit(s.title, 46, 40, 30), bold: true, color: t.onPrimary, fontFace: H_FONT, valign: "bottom" });
          if (s.subtitle) slide.addText(s.subtitle, { x: 0.9, y: H - 1.35, w: W - 1.8, h: 1.1, fontSize: 20, color: t.onAccent, fontFace: B_FONT, valign: "middle" });
          break;
        }
        case "section": {
          frame(slide, i, { plain: true });
          slide.addShape("rect", { x: 0, y: 0, w: 4.6, h: H, fill: { color: t.primary }, line: { color: t.primary } });
          const num = (s.title.match(/^(\d+(?:\.\d+)?)/) || [])[1] || String(i + 1).padStart(2, "0");
          slide.addText(num, { x: 0.4, y: 2.2, w: 3.8, h: 2.2, fontSize: 80, bold: true, color: t.onPrimary, fontFace: H_FONT, align: "center" });
          const rest = s.title.replace(/^\d+(?:\.\d+)?\s*/, "") || s.title;
          titled(slide, rest, { x: 5.2, y: 2.3, w: 7.4, h: 1.8, fontSize: fit(rest, 38, 35, 26), bold: true, color: t.heading, fontFace: H_FONT, valign: "bottom" });
          if (s.subtitle) slide.addText(s.subtitle, { x: 5.2, y: 4.2, w: 7.4, h: 0.8, fontSize: 18, color: t.muted, fontFace: B_FONT, valign: "top" });
          break;
        }
        case "two_column": {
          frame(slide, i);
          heading(slide, s.title);
          [s.left, s.right].forEach((c, k) => {
            const x = k === 0 ? 0.7 : 6.85;
            slide.addShape("roundRect", { x, y: 1.6, w: 5.8, h: 5.0, fill: { color: t.card }, line: { color: t.card }, rectRadius: 0.12 });
            slide.addShape("rect", { x, y: 1.6, w: 5.8, h: 0.12, fill: { color: k === 0 ? t.primary : t.accent }, line: { color: k === 0 ? t.primary : t.accent } });
            if (c.heading) slide.addText(c.heading, { x: x + 0.35, y: 1.9, w: 5.1, h: 0.7, fontSize: 22, bold: true, color: readableOn(t.card, [k === 0 ? t.primary : t.accent, t.cardText], 3), fontFace: H_FONT });
            slide.addText(c.bullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })), { x: x + 0.35, y: 2.7, w: 5.1, h: 3.7, fontSize: c.bullets.join(" ").length > 260 ? 17 : c.bullets.join(" ").length > 150 ? 19 : 22, color: t.cardText, fontFace: B_FONT, valign: "top", paraSpaceAfter: 8 });
          });
          break;
        }
        case "process": {
          frame(slide, i);
          heading(slide, s.title);
          const n = s.steps.length;
          const gap = 0.3, w = (W - 1.4 - gap * (n - 1)) / n;
          s.steps.forEach((st, k) => {
            const x = 0.7 + k * (w + gap);
            slide.addShape("roundRect", { x, y: 2.2, w, h: 4.2, fill: { color: t.card }, line: { color: t.card }, rectRadius: 0.1 });
            slide.addShape("ellipse", { x: x + w / 2 - 0.45, y: 1.75, w: 0.9, h: 0.9, fill: { color: k % 2 ? t.accent : t.primary }, line: { color: t.bg, width: 3 } });
            slide.addText(String(k + 1), { x: x + w / 2 - 0.45, y: 1.75, w: 0.9, h: 0.9, fontSize: 24, bold: true, color: k % 2 ? t.onAccent : t.onPrimary, fontFace: H_FONT, align: "center", valign: "middle" });
            slide.addText(st.title, { x: x + 0.2, y: 2.85, w: w - 0.4, h: 1.0, fontSize: fit(st.title, 20, 25, 15), bold: true, color: t.cardText, fontFace: H_FONT, align: "center", valign: "top" });
            if (st.text) slide.addText(st.text, { x: x + 0.2, y: 3.9, w: w - 0.4, h: 2.3, fontSize: n > 4 ? 13 : 15, color: t.cardText, fontFace: B_FONT, align: "center", valign: "top" });
          });
          break;
        }
        case "key_term": {
          frame(slide, i);
          slide.addText("KEY TERM", { x: 0.7, y: 0.55, w: 6, h: 0.5, fontSize: 14, bold: true, color: t.accentText, fontFace: B_FONT, charSpacing: 4 });
          titled(slide, s.term, { x: 0.7, y: 1.05, w: W - 1.4, h: 1.3, fontSize: fit(s.term, 48, 25, 32), bold: true, color: t.heading, fontFace: H_FONT });
          slide.addShape("roundRect", { x: 0.7, y: 2.6, w: W - 1.4, h: s.example ? 2.3 : 3.6, fill: { color: t.card }, line: { color: t.card }, rectRadius: 0.1 });
          slide.addShape("rect", { x: 0.7, y: 2.6, w: 0.14, h: s.example ? 2.3 : 3.6, fill: { color: t.accent }, line: { color: t.accent } });
          slide.addText(s.definition, { x: 1.1, y: 2.75, w: W - 2.2, h: s.example ? 2.0 : 3.3, fontSize: fit(s.definition, 26, 90, 18), color: t.cardText, fontFace: B_FONT, valign: "middle" });
          if (s.example) slide.addText([{ text: "Example: ", options: { bold: true } }, { text: s.example }], { x: 0.7, y: 5.1, w: W - 1.4, h: 1.5, fontSize: 18, color: t.text, fontFace: B_FONT, italic: true, valign: "top" });
          break;
        }
        case "quote": {
          frame(slide, i);
          slide.addText("“", { x: 0.6, y: 0.6, w: 2, h: 2, fontSize: 140, color: t.accentText, fontFace: "Georgia" });
          titled(slide, s.text, { x: 1.6, y: 1.8, w: W - 3.2, h: 3.4, fontSize: fit(s.text, 32, 70, 22), italic: true, color: t.heading, fontFace: H_FONT, valign: "middle" });
          if (s.attribution) slide.addText("— " + s.attribution, { x: 1.6, y: 5.3, w: W - 3.2, h: 0.6, fontSize: 18, color: t.muted, fontFace: B_FONT });
          break;
        }
        case "big_number": {
          frame(slide, i);
          if (s.title) heading(slide, s.title);
          const big = (o) => (s.title ? slide.addText(s.value, o) : titled(slide, s.value, o));
          big({ x: 0.7, y: 1.6, w: W - 1.4, h: 2.4, fontSize: fit(s.value, 110, 8, 54), bold: true, color: readableOn(t.bg, [t.primary, t.heading], 3), fontFace: H_FONT, align: "center", valign: "middle" });
          if (s.label) slide.addText(s.label, { x: 1.5, y: 4.1, w: W - 3, h: 0.8, fontSize: 26, bold: true, color: t.text, fontFace: B_FONT, align: "center" });
          if (s.context) slide.addText(s.context, { x: 2, y: 4.9, w: W - 4, h: 1.4, fontSize: 18, color: t.muted, fontFace: B_FONT, align: "center", valign: "top" });
          break;
        }
        case "comparison": {
          frame(slide, i);
          heading(slide, s.title);
          const rows = [
            s.columns.map((c) => ({ text: c, options: { bold: true, color: t.onPrimary, fill: { color: t.primary }, fontFace: H_FONT } })),
            ...s.rows.map((r, k) => s.columns.map((_, ci) => ({ text: r[ci] || "", options: { color: t.cardText, fill: { color: k % 2 ? t.bg : t.card }, fontFace: B_FONT } })))
          ];
          slide.addTable(rows, { x: 0.7, y: 1.6, w: W - 1.4, fontSize: s.rows.length > 3 ? 15 : 17, border: { type: "solid", color: mix(t.bg, t.text, 0.2), pt: 0.75 }, valign: "middle", rowH: 0.7 });
          break;
        }
        case "question": {
          frame(slide, i);
          slide.addText("CHECK YOUR UNDERSTANDING", { x: 0.7, y: 0.45, w: 9, h: 0.5, fontSize: 14, bold: true, color: t.accentText, fontFace: B_FONT, charSpacing: 3 });
          titled(slide, s.question, { x: 0.7, y: 0.95, w: W - 1.4, h: 1.7, fontSize: fit(s.question, 28, 80, 18), bold: true, color: t.heading, fontFace: H_FONT, valign: "middle" });
          s.options.forEach((o, k) => {
            const col = k % 2, row = Math.floor(k / 2);
            const x = 0.7 + col * 6.1, y = 2.95 + row * 1.85;
            slide.addShape("roundRect", { x, y, w: 5.8, h: 1.55, fill: { color: t.card }, line: { color: t.card }, rectRadius: 0.1 });
            slide.addShape("ellipse", { x: x + 0.25, y: y + 0.38, w: 0.8, h: 0.8, fill: { color: t.primary }, line: { color: t.primary } });
            slide.addText(String.fromCharCode(65 + k), { x: x + 0.25, y: y + 0.38, w: 0.8, h: 0.8, fontSize: 20, bold: true, color: t.onPrimary, align: "center", valign: "middle", fontFace: H_FONT });
            slide.addText(o, { x: x + 1.25, y: y + 0.1, w: 4.4, h: 1.35, fontSize: fit(o, 19, 45, 14), color: t.cardText, fontFace: B_FONT, valign: "middle" });
          });
          break;
        }
        case "summary": {
          frame(slide, i);
          heading(slide, s.title || "Summary");
          s.points.forEach((p, k) => {
            const y = 1.65 + k * 1.0;
            slide.addShape("ellipse", { x: 0.8, y: y + 0.12, w: 0.55, h: 0.55, fill: { color: t.accent }, line: { color: t.accent } });
            slide.addText("✓", { x: 0.8, y: y + 0.12, w: 0.55, h: 0.55, fontSize: 18, bold: true, color: t.onAccent, align: "center", valign: "middle" });
            slide.addText(p, { x: 1.6, y, w: W - 2.4, h: 0.8, fontSize: fit(p, 22, 80, 16), color: t.text, fontFace: B_FONT, valign: "middle" });
          });
          break;
        }
        default: {
          frame(slide, i);
          heading(slide, s.title);
          bulletList(slide, s.bullets || [], { x: 0.8, y: 1.55, w: W - 1.6, h: 5.2 });
        }
      }
      if (s.layout !== "title" && s.layout !== "section") footer(slide, i);
      if (s.notes) slide.addNotes(s.notes);
    });
    return markForReaders(await pptx.write({ outputType: "blob" }));
  }

  // What the PowerPoint writer can't set: the title box becomes the slide's title (a title placeholder, which the
  // layout and master get too); shapes with no text are marked decorative (so they're skipped, not
  // announced), and a comparison table's first row is its header row.
  async function markForReaders(blob) {
    if (global.needLib) { try { await global.needLib("jszip"); } catch (e) { return blob; } }
    if (!global.JSZip) return blob;
    const zip = await global.JSZip.loadAsync(blob);
    const PH = '<p:nvPr><p:ph type="title"/></p:nvPr>';
    const BASE_TITLE = '<p:sp><p:nvSpPr><p:cNvPr id="900" name="Title"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>' + PH + '</p:nvSpPr><p:spPr><a:xfrm><a:off x="640080" y="411480"/><a:ext cx="10911840" cy="822960"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>' +
      '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>Click to edit the title</a:t></a:r></a:p></p:txBody></p:sp>';
    for (const name of Object.keys(zip.files).filter((n) => /^ppt\/(slideLayouts|slideMasters)\/slide(Layout|Master)\d+\.xml$/.test(n))) {
      const xml = await zip.file(name).async("string");
      if (!/<p:ph[^>]*type="title"/.test(xml)) zip.file(name, xml.replace("</p:spTree>", BASE_TITLE + "</p:spTree>"));
    }
    const DECOR = '<a:extLst><a:ext uri="{C183D7F6-B498-43B3-948B-1728B52AA6E4}"><adec:decorative xmlns:adec="http://schemas.microsoft.com/office/drawing/2017/decorative" val="1"/></a:ext></a:extLst>';
    for (const name of Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))) {
      let xml = await zip.file(name).async("string");
      xml = xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, (sp) => (/<a:t>[^<]/.test(sp)
        ? (/<p:cNvPr[^>]*name="Title"/.test(sp) ? sp.replace(/<p:nvPr>\s*<\/p:nvPr>|<p:nvPr\s*\/>/, PH).replace(/<p:cNvSpPr[^>]*?(\/>|>\s*<\/p:cNvSpPr>)/, '<p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>') : sp)
        : sp.replace(/<p:cNvPr([^>]*?)\s*\/>/, "<p:cNvPr$1>" + DECOR + "</p:cNvPr>").replace(/<p:cNvPr([^>]*?)>\s*<\/p:cNvPr>/, "<p:cNvPr$1>" + DECOR + "</p:cNvPr>")));
      xml = xml.replace(/<a:tblPr\s*\/>/g, '<a:tblPr firstRow="1"/>').replace(/<a:tblPr>/g, '<a:tblPr firstRow="1">');
      zip.file(name, xml);
    }
    return zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
  }

  // ---------- HTML preview (same layouts, drawn with CSS at 16:9) ----------
  function previewHtml(slideRaw, themeRaw, index, total) {
    const t = normalizeTheme(themeRaw);
    const s = normalizeSlide(slideRaw);
    const c = (h) => "#" + h;
    // Font names in &quot; so they don't end the single-quoted style attributes.
    const q = (f) => "&quot;" + esc(f).replace(/&quot;/g, "") + "&quot;";
    const hf = "font-family:" + q(t.headingFont) + ",serif;", bf = "font-family:" + q(t.bodyFont) + ",sans-serif;";
    const chrome = s.layout === "title" || s.layout === "section" ? "" :
      (t.look === "bold" ? "<div style='position:absolute;left:0;top:0;bottom:0;width:2%;background:" + c(t.primary) + "'></div>" : "<div style='position:absolute;left:0;right:0;top:0;height:1.6%;background:" + c(t.primary) + "'></div>");
    const h = (txt) => "<div style='" + hf + "font-weight:700;font-size:2.3em;color:" + c(t.heading) + ";margin-bottom:.4em'>" + esc(txt) + "</div>";
    const card = (inner, extra = "") => "<div style='background:" + c(t.card) + ";color:" + c(t.cardText) + ";border-radius:.6em;padding:.8em 1em;" + extra + "'>" + inner + "</div>";
    const ul = (items, color) => "<ul style='margin:.2em 0;padding-left:1.2em;color:" + c(color || t.text) + "'>" + items.map((b) => "<li style='margin:.25em 0'>" + esc(b) + "</li>").join("") + "</ul>";
    let body = "";
    let bg = t.bg;
    switch (s.layout) {
      case "title":
        bg = t.primary;
        body = "<div style='position:absolute;left:7%;right:7%;bottom:30%;" + hf + "font-weight:700;font-size:3.4em;line-height:1.1;color:" + c(t.onPrimary) + "'>" + esc(s.title) + "</div>" +
          "<div style='position:absolute;left:0;right:0;bottom:0;height:21%;background:" + c(t.accent) + ";color:" + c(t.onAccent) + ";" + bf + "font-size:1.5em;display:flex;align-items:center;padding-left:7%'>" + esc(s.subtitle) + "</div>";
        break;
      case "section": {
        const num = (s.title.match(/^(\d+(?:\.\d+)?)/) || [])[1] || "";
        body = "<div style='position:absolute;left:0;top:0;bottom:0;width:34%;background:" + c(t.primary) + ";color:" + c(t.onPrimary) + ";" + hf + "font-size:5em;font-weight:800;display:flex;align-items:center;justify-content:center'>" + esc(num) + "</div>" +
          "<div style='position:absolute;left:39%;right:5%;top:30%'>" + "<div style='" + hf + "font-weight:700;font-size:2.8em;color:" + c(t.heading) + "'>" + esc(s.title.replace(/^\d+(?:\.\d+)?\s*/, "")) + "</div><div style='" + bf + "font-size:1.3em;color:" + c(t.muted) + ";margin-top:.4em'>" + esc(s.subtitle) + "</div></div>";
        break;
      }
      case "two_column":
        body = h(s.title) + "<div style='display:flex;gap:4%'>" + [s.left, s.right].map((col, k) => card("<div style='" + hf + "font-weight:700;font-size:1.5em;color:" + c(readableOn(t.card, [k ? t.accent : t.primary, t.cardText], 3)) + "'>" + esc(col.heading) + "</div>" + ul(col.bullets, t.cardText), "flex:1;border-top:.35em solid " + c(k ? t.accent : t.primary))).join("") + "</div>";
        break;
      case "process":
        body = h(s.title) + "<div style='display:flex;gap:2%'>" + s.steps.map((st, k) =>
          card("<div style='width:2.2em;height:2.2em;border-radius:50%;margin:-1.6em auto .4em;background:" + c(k % 2 ? t.accent : t.primary) + ";color:" + c(k % 2 ? t.onAccent : t.onPrimary) + ";font-weight:700;display:flex;align-items:center;justify-content:center'>" + (k + 1) + "</div>" +
            "<div style='" + hf + "font-weight:700;text-align:center'>" + esc(st.title) + "</div><div style='font-size:.9em;text-align:center;margin-top:.3em'>" + esc(st.text) + "</div>", "flex:1;margin-top:1.4em")).join("") + "</div>";
        break;
      case "key_term":
        body = "<div style='" + bf + "font-weight:700;letter-spacing:.2em;font-size:1em;color:" + c(t.accentText) + "'>KEY TERM</div>" + h(s.term) +
          card("<div style='font-size:1.6em'>" + esc(s.definition) + "</div>", "border-left:.4em solid " + c(t.accent)) +
          (s.example ? "<div style='margin-top:.8em;font-style:italic;font-size:1.2em;color:" + c(t.text) + "'><strong>Example:</strong> " + esc(s.example) + "</div>" : "");
        break;
      case "quote":
        body = "<div style='font-size:7em;line-height:.8;color:" + c(t.accentText) + ";font-family:Georgia,serif'>“</div><div style='" + hf + "font-style:italic;font-size:2.2em;color:" + c(t.heading) + ";margin-left:8%'>" + esc(s.text) + "</div>" +
          (s.attribution ? "<div style='margin:.8em 0 0 8%;color:" + c(t.muted) + "'>— " + esc(s.attribution) + "</div>" : "");
        break;
      case "big_number":
        body = (s.title ? h(s.title) : "") + "<div style='text-align:center;" + hf + "font-weight:800;font-size:6em;color:" + c(readableOn(t.bg, [t.primary, t.heading], 3)) + "'>" + esc(s.value) + "</div>" +
          "<div style='text-align:center;font-weight:700;font-size:1.7em;color:" + c(t.text) + "'>" + esc(s.label) + "</div><div style='text-align:center;color:" + c(t.muted) + ";margin-top:.3em'>" + esc(s.context) + "</div>";
        break;
      case "comparison":
        body = h(s.title) + "<table style='width:100%;border-collapse:collapse;font-size:1.1em'><tr>" + s.columns.map((col) => "<th style='background:" + c(t.primary) + ";color:" + c(t.onPrimary) + ";padding:.4em;text-align:left'>" + esc(col) + "</th>").join("") + "</tr>" +
          s.rows.map((r, k) => "<tr>" + s.columns.map((_, ci) => "<td style='padding:.4em;background:" + c(k % 2 ? t.bg : t.card) + ";color:" + c(t.cardText) + "'>" + esc(r[ci] || "") + "</td>").join("") + "</tr>").join("") + "</table>";
        break;
      case "question":
        body = "<div style='" + bf + "font-weight:700;letter-spacing:.15em;color:" + c(t.accentText) + "'>CHECK YOUR UNDERSTANDING</div><div style='" + hf + "font-weight:700;font-size:1.9em;color:" + c(t.heading) + ";margin:.3em 0 .6em'>" + esc(s.question) + "</div>" +
          "<div style='display:grid;grid-template-columns:1fr 1fr;gap:.6em'>" + s.options.map((o, k) => card("<span style='display:inline-flex;width:1.8em;height:1.8em;border-radius:50%;background:" + c(t.primary) + ";color:" + c(t.onPrimary) + ";align-items:center;justify-content:center;font-weight:700;margin-right:.6em'>" + String.fromCharCode(65 + k) + "</span>" + esc(o))).join("") + "</div>";
        break;
      case "summary":
        body = h(s.title || "Summary") + s.points.map((p) => "<div style='display:flex;align-items:center;gap:.7em;margin:.5em 0;font-size:1.4em;color:" + c(t.text) + "'><span style='flex:none;width:1.5em;height:1.5em;border-radius:50%;background:" + c(t.accent) + ";color:" + c(t.onAccent) + ";display:flex;align-items:center;justify-content:center;font-size:.8em'>✓</span>" + esc(p) + "</div>").join("");
        break;
      default:
        body = h(s.title) + "<div style='font-size:1.5em'>" + ul(s.bullets || []) + "</div>";
    }
    const pad = s.layout === "title" || s.layout === "section" ? "" : "padding:5% 7%;";
    const footer = t.footer && s.layout !== "title" && s.layout !== "section" && total ? "<div style='position:absolute;right:3%;bottom:2.5%;font-size:.8em;color:" + c(t.muted) + "'>" + (index + 1) + " / " + total + "</div>" : "";
    return "<div class='slide-preview' role='img' aria-label='" + esc("Slide " + (index + 1) + ": " + (s.title || s.term || s.question || s.layout)) + "' style='position:relative;aspect-ratio:16/9;overflow:hidden;border-radius:6px;background:" + c(bg) + ";" + bf + "color:" + c(t.text) + ";font-size:var(--slide-font,7px);box-sizing:border-box;" + pad + "'>" + chrome + body + footer + "</div>";
  }

  global.SlideDesign = { FONTS, PRESETS, LOOKS, normalizeTheme, themeFromPptx, normalizeSlide, slideText, localDeck, aiPrompt, slideRange, outlinePrompt, partPrompt, normalizeOutline, renderPptx, previewHtml, contrast };
})(window);
