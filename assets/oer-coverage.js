// OER coverage check: finds where in the attached OER each course outcome is
// discussed, and shows the evidence so faculty can verify it.
//
// What it does (and doesn't): it matches the outcome's distinctive words
// against each book section's title, learning objectives, key terms, headings
// and teaching text. Words that are rare across the attached books count more.
// It matches words, not meaning, and says so in the UI. Everything runs in
// the browser; no book text is sent anywhere.
//
// OpenStax books in assets/openstax/*.json are built from OpenStax's own
// source files by tools/build_openstax_catalog.py. The stemmer and stop words
// below must match that script.
(function (global) {
  const STOP = new Set(("a about above after again against all also am an and any are as at be because been before being below between both " +
    "but by can could did do does doing down during each few for from further had has have having he her here hers him his how i if in " +
    "into is it its itself just me more most my no nor not now of off on once only or other our out over own same she should so some such " +
    "than that the their them then there these they this those through to too under until up very was we were what when where which while " +
    "who whom why will with you your use used using uses one two three may must many much well like also within without however thus " +
    "therefore example examples figure table section chapter following given find show shown note see called way ways can able will " +
    "learn learning understand describe explain identify define discuss compare evaluate apply analyze create recognize determine " +
    "calculate compute solve state list summarize interpret demonstrate construct develop design").split(/\s+/));
  // Course-outcome boilerplate that says nothing about the topic.
  const OUTCOME_STOP = new Set(["student", "students", "course", "concept", "concepts", "topic", "topics", "skill", "skills",
    "basic", "core", "foundational", "including", "various", "related", "appropriate", "effectively", "accurately",
    "real", "world", "problem", "problems", "method", "methods", "technique", "techniques", "graphical", "graphically",
    "algebraic", "algebraically", "introduction", "intro", "overview", "principle", "principles", "application", "applications"]);
  const SUFFIXES = ["ational", "ization", "fulness", "iveness", "ations", "ation", "itions", "ition", "ments", "ment", "ness",
    "ities", "ity", "ings", "ing", "ions", "ion", "ives", "ive", "ous", "ies", "ied", "ers", "er", "ed", "es", "ly", "al", "s"];

  // Books whose section data ships with the app: assets/openstax/index.json lists them
  // (every English OpenStax book, built by tools/build_openstax_catalog.py).
  const BUNDLED_OPENSTAX = {}; // slug -> { title, license, sections }
  const openStaxIndexReady = fetch("assets/openstax/index.json")
    .then((r) => (r.ok ? r.json() : { books: [] }))
    .then((d) => { (d.books || []).forEach((b) => { BUNDLED_OPENSTAX[b.slug] = b; }); return BUNDLED_OPENSTAX; })
    .catch(() => BUNDLED_OPENSTAX);

  function stem(w) {
    for (const suf of SUFFIXES) {
      if (w.endsWith(suf) && w.length - suf.length >= 4) { w = w.slice(0, -suf.length); break; }
    }
    if (w.endsWith("e") && w.length > 4) w = w.slice(0, -1);
    return w;
  }

  function tokens(text, extraStop) {
    const out = [];
    String(text || "").toLowerCase().split(/[^a-z0-9]+/).forEach((w) => {
      if (w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w) && !(extraStop && extraStop.has(w))) out.push(stem(w));
    });
    return out;
  }

  function openStaxSlugFromUrl(url) {
    const m = String(url || "").match(/openstax\.org\/(?:books|details\/books|details)\/([a-z0-9-]+)/i);
    return m ? m[1].toLowerCase() : "";
  }

  // Returns the bundled OpenStax book for a source, if any. Before the index has loaded,
  // any OpenStax book link is assumed to be bundled; loading the book confirms it.
  function catalogSlugForSource(src) {
    if (!src) return "";
    const slug = (src.catalogSlug || openStaxSlugFromUrl(src.url) || "").toLowerCase();
    if (!slug) return "";
    if (BUNDLED_OPENSTAX[slug]) return slug;
    return Object.keys(BUNDLED_OPENSTAX).length ? "" : slug;
  }

  const bookCache = new Map();
  function loadOpenStaxBook(slug) {
    if (!bookCache.has(slug)) {
      const p = fetch("assets/openstax/" + slug + ".json")
        .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .catch((err) => { bookCache.delete(slug); throw err; });
      bookCache.set(slug, p);
    }
    return bookCache.get(slug);
  }

  function getChaptersList(src) {
    const raw = src?.chapters ?? "";
    if (Array.isArray(raw)) return raw.map((c) => String(c || "").trim()).filter(Boolean);
    return String(raw).split(";").map((c) => c.trim()).filter(Boolean);
  }

  // Turn any source into a list of sections with the same shape.
  // evidence: "full" (objectives, key terms, text), "text" (text only) or "titles" (chapter names only).
  async function sectionsForSource(src) {
    const slug = catalogSlugForSource(src);
    if (slug) {
      try {
        const book = await loadOpenStaxBook(slug);
        return {
          evidence: "full",
          bookTitle: book.title,
          license: book.license,
          sections: book.sections.map((s) => ({ ...s, label: s.number + " " + s.title }))
        };
      } catch (err) {
        console.warn("Could not load section data for " + slug + "; using chapter titles only.", err);
      }
    }
    // Books whose full text was imported (uploaded file or read from Pressbooks) live in
    // IndexedDB via OerRemixPublish.OerContentStore, shared with Remix & Publish.
    if (src.contentId && global.OerRemixPublish) {
      try {
        const record = await global.OerRemixPublish.OerContentStore.get(src.contentId);
        if (record && Array.isArray(record.chapters) && record.chapters.length) {
          return {
            evidence: record.format === "PDF" && !record.hasOutline ? "pages" : "text",
            bookTitle: src.title,
            license: src.license,
            sections: record.chapters.map((c, i) => {
              const text = String(c.text || "");
              const counts = {};
              tokens(text).forEach((t) => { counts[t] = (counts[t] || 0) + 1; });
              return {
                id: c.id || src.id + "_" + i,
                number: "",
                title: c.title || "Section " + (i + 1),
                label: c.title || "Section " + (i + 1),
                url: c.link || src.url || "",
                objectives: c.objectives || [],
                terms: c.terms || [],
                headings: c.headings || [],
                glossary: c.glossary || [],
                text: text.match(/[^.!?]+[.!?]+/g)?.slice(0, 400).reduce((acc, sent) => {
                  if (!acc.length || acc[acc.length - 1].length > 600) acc.push(sent.trim()); else acc[acc.length - 1] += " " + sent.trim();
                  return acc;
                }, []) || [text.slice(0, 600)],
                counts,
                words: text.split(/\s+/).filter(Boolean).length
              };
            })
          };
        }
      } catch (err) {
        console.warn("Couldn't read the imported text for " + (src.title || "a source") + "; using chapter titles only.", err);
      }
    }
    const content = String(src.content || "").trim();
    if (content.length > 200 && !src.contentId) {
      const paras = content.split(/\n+/).map((p) => p.trim()).filter((p) => p.length > 40);
      const sections = paras.map((p, i) => {
        const head = p.match(/^((?:Section|Chapter)\s+[\d.&\s]+[^:]{0,90}):/i);
        const title = head ? head[1].trim() : (src.title || "Reading") + " (part " + (i + 1) + ")";
        const counts = {};
        tokens(p).forEach((t) => { counts[t] = (counts[t] || 0) + 1; });
        return { id: src.id + "_p" + i, number: "", title, label: title, url: src.url || "", objectives: [], terms: [], headings: [], text: [p], counts, words: p.split(/\s+/).length };
      });
      return { evidence: "text", bookTitle: src.title, license: src.license, sections };
    }
    const chapters = getChaptersList(src);
    return {
      evidence: "titles",
      bookTitle: src.title,
      license: src.license,
      sections: (chapters.length ? chapters : [src.title || "Resource"]).map((ch, i) => ({
        id: src.id + "_c" + i, number: "", title: ch, label: ch, url: src.url || "", objectives: [], terms: [], headings: [], text: [], counts: {}, words: 0
      }))
    };
  }

  function prepareSection(s) {
    if (s._prep) return s._prep;
    const set = (arr) => new Set(tokens((arr || []).join(" ")));
    const titleSeq = tokens(s.title);
    const objSeq = tokens((s.objectives || []).join(" . "));
    s._prep = {
      title: new Set(titleSeq),
      objectives: new Set(objSeq),
      terms: set(s.terms),
      headings: set(s.headings),
      counts: s.counts || {},
      phraseText: " " + titleSeq.join(" ") + " | " + objSeq.join(" ") + " | " + tokens((s.terms || []).join(" | ")).join(" ") + " "
    };
    return s._prep;
  }

  const FIELD_WEIGHT = { title: 3, objectives: 2.5, terms: 2, headings: 1.5 };
  const FIELD_LABEL = { title: "section title", objectives: "learning objectives", terms: "key terms", headings: "headings", text: "text" };

  function bestSnippet(section, matched, idf) {
    const has = (str) => {
      const toks = new Set(tokens(str));
      return matched.filter((t) => toks.has(t)).reduce((sum, t) => sum + idf(t), 0);
    };
    let best = "", bestHits = 0;
    (section.objectives || []).forEach((o) => {
      const h = has(o) * 1.15; // prefer objectives: they state what the section teaches
      if (h > bestHits) { bestHits = h; best = "Objective: " + o; }
    });
    (section.text || []).forEach((p) => {
      p.split(/(?<=[.!?])\s+/).forEach((sent) => {
        if (sent.length < 30 || sent.length > 320) return;
        const h = has(sent);
        if (h > bestHits) { bestHits = h; best = "“" + sent + "”"; }
      });
    });
    return bestHits > 0 ? best : "";
  }

  const MIN_READING_WORDS = 120;
  function scoreSection(outcomeTerms, bigrams, idf, section) {
    const p = prepareSection(section);
    let score = 0, possible = 0, strongMass = 0;
    const matched = [];
    const fieldsHit = new Set();
    outcomeTerms.forEach((t) => {
      const w = idf(t);
      possible += w;
      let fieldScore = 0, field = "";
      for (const f of ["title", "objectives", "terms", "headings"]) {
        if (p[f].has(t) && FIELD_WEIGHT[f] > fieldScore) { fieldScore = FIELD_WEIGHT[f]; field = f; }
      }
      const c = p.counts[t] || 0;
      const bodyScore = c ? Math.min(1.5, 0.5 * Math.log2(1 + c)) : 0;
      if (bodyScore > fieldScore) { fieldScore = bodyScore; field = c >= 2 ? "text" : ""; }
      if (fieldScore > 0) {
        score += w * fieldScore;
        if (field) { matched.push(t); fieldsHit.add(field); }
        if (field && field !== "text") strongMass += w;
        else if (c >= 2) strongMass += w * 0.6;
      }
    });
    let phraseHits = 0;
    bigrams.forEach((bg) => { if (p.phraseText.includes(" " + bg + " ")) { phraseHits += 1; score += 2.5; } });
    return { score, coverage: possible ? strongMass / possible : 0, matched, fieldsHit, phraseHits };
  }

  // Audits every outcome against every attached source. onProgress(done, total, label) is optional.
  async function auditCourse(sources, nodes, onProgress, options = {}) {
    const list = Array.isArray(sources) ? sources : [];
    const outcomes = Array.isArray(nodes) ? nodes : [];
    const result = {};
    if (!list.length) return result;
    await openStaxIndexReady;

    const books = [];
    for (const src of list) {
      if (onProgress) onProgress(0, outcomes.length, "Loading sections of " + (src.title || "source") + "…");
      const data = await sectionsForSource(src);
      books.push({ src, ...data });
    }

    // Inverse document frequency over every section of every attached source.
    const df = {};
    let nSections = 0;
    books.forEach((b) => b.sections.forEach((s) => {
      nSections += 1;
      const p = prepareSection(s);
      const seen = new Set([...p.title, ...p.objectives, ...p.terms, ...p.headings, ...Object.keys(p.counts)]);
      seen.forEach((t) => { df[t] = (df[t] || 0) + 1; });
    }));
    const idf = (t) => Math.log(1 + nSections / (1 + (df[t] || 0)));

    const delay = options.paced ? Math.max(30, Math.min(150, Math.round(1600 / Math.max(1, outcomes.length)))) : 0;

    const inStrongField = (m) => m.fieldsHit.has("title") || m.fieldsHit.has("objectives") || m.fieldsHit.has("terms");
    const isPartial = (m) => m.matched.length >= 1 &&
      ((m.coverage >= 0.2 && (inStrongField(m) || m.fieldsHit.has("headings") || m.coverage >= 0.5)) || (m.phraseHits > 0 && m.coverage >= 0.12));
    const keyOf = (m) => m.book.src.id + "|" + m.section.label;
    // The course's own subject ("calculus" in a calculus course) isn't a topic word for any one outcome.
    const courseWords = new Set(tokens(options.courseTitle || "", OUTCOME_STOP));
    const work = [];

    for (let i = 0; i < outcomes.length; i++) {
      const n = outcomes[i];
      if (onProgress) onProgress(i, outcomes.length, n.label);
      if (delay) await new Promise((r) => setTimeout(r, delay));

      const outcomeText = n.label + " . " + (n.description || "");
      const seq = tokens(outcomeText, OUTCOME_STOP);
      // Show the outcome's own words, not stems.
      const surface = {};
      String(outcomeText).toLowerCase().split(/[^a-z0-9]+/).forEach((w) => {
        if (w.length >= 3) { const st = stem(w); if (!surface[st]) surface[st] = w; }
      });
      const show = (t) => surface[t] || t;
      const outcomeTerms = Array.from(new Set(seq));
      const bigrams = [];
      for (let k = 0; k + 1 < seq.length; k++) if (seq[k] !== seq[k + 1]) bigrams.push(seq[k] + " " + seq[k + 1]);

      const scored = [];
      books.forEach((b) => b.sections.forEach((s) => {
        // In a book read as full text, a chapter with almost no words is usually a video or image page:
        // students would have nothing to read, so it isn't offered as a match.
        if (b.evidence === "text" && typeof s.words === "number" && s.words < MIN_READING_WORDS) return;
        const r = scoreSection(outcomeTerms, bigrams, idf, s);
        if (r.score > 0) scored.push({ book: b, section: s, ...r });
      }));
      scored.forEach((m) => { m.rank = m.score * (0.5 + m.coverage); });
      scored.sort((a, b) => b.rank - a.rank);
      work.push({ n, outcomeText, outcomeTerms, show, top: scored.filter(isPartial).slice(0, 6) });
    }

    // A general section (a writing guide's "The Writing Process", say) can be the best word match for most
    // outcomes. Past a fair share, it stays first only where it's clearly the best; elsewhere the outcome's
    // next good match goes first.
    const limit = Math.max(2, Math.ceil(outcomes.length / 6));
    const firsts = {};
    work.forEach((w) => { if (w.top[0]) (firsts[keyOf(w.top[0])] = firsts[keyOf(w.top[0])] || []).push(w); });
    Object.values(firsts).filter((ws) => ws.length > limit).forEach((ws) => {
      const lead = (w) => w.top[0].rank / ((w.top[1] && w.top[1].rank) || 1e-6);
      ws.sort((a, b) => lead(b) - lead(a)).slice(limit).forEach((w) => {
        if (w.top[1] && w.top[1].rank >= w.top[0].rank * 0.5) { const [hub, next] = w.top; w.top = [next, hub, ...w.top.slice(2)]; w.demoted = true; }
      });
    });

    work.forEach(({ n, outcomeText, outcomeTerms, show, top: top6, demoted }) => {
      // The outcome's topic word: the most distinctive word in its short title. A match without it is weak
      // (an architecture chapter matched to "Cubism" only through "modern art", say).
      // Only distinctive words count (not abbreviations or words most sections use), and a match is weak only
      // when it misses the main one and most of the others.
      const labelTerms = new Set(tokens(n.label, OUTCOME_STOP));
      const distinct = outcomeTerms.filter((t) => labelTerms.has(t) && t.length >= 5 && !courseWords.has(t) && (!(df[t] > 0) || idf(t) > 1.5)).sort((a, b) => idf(b) - idf(a));
      const keyTerm = distinct[0] || "";
      const keyInBooks = keyTerm && (df[keyTerm] || 0) > 0;
      // An abbreviation counts as found when the section has the full word ("trig" in "trigonometric").
      const has = (m, t) => m.matched.some((x) => x === t || x.startsWith(t) || t.startsWith(x));
      const weakOf = (m) => Boolean(keyTerm && !has(m, keyTerm) && distinct.filter((t) => has(m, t)).length / distinct.length < 0.5);
      const isStrong = (m) => m.matched.length >= 2 && m.coverage >= 0.45 && (inStrongField(m) || m.phraseHits > 0) && !weakOf(m);
      const top = top6.slice(0, 5);
      const best = top[0];
      const status = best ? (isStrong(best) ? "full" : "partial") : "uncovered";
      const matches = top.map((m) => {
        const via = Array.from(m.fieldsHit).map((f) => FIELD_LABEL[f]);
        return {
          sourceId: m.book.src.id,
          sourceTitle: m.book.src.title || m.book.bookTitle,
          title: m.book.src.title || m.book.bookTitle, // older exporters read these names
          license: m.book.src.license || m.book.license || "",
          sectionNumber: m.section.number || "",
          sectionTitle: m.section.title,
          sectionLabel: m.section.label,
          url: m.section.url || m.book.src.url || "",
          evidenceLevel: m.book.evidence,
          strength: isStrong(m) ? "strong" : "partial",
          weak: weakOf(m),
          matchedTerms: Array.from(new Set(m.matched)).map(show),
          matchedIn: via,
          snippet: bestSnippet(m.section, m.matched, idf),
          excerpt: "",
          words: m.section.words || 0,
          equations: m.section.equations || 0
        };
      });
      const missing = outcomeTerms.filter((t) => idf(t) > 1 && !(best && best.matched.includes(t))).slice(0, 4).map(show);

      const sourceNote = (m) => "“" + m.sourceTitle + "”" + (m.sectionLabel ? ", " + m.sectionLabel : "");
      let rationale;
      if (!best) {
        rationale = "No section of the attached " + (list.length === 1 ? "resource" : "resources") + " uses this outcome's key words (" +
          outcomeTerms.slice(0, 4).map(show).join(", ") + "). It may be worded differently in the book, or not covered.";
      } else {
        rationale = (status === "full" ? "Best match: " : "Possible match: ") + sourceNote(matches[0]) + " — matched " +
          matches[0].matchedTerms.slice(0, 5).join(", ") + (matches[0].matchedIn.length ? " in its " + matches[0].matchedIn.join(", ") : "") + "." +
          (missing.length ? " Not found there: " + missing.join(", ") + "." : "");
      }
      if (best && weakOf(best)) {
        rationale += keyInBooks
          ? " It doesn't use “" + show(keyTerm) + "”, the outcome's topic, so check that it fits."
          : " None of the attached resources uses “" + show(keyTerm) + "”, the outcome's topic, so this is probably not the right reading.";
      }
      if (demoted) rationale += " (A section that matches many outcomes was moved down the list for this one.)";
      // Two-part outcomes ("Compare Northern and Italian realism"): a second match covering the other part.
      let pairIndex = -1;
      const halves = String(n.description || n.label).split(/\s+(?:and|&|versus|vs\.?)\s+/i);
      if (best && halves.length === 2) {
        const left = new Set(tokens(halves[0], OUTCOME_STOP)), right = new Set(tokens(halves[1], OUTCOME_STOP));
        const onlyL = [...left].filter((t) => !right.has(t)), onlyR = [...right].filter((t) => !left.has(t));
        const covers = (m, side) => side.some((t) => m.matched.includes(t));
        const missingSide = !covers(best, onlyL) ? onlyL : !covers(best, onlyR) ? onlyR : null;
        if (missingSide && missingSide.length) pairIndex = top.findIndex((m, k) => k > 0 && covers(m, missingSide) && !weakOf(m));
      }
      if (best && best.book.evidence === "titles") {
        rationale += " (Only chapter titles were available for this resource, so this is a weak signal.)";
      }
      if (best && best.book.evidence === "pages") {
        rationale += " (This PDF has no bookmarks, so matches point to 5-page ranges.)";
      }

      matches.forEach((mm) => { mm.excerpt = mm.snippet; });
      result[n.id] = {
        version: 2,
        status,
        label: status === "full" ? "Strong word match" : status === "partial" ? "Partial word match" : "No match found",
        rationale,
        matches,
        missingTerms: missing,
        matchedSourceId: matches[0]?.sourceId || "",
        matchedChapter: matches[0]?.sectionLabel || "",
        matchedUrl: matches[0]?.url || "",
        weak: Boolean(best && weakOf(best)),
        pairIndex
      };
    });
    if (onProgress) onProgress(outcomes.length, outcomes.length, "");
    return result;
  }

  // A compact table of contents for an AI review: section titles, objectives, headings
  // and key terms only (never body text). Trimmed to keep the prompt a reasonable size.
  async function buildReviewOutline(sources, maxChars = 60000) {
    const books = [];
    for (const src of sources || []) {
      const data = await sectionsForSource(src);
      books.push({ src, data });
    }
    const render = (limits) => books.map(({ src, data }) => {
      const lines = data.sections.slice(0, 300).map((s) => {
        const bits = [];
        if ((s.objectives || []).length) bits.push("Objectives: " + s.objectives.slice(0, limits.obj).join("; "));
        if ((s.headings || []).length && limits.head) bits.push("Headings: " + s.headings.slice(0, limits.head).join("; "));
        if ((s.terms || []).length && limits.terms) bits.push("Key terms: " + s.terms.slice(0, limits.terms).join(", "));
        return "- [" + s.label + "]" + (bits.length ? " " + bits.join(" | ") : "");
      });
      return "BOOK: " + (src.title || data.bookTitle || "Resource") + (data.evidence === "titles" ? " (chapter titles only)" : "") + "\n" + lines.join("\n");
    }).join("\n\n");
    let outline = "";
    for (const limits of [{ obj: 4, head: 8, terms: 10 }, { obj: 3, head: 4, terms: 6 }, { obj: 2, head: 0, terms: 4 }, { obj: 1, head: 0, terms: 0 }]) {
      outline = render(limits);
      if (outline.length <= maxChars) break;
    }
    const sectionIndex = [];
    books.forEach(({ src, data }) => data.sections.forEach((s) => sectionIndex.push({ label: s.label, url: s.url || src.url || "", sourceId: src.id, sourceTitle: src.title || data.bookTitle })));
    return { outline: outline.slice(0, maxChars), sectionIndex };
  }

  // Section data (objectives, key terms, glossary, word count) for readings like
  // "Calculus Volume 1 — 2.3 The Limit Laws". Returns [] for sources without bundled data.
  async function sectionsForLabels(src, labels) {
    const slug = catalogSlugForSource(src);
    if (!slug && src && src.contentId) {
      const data = await sectionsForSource(src);
      const wanted = (labels || []).map(String);
      const book = { sections: data.sections, title: data.bookTitle };
      return data.sections
        .filter((s) => wanted.some((l) => l.endsWith(s.label)))
        .map((s) => ({ ...s, chapter: "", bookTitle: data.bookTitle, book }));
    }
    if (!slug) return [];
    let book;
    try { book = await loadOpenStaxBook(slug); } catch (_) { return []; }
    const nums = new Set((labels || []).map((l) => (String(l).match(/(\d+\.\d+)/) || [])[1]).filter(Boolean));
    return book.sections.filter((s) => nums.has(s.number)).map((s) => ({ ...s, bookTitle: book.title, book }));
  }

  // Builds quiz items only from real book material, so nothing is invented:
  //  - multiple choice: a glossary definition; the answer and distractors are glossary terms from the same book
  //  - true/false: a glossary definition paired with its own term (true) or another term (false)
  //  - short answer: a section learning objective (or, failing that, a course outcome) as the task
  // Returns { items, shortfall } where shortfall counts questions that couldn't be built.
  function buildQuestions(sections, counts, fallbackPrompts) {
    const items = [];
    const shortfall = { multiple_choice: 0, true_false: 0, short_answer: 0, matching: 0 };
    const entries = [];
    sections.forEach((s) => (s.glossary || []).forEach(([term, meaning]) => entries.push({ term, meaning, s })));
    const pickPool = (s) => {
      const sameChapter = s.book.sections.filter((x) => x.chapter === s.chapter).flatMap((x) => (x.glossary || []).map((g) => g[0]));
      const all = s.book.sections.flatMap((x) => (x.glossary || []).map((g) => g[0]));
      return Array.from(new Set([...sameChapter, ...all]));
    };
    const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
    let e = 0;

    for (let k = 0; k < (counts.multiple_choice || 0); k++) {
      const g = entries[e++];
      if (!g) { shortfall.multiple_choice += 1; continue; }
      const pool = pickPool(g.s).filter((t) => t.toLowerCase() !== g.term.toLowerCase());
      const distractors = [];
      for (let j = 0; distractors.length < 3 && j < pool.length; j++) {
        const t = pool[(j * 5 + k * 3) % pool.length];
        if (!distractors.includes(t)) distractors.push(t);
      }
      if (distractors.length < 3) { shortfall.multiple_choice += 1; continue; }
      const correctIndex = (k * 3 + 1) % 4;
      const options = [...distractors];
      options.splice(correctIndex, 0, g.term);
      items.push({
        type: "multiple_choice",
        question: "Which term matches this definition? \u201c" + cap(g.meaning) + "\u201d",
        options, correctIndex,
        rationale: "Glossary of " + g.s.bookTitle + ", " + g.s.number + " " + g.s.title + ".",
        source: g.s.bookTitle + " " + g.s.number
      });
    }
    for (let k = 0; k < (counts.true_false || 0); k++) {
      const g = entries[e++];
      if (!g) { shortfall.true_false += 1; continue; }
      const makeFalse = k % 2 === 1;
      const other = makeFalse ? entries.find((x) => x !== g && x.term.toLowerCase() !== g.term.toLowerCase()) : null;
      if (makeFalse && !other) { shortfall.true_false += 1; continue; }
      const meaning = makeFalse ? other.meaning : g.meaning;
      items.push({
        type: "true_false",
        question: "True or false: \u201c" + g.term + "\u201d means " + meaning.replace(/\.$/, "") + ".",
        options: ["True", "False"],
        correctIndex: makeFalse ? 1 : 0,
        rationale: makeFalse
          ? "False. That definition is for \u201c" + other.term + "\u201d (" + g.s.bookTitle + ", " + other.s.number + ")."
          : "True (" + g.s.bookTitle + ", " + g.s.number + " glossary).",
        source: g.s.bookTitle + " " + g.s.number
      });
    }
    // Matching: four glossary terms with their definitions, from the module's sections.
    for (let k = 0; k < (counts.matching || 0); k++) {
      const group = [];
      while (group.length < 4 && e < entries.length) {
        const g = entries[e++];
        if (!group.some((x) => x.term.toLowerCase() === g.term.toLowerCase())) group.push(g);
      }
      if (group.length < 3) { shortfall.matching += 1; continue; }
      items.push({
        type: "matching",
        question: "Match each term with its definition.",
        options: [],
        correctIndex: null,
        pairs: group.map((g) => ({ left: g.term, right: cap(g.meaning) })),
        rationale: "Glossary of " + group[0].s.bookTitle + ", " + Array.from(new Set(group.map((g) => g.s.number))).join(", ") + ".",
        source: group[0].s.bookTitle + " " + group[0].s.number
      });
    }
    const objectives = sections.flatMap((s) => (s.objectives || []).map((o) => ({ o, s })));
    const prompts = objectives.length ? objectives : (fallbackPrompts || []).map((o) => ({ o, s: null }));
    for (let k = 0; k < (counts.short_answer || 0); k++) {
      const p = prompts[k];
      if (!p) { shortfall.short_answer += 1; continue; }
      items.push({
        type: "short_answer",
        question: p.o.replace(/\.$/, "") + ". Explain your reasoning.",
        options: [],
        correctIndex: null,
        rationale: p.s
          ? "Learning objective of " + p.s.bookTitle + ", " + p.s.number + " " + p.s.title + "; grade against that section."
          : "Course outcome; grade against your rubric.",
        source: p.s ? p.s.bookTitle + " " + p.s.number : "Course outcome"
      });
    }
    return { items, shortfall };
  }

  // ---- Simulations: suggest only real, published PhET sims (assets/simulations/phet.json) ----
  let simCatalog = null;
  function loadSimCatalog() {
    if (!simCatalog) {
      simCatalog = fetch("assets/simulations/phet.json")
        .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .catch((err) => { simCatalog = null; throw err; });
    }
    return simCatalog;
  }

  // text: the module's outcomes, section titles and key terms. Returns up to `limit`
  // sims whose title, screens or on-screen words share distinctive words with it.
  async function suggestSimulations(text, limit = 3) {
    let cat;
    try { cat = await loadSimCatalog(); } catch (_) { return []; }
    const SIM_STOP = new Set(["form", "forms", "statement", "statements", "show", "value", "values", "custom", "reset", "net", "unit", "units", "rate", "rates", "line", "lines", "mean", "number", "numbers", "data", "time", "model", "models", "lab", "basics", "intro"]);
    const want = Array.from(new Set(tokens(text, OUTCOME_STOP))).filter((t) => !SIM_STOP.has(t));
    if (!want.length) return [];
    const prepared = cat.sims.map((sim) => ({
      sim,
      title: new Set(tokens(sim.title + " " + (sim.screens || []).join(" "))),
      words: new Set(tokens((sim.words || []).join(" ")))
    }));
    const df = {};
    prepared.forEach((p) => new Set([...p.title, ...p.words]).forEach((t) => { df[t] = (df[t] || 0) + 1; }));
    const idf = (t) => Math.log(1 + prepared.length / (1 + (df[t] || 0)));
    const surface = {};
    String(text).toLowerCase().split(/[^a-z0-9]+/).forEach((w) => { if (w.length >= 3) { const st = stem(w); if (!surface[st]) surface[st] = w; } });
    return prepared
      .map((p) => {
        let score = 0;
        const matched = [];
        want.forEach((t) => {
          if (p.title.has(t)) { score += 3 * idf(t); matched.push(t); }
          else if (p.words.has(t)) { score += idf(t); matched.push(t); }
        });
        const titleHit = want.some((t) => p.title.has(t));
        return { ...p.sim, score, matched: matched.map((t) => surface[t] || t), titleHit };
      })
      // Needs a match in the sim's title or screens, or several distinctive matches in its interface.
      .filter((r) => (r.titleHit && r.matched.length >= 2 && r.score >= 5) || r.matched.length >= 4)
      .sort((x, y) => y.score - x.score)
      .slice(0, limit);
  }

  // ---- Book suggestions: which bundled OpenStax books fit a course (assets/openstax/keywords.json) ----
  let keywordIndex = null;
  function loadKeywordIndex() {
    if (!keywordIndex) keywordIndex = fetch("assets/openstax/keywords.json" + (global.OER_ASSET_VERSION ? "?v=" + global.OER_ASSET_VERSION : ""))
      .then((r) => (r.ok ? r.json() : { books: [] })).catch(() => ({ books: [] }));
    return keywordIndex;
  }
  // text: the course title, description and outcomes. Returns up to `limit` books with a score;
  // weak matches are left out, so a course with no fitting OpenStax book gets none.
  async function suggestBooks(text, { limit = 3, exclude = [] } = {}) {
    const idx = await loadKeywordIndex();
    const words = new Set(tokens(text));
    if (!words.size) return [];
    const scored = (idx.books || []).filter((b) => !exclude.includes(b.slug)).map((b) => {
      let score = 0;
      const hits = [];
      words.forEach((w) => { const v = b.terms[w]; if (v) { score += v; hits.push(w); } });
      // A book whose title shares words with the course gets a lift.
      tokens(b.title).forEach((w) => { if (words.has(w)) score += 0.6; });
      return { slug: b.slug, title: b.title, score, hits };
    }).filter((b) => b.score >= 2 && b.hits.length >= 3).sort((a, b) => b.score - a.score);
    if (!scored.length) return [];
    // Keep books close to the best one, so an unrelated runner-up isn't offered.
    return scored.filter((b) => b.score >= scored[0].score * 0.45).slice(0, limit);
  }

  // Publisher crosswalk: the best sections of one OpenStax book for each chapter of another textbook.
  // chapters: [{ title, text }] (text: the chapter's section titles). Returns, per chapter, up to `limit`
  // sections { number, title, chapter, url, score, strength: "strong" | "partial" | "weak" }, best first.
  async function crosswalk(slug, chapters, limit = 4) {
    const book = await loadOpenStaxBook(slug);
    const sections = ((book && book.sections) || []).filter((s) => s.title && !/^(introduction|key terms|summary|review questions|chapter review)$/i.test(String(s.title).trim()));
    const df = {};
    sections.forEach((s) => {
      const p = prepareSection(s);
      new Set([...p.title, ...p.objectives, ...p.terms, ...p.headings, ...Object.keys(p.counts)]).forEach((t) => { df[t] = (df[t] || 0) + 1; });
    });
    const idf = (t) => Math.log(1 + sections.length / (1 + (df[t] || 0)));
    return (chapters || []).map((ch) => {
      const seq = tokens(ch.title + " " + (ch.text || ""));
      const terms = [...new Set(seq)];
      const bigrams = [];
      for (let k = 0; k + 1 < seq.length; k++) if (seq[k] !== seq[k + 1]) bigrams.push(seq[k] + " " + seq[k + 1]);
      let scored = sections.map((s) => ({ s, r: scoreSection(terms, bigrams, idf, s) })).filter((x) => x.r.score > 0)
        .sort((a, b) => b.r.score - a.r.score);
      // Publisher chapters usually line up with one OpenStax chapter: the one carrying most of the top
      // matches' score gets a boost, and is offered whole when most of its sections match.
      const chapNum = (x) => String(x.s.number || "").split(".")[0];
      const mass = {};
      scored.slice(0, 8).forEach((x) => { mass[chapNum(x)] = (mass[chapNum(x)] || 0) + x.r.score; });
      const lead = Object.entries(mass).sort((a, b) => b[1] - a[1])[0];
      if (lead) scored = scored.map((x) => ({ ...x, adj: x.r.score * (chapNum(x) === lead[0] ? 1.3 : 1) })).sort((a, b) => b.adj - a.adj);
      const top = scored.length ? scored[0].r.score : 1;
      const inLead = lead ? sections.filter((s) => String(s.number || "").split(".")[0] === lead[0]) : [];
      const leadHits = lead ? scored.filter((x) => chapNum(x) === lead[0] && x.r.score >= top * 0.25).length : 0;
      return {
        chapter: ch,
        wholeChapter: lead && inLead.length >= 2 && leadHits >= Math.ceil(inLead.length * 0.6)
          ? { number: lead[0], name: String(inLead[0].chapter || "").replace(new RegExp("^" + lead[0] + "\\s*"), ""), sections: inLead.map((s) => ({ number: s.number, title: s.title })) }
          : null,
        matches: scored.slice(0, limit).map(({ s, r }) => ({
          number: s.number, title: s.title, chapter: s.chapter || "", url: s.url || "", score: Math.round(r.score * 10) / 10,
          strength: r.coverage >= 0.5 && r.score >= top * 0.6 ? "strong" : r.coverage >= 0.25 ? "partial" : "weak"
        }))
      };
    });
  }

  global.OerCoverage = { crosswalk, MIN_READING_WORDS, openStaxIndexReady, openStaxSlugFromUrl, auditCourse, sectionsForSource, buildReviewOutline, catalogSlugForSource, loadOpenStaxBook, sectionsForLabels, buildQuestions, suggestSimulations, suggestBooks, BUNDLED_OPENSTAX, tokens };
})(window);
