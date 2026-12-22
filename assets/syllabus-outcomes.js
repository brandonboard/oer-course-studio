/*
 * Reads the outcomes an instructor's syllabus lists, word for word. find() reads the list from the text.
 * match() checks the AI's reply against the syllabus, so an import keeps every listed outcome as written, one
 * each, in the syllabus's order, whatever the AI merged, reworded, left out or added.
 * Exposes window.SyllabusOutcomes.
 */
(function (global) {
  "use strict";
  const VERBS = new Set(("act adapt administer adopt analyze analyse apply appraise appreciate arrange articulate assemble assess associate attribute build calculate calibrate categorize characterize choose cite clarify classify collaborate collect combine communicate compare compile complete compose compute conduct construct contrast convert convey correlate create critique debate deconstruct deduce defend define demonstrate derive describe design detect determine develop devise diagnose diagram differentiate discover discriminate discuss display distinguish document draft draw edit employ engage estimate evaluate examine execute exhibit experiment explain explore express extend formulate gain gather generate give graph identify illustrate implement incorporate infer inspect install integrate interact interpret investigate judge justify know label learn list locate maintain manage manipulate measure model modify monitor name navigate observe operate organize outline participate perform plan practice predict prepare present prioritize produce propose prove provide question read recall recite recognize recommend record reflect relate repair report research resolve respond revise role-play schedule select set show simplify sketch solve sort speak state structure summarize support synthesize test trace track transfer translate troubleshoot understand use utilize validate value verify visualize weigh work write").split(" "));
  const BULLET = /^(?:\(?\d{1,2}[.):]|\(?[a-zA-Z][.)]|[-–—*•●○▪◦·‣]|(?:C?S?LO|CO)\s*#?\d+\s*[:.\-–]?)\s*(?=\S)/;
  const HEADING = /\b(?:learning\s+outcomes?|course\s+outcomes?|student\s+outcomes?|course\s+objectives?|learning\s+objectives?|student\s+objectives?|course\s+competencies|course\s+goals)\b[^\n:.;]{0,60}:?|\b(?:students?|learners?|you)\s+(?:will|should)\s+(?:be\s+able\s+to\b\s*(?:do\s+the\s+following)?|)\s*:|\bable\s+to\s*:/gi;
  // Lists that belong to something else: the program, the college, one week.
  const NOT_COURSE = /\b(?:program(?:me)?|general\s+education|gen\s*ed|institutional|college-?wide|college|degree|week(?:ly)?|module|unit|chapter|lesson)(?:'s|s)?\s+(?:student\s+)?(?:level\s+)?(?:learning\s+)?(?:outcomes?|objectives?|goals|competencies)/i;
  const first = (s) => (String(s).trim().match(/^[A-Za-z-]+/) || [""])[0].toLowerCase();
  const isVerb = (s) => VERBS.has(first(s).replace(/ly$/, "")) || VERBS.has((String(s).trim().split(/\s+/)[1] || "").toLowerCase()) && /ly$/.test(first(s));
  const LEAD = /^(?:(?:(?:course|student)\s+)?(?:learning\s+)?(?:outcomes?|objectives?)\s+)?(?:upon[^,:]{0,80},\s*)?(?:the\s+)?(?:students?|learners?|you)\s+(?:will|should|can)\s+(?:be\s+able\s+to\s+)?/i;
  // A heading and "…the student will be able to:" run together with the first outcome (PDF and Word text): drop them.
  const INTRO = /^(?:.{0,240}?\b)?(?:(?:be\s+)?able\s+to(?:\s+do\s+the\s+following)?|(?:students?|learners?|you)\s+will(?:\s+learn\s+to)?|learn\s+to)\s*:\s*(?=\S)/i;
  const HEAD = /^(?:(?:course|student|general)\s+)*(?:learning\s+)?(?:outcomes?|objectives?|competencies|goals)\s*:\s*(?=\S)/i;
  const clean = (s) => String(s || "").replace(/\s+/g, " ").trim().replace(INTRO, "").replace(HEAD, "").replace(LEAD, "").trim().replace(BULLET, "").replace(/^and\s+/i, "").replace(/[;,]\s*(?:and|or)?\s*$/i, "").trim();
  const okLength = (s) => s.length >= 8 && s.length <= 400;

  function itemsIn(block) {
    const lines = block.split(/\r?\n/).map((l) => l.trim());
    // Skip what introduces the list.
    let i = 0;
    while (i < lines.length && i < 6 && !BULLET.test(lines[i]) && (!lines[i] || /:$/.test(lines[i]) || (/\bable to\b|\bfollowing\b|\bcompletion\b/i.test(lines[i]) && !isVerb(lines[i].replace(LEAD, "")) && !/;/.test(lines[i])))) i++;
    const body = lines.slice(i);
    const start = body.find(Boolean) || "";

    if (BULLET.test(start)) {
      const out = [];
      for (const l of body) {
        if (!l) continue;
        if (BULLET.test(l)) out.push(l);
        else if (out.length && /^[a-z(]/.test(l) && !/[.;]$/.test(out[out.length - 1])) out[out.length - 1] += " " + l;
        else break;
      }
      // One long line (PDF text) with the numbers inside it.
      if (out.length < 3 && /^\(?1[.)]/.test(start)) {
        const flat = body.join(" ");
        const parts = [];
        let at = 0;
        for (let n = 1; n < 40; n++) {
          const m = new RegExp("(?:^|\\s)\\(?" + (n + 1) + "[.)]\\s").exec(flat.slice(at));
          if (!m) { parts.push(flat.slice(at).replace(/^\s*\(?\d+[.)]\s*/, "").replace(/([a-z)]{2,}[.;])\s.*$/, "$1")); break; }
          parts.push(flat.slice(at, at + m.index).replace(/^\s*\(?\d+[.)]\s*/, ""));
          at += m.index;
        }
        if (parts.length > out.length) return parts.map(clean).filter(okLength);
      }
      return out.map(clean).filter(okLength);
    }

    // "define…; identify…; explain… ." across lines or in one paragraph, ending at the first full stop.
    const flat = body.join(" ").replace(/\s+/g, " ");
    const semi = flat.split(";");
    if (semi.length >= 3 && !/[.!?]\s+[A-Z]/.test(semi[0]) && semi[0].length <= 400) {
      const out = [];
      for (const part of semi) {
        const end = part.match(/^(.*?[a-z)]{2,})\.(?:\s|$)/);
        out.push(clean(end ? end[1] : part));
        if (end) break;
      }
      const items = out.filter(okLength);
      if (items.length >= 3 && items.filter(isVerb).length >= items.length * 0.6) return items;
    }

    // One outcome per line, no bullets.
    const out = [];
    for (const l of body) {
      if (!l) continue;
      const t = l.replace(LEAD, "");
      if (isVerb(t) && !(out.length && /^[a-z]/.test(l) && /\b(?:and|or|to|of|the|a|in|for|with|by),?$/i.test(out[out.length - 1]))) out.push(t);
      else if (out.length && /^[a-z(]/.test(l) && !/[.;]$/.test(out[out.length - 1])) out[out.length - 1] += " " + l;
      else break;
    }
    return out.map(clean).filter(okLength);
  }

  // Every list the syllabus gives for the course: [{ kind: "outcomes" | "objectives", items }].
  function lists(text) {
    const t = String(text || "");
    const out = [];
    let m;
    HEADING.lastIndex = 0;
    while ((m = HEADING.exec(t))) {
      const lineStart = t.lastIndexOf("\n", m.index) + 1;
      const before = t.slice(Math.max(lineStart, m.index - 60), m.index + m[0].length);
      if (NOT_COURSE.test(before) && !/\bcourse\s+(?:student\s+)?(?:learning\s+)?(?:outcomes?|objectives?)/i.test(before)) continue;
      const items = [...new Set(itemsIn(t.slice(m.index + m[0].length, m.index + m[0].length + 9000)))].slice(0, 40);
      // The heading and its "students will be able to:" line both lead to the same list.
      if (items.length < 2 || out.some((l) => l.items.some((x) => x === items[0] && l.items.includes(items[items.length - 1])))) continue;
      out.push({ kind: /objective|competenc/i.test(m[0]) ? "objectives" : "outcomes", items });
    }
    return out;
  }
  // Some syllabi list a few broad course outcomes and, separately, the more specific learning objectives.
  // main: the list modules are built from; goals: the broad outcomes above it, when the syllabus has both.
  function read(text) {
    const all = lists(text);
    const outcomes = all.find((l) => l.kind === "outcomes"), objectives = all.find((l) => l.kind === "objectives" && l.items.length >= 3);
    if (outcomes && objectives) return { main: objectives.items, goals: outcomes.items };
    const only = all.find((l) => l.items.length >= 3);
    return { main: only ? only.items : [], goals: [] };
  }
  const find = (text) => read(text).main;

  const norm = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const wordsOf = (s) => new Set(norm(s).split(" ").filter((w) => w.length > 2));
  const share = (a, b) => { const A = wordsOf(a), B = wordsOf(b); let k = 0; A.forEach((w) => { if (B.has(w)) k++; }); return A.size && B.size ? k / Math.max(A.size, B.size) : 0; };
  // As it's written, with a capital first letter.
  const tidy = (s) => { const t = clean(s); return t.charAt(0).toUpperCase() + t.slice(1); };

  // nodes: the AI's outcomes ({ description, … }). Returns { items: [{ node (or null), description, original,
  // inDoc }], extras: outcomes the AI quoted from elsewhere in the document, listed: whether a list was found }.
  // goals: broad outcomes the syllabus lists separately (quoted by the AI when the app couldn't find the list).
  function match(nodes, text, aiGoals = []) {
    const doc = " " + norm(text) + " ";
    const { main: listed, goals: found } = read(text);
    const quoted = (d) => { const q = norm(d); return q.split(" ").length >= 2 && doc.includes(" " + q + " "); };
    const own = (n) => { const inDoc = quoted(n.description); return { node: n, description: inDoc ? tidy(n.description) : String(n.description || "").trim(), original: inDoc ? clean(n.description) : "", inDoc }; };
    const isMain = (g) => listed.some((l) => norm(l) === norm(g));
    const quotedGoals = (Array.isArray(aiGoals) ? aiGoals : []).map(String).filter((g) => quoted(g));
    const goals = (found.length ? found : quotedGoals.length >= 2 && !quotedGoals.every(isMain) ? quotedGoals : []).map(tidy);
    if (listed.length < 3) {
      // Without a list the app can read, an AI outcome that's really one of the broad ones isn't taught twice.
      const rest = goals.length ? nodes.filter((n) => !goals.some((g) => norm(g) === norm(n.description))) : nodes;
      return rest.length >= 3 ? { items: rest.map(own), extras: [], listed: false, goals } : { items: nodes.map(own), extras: [], listed: false, goals: [] };
    }
    const used = new Set();
    const items = listed.map((item) => {
      let best = -1, score = 0.6;
      nodes.forEach((n, i) => {
        if (used.has(i)) return;
        const s = norm(n.description) === norm(item) ? 2 : share(n.description, item);
        if (s > score) { best = i; score = s; }
      });
      if (best >= 0) used.add(best);
      return { node: best >= 0 ? nodes[best] : null, description: tidy(item), original: item, inDoc: true };
    });
    const inList = " " + listed.map(norm).join(" | ") + " ";
    const extras = nodes.filter((n, i) => !used.has(i) && quoted(n.description) && !inList.includes(" " + norm(n.description) + " ") && !listed.some((l) => share(l, n.description) >= 0.5) && !goals.some((g) => share(g, n.description) >= 0.5)).map((n) => tidy(n.description));
    return { items, extras: [...new Set(extras)], listed: true, goals };
  }

  global.SyllabusOutcomes = { find, read, match, tidy };
})(window);
