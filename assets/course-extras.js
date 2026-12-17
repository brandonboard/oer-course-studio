// Multi-week projects and course materials (ancillaries) for OER Course Studio.
//
// Generated materials are built from the book's own section data (titles,
// learning objectives, headings, key terms, glossary) so they stay tied to the
// assigned reading. With an AI key, the page asks AI to expand them; only
// objectives, headings and key terms are sent, never the book text.
(function (global) {
  "use strict";

  const uid = (p) => p + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const esc = (t) => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  // ---- Multi-week projects ---------------------------------------------------------

  // App assumptions for student time per milestone (editable in the app).
  const MILESTONE_DEFAULTS = {
    proposal: { title: "Proposal", deliverable: "A short proposal: topic, question and plan (about 1 page).", minutes: 60, points: 5 },
    draft: { title: "Draft", deliverable: "A full working draft for feedback.", minutes: 180, points: 10 },
    review: { title: "Peer review", deliverable: "Written feedback on two classmates' drafts.", minutes: 60, points: 5 },
    final: { title: "Final submission", deliverable: "The finished project, revised from feedback.", minutes: 240, points: null } // null: the rubric total
  };

  function defaultMilestones(start, due) {
    const s = Math.min(start, due), d = Math.max(start, due);
    const span = d - s + 1;
    const pick = (key, module) => ({ id: uid("ms"), module, ...MILESTONE_DEFAULTS[key] });
    if (span <= 1) return [pick("final", d)];
    if (span === 2) return [pick("proposal", s), pick("final", d)];
    if (span === 3) return [pick("proposal", s), pick("draft", s + 1), pick("final", d)];
    return [pick("proposal", s), pick("draft", s + Math.floor((span - 1) / 2)), pick("review", d - 1), pick("final", d)];
  }

  function draftRubric(outcomes) {
    const rows = (outcomes || []).slice(0, 5).map((o) => ({
      id: uid("rb"),
      criterion: o.label,
      description: "Demonstrates: " + (o.description || o.label),
      points: 20
    }));
    rows.push({ id: uid("rb"), criterion: "Use of course readings", description: "Accurately draws on and cites the assigned OER readings.", points: 15 });
    rows.push({ id: uid("rb"), criterion: "Clarity and organization", description: "Clear structure, purpose and audience; few errors.", points: 15 });
    return rows;
  }

  function newProject({ title, outcomes, start, due }) {
    return {
      id: uid("proj"),
      title: title || "Course project",
      description: "",
      outcomeIds: (outcomes || []).map((o) => o.id),
      startModule: start,
      dueModule: due,
      milestones: defaultMilestones(start, due),
      rubric: draftRubric(outcomes),
      template: true
    };
  }

  // Open pedagogy project: students make an openly licensed resource for future
  // students, with their own choice of license or a private opt-out.
  const OP_MILESTONES = [
    { key: "choose", title: "Choose a topic and license", deliverable: "Pick a course topic you'll explain for future students, and choose a Creative Commons license for your work, or opt out of public sharing.", minutes: 45, points: 5 },
    { key: "draft", title: "Draft your open resource", deliverable: "A draft explainer, worked example or study guide section based on the assigned OER reading, with attribution for anything you adapt.", minutes: 180, points: 10 },
    { key: "review", title: "Peer review", deliverable: "Feedback on two classmates' drafts: accuracy, clarity for a new student, and attribution.", minutes: 60, points: 5 },
    { key: "publish", title: "Revise and publish", deliverable: "Your revised resource. With your permission and chosen license, it joins the course's open study companion for future students.", minutes: 150, points: null }
  ];
  function newOpenPedagogyProject({ outcomes, start, due, agencyClause }) {
    const s = Math.min(start, due), d = Math.max(start, due);
    const span = d - s + 1;
    const at = [s, s + Math.max(1, Math.floor((span - 1) / 2)), Math.max(s, d - 1), d].map((m) => Math.min(d, m));
    return {
      id: uid("proj"),
      openPedagogy: true,
      title: "Open pedagogy project: a resource for future students",
      description:
        "You'll create a short, openly licensed learning resource that helps next semester's students with one topic from this course, " +
        "grounded in our assigned OER reading. You choose how it's shared." + (agencyClause ? "\n\n" + agencyClause : ""),
      outcomeIds: (outcomes || []).map((o) => o.id),
      startModule: s,
      dueModule: d,
      milestones: OP_MILESTONES.map((m, i) => ({ id: uid("ms"), module: at[i], title: m.title, deliverable: m.deliverable, minutes: m.minutes, points: m.points })),
      rubric: [
        { id: uid("rb"), criterion: "Accuracy", description: "Explains the topic correctly, consistent with the assigned OER reading.", points: 15 },
        { id: uid("rb"), criterion: "Helpful for future students", description: "Clear, approachable and focused on what a new student needs.", points: 15 },
        { id: uid("rb"), criterion: "Attribution and licensing", description: "Credits adapted material correctly (TASL) and states the chosen license or opt-out.", points: 10 },
        { id: uid("rb"), criterion: "Revision from feedback", description: "Final version responds to peer feedback.", points: 10 }
      ],
      template: true
    };
  }

  // Points for a milestone: its own value, or the rubric total for the final one.
  // Blank means: the rubric total for the last milestone, 10 points for the others.
  function milestonePoints(project, milestone) {
    if (milestone.points !== "" && milestone.points !== null && milestone.points !== undefined) {
      const own = parseFloat(milestone.points);
      if (own >= 0) return own;
    }
    const sorted = (project.milestones || []).slice().sort((x, y) => Number(x.module) - Number(y.module));
    if (sorted.length && sorted[sorted.length - 1].id === milestone.id) {
      const total = (project.rubric || []).reduce((t, r) => t + (parseFloat(r.points) || 0), 0);
      return total || 100;
    }
    return 10;
  }

  // ---- Canvas (Common Cartridge 1.3 assignment extension; Canvas reads it on import) ----

  // Due date for a module: the chosen weekday/time in that module's week, counting from
  // the first day of class. Returns an ISO timestamp, or "" without a first day.
  function dueDateFor(mod, settings) {
    if (!settings || !settings.firstDay) return "";
    const first = new Date(settings.firstDay + "T00:00:00");
    if (isNaN(first)) return "";
    // "Weeks 3–4" is due at the end of week 4.
    const nums = String(mod.pacing || "").match(/\d+/g);
    const week = (nums && parseInt(nums[nums.length - 1], 10)) || mod.moduleNumber;
    const start = new Date(first);
    start.setDate(first.getDate() + (week - 1) * 7);
    const want = Number.isInteger(Number(settings.dueWeekday)) ? Number(settings.dueWeekday) : 0;
    const due = new Date(start);
    while (due.getDay() !== want) due.setDate(due.getDate() + 1);
    const [hh, mm] = String(settings.dueTime || "23:59").split(":").map((x) => parseInt(x, 10) || 0);
    due.setHours(hh, mm, 0, 0);
    return due.toISOString();
  }

  function assignmentXml({ id, title, html, points, dueAt, rubricId, submissionTypes = ["online_upload", "online_text_entry"] }) {
    const cdata = (t) => "<![CDATA[" + String(t || "").replace(/]]>/g, "]]]]><![CDATA[>") + "]]>";
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<assignment xmlns="http://www.imsglobal.org/xsd/imscc_extensions/assignment" identifier="' + esc(id) + '">',
      "  <title>" + esc(title) + "</title>",
      '  <text texttype="text/html">' + cdata(html) + "</text>",
      '  <gradable points_possible="' + Number(points || 0) + '">true</gradable>',
      "  <submission_formats>" + submissionTypes.map((t) => '<format type="' + (t === "online_upload" ? "file" : "text") + '"/>').join("") + "</submission_formats>",
      '  <extensions platform="canvas.instructure.com">',
      '    <assignment identifier="' + esc(id) + '">',
      "      <title>" + esc(title) + "</title>",
      dueAt ? "      <due_at>" + esc(dueAt) + "</due_at>" : "",
      "      <points_possible>" + Number(points || 0) + "</points_possible>",
      "      <grading_type>points</grading_type>",
      "      <submission_types>" + submissionTypes.join(",") + "</submission_types>",
      "      <workflow_state>unpublished</workflow_state>",
      rubricId ? "      <rubric_identifierref>" + esc(rubricId) + "</rubric_identifierref>" : "",
      rubricId ? "      <rubric_use_for_grading>true</rubric_use_for_grading>" : "",
      rubricId ? "      <rubric_hide_score_total>false</rubric_hide_score_total>" : "",
      "    </assignment>",
      "  </extensions>",
      "</assignment>"
    ].filter(Boolean).join("\n");
  }

  function discussionXml({ title, html }) {
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<topic xmlns="http://www.imsglobal.org/xsd/imsccv1p1/imsdt_v1p1">',
      "  <title>" + esc(title) + "</title>",
      '  <text texttype="text/html">' + esc(html) + "</text>",
      "</topic>"
    ].join("\n");
  }

  // ---- Rubrics for written work (applied case, written assignment, discussion) ----
  // A rubric is rows of { id, criterion, description, points }; Canvas gets three rating levels per row.
  const DEFAULT_RUBRICS = {
    scenario: [
      ["Accurate use of the reading and data", "Applies the module's concepts and any data correctly.", 4],
      ["Reasoning and analysis", "Explains each step and why it follows; considers alternatives.", 4],
      ["Clear communication", "Organized, concise and readable, with sources cited.", 2]
    ],
    assignment: [
      ["Focus and argument", "Answers the prompt with a clear central claim.", 5],
      ["Use of course readings and evidence", "Supports points with specific, accurately cited evidence from the readings.", 6],
      ["Analysis", "Explains how the evidence supports the claim; goes beyond summary.", 6],
      ["Clarity and mechanics", "Well organized; few errors in grammar, spelling or citation.", 3]
    ],
    discussion: [
      ["Initial post", "Answers the prompt with reasoning and at least one reference to the reading.", 6],
      ["Replies to classmates", "Responds to two classmates with questions, evidence or a different view.", 4]
    ]
  };
  function defaultRubric(kind) {
    return (DEFAULT_RUBRICS[kind] || DEFAULT_RUBRICS.assignment).map(([criterion, description, points]) => ({ id: uid("rb"), criterion, description, points }));
  }
  // An AI-written rubric, cleaned; falls back to the default when it's unusable.
  function normalizeRubric(raw, kind) {
    const rows = (Array.isArray(raw) ? raw : []).map((r) => ({ id: uid("rb"), criterion: String((r && (r.criterion || r.name)) || "").trim(), description: String((r && r.description) || "").trim(), points: Math.max(0, parseFloat(r && r.points) || 0) }))
      .filter((r) => r.criterion && r.points > 0).slice(0, 8);
    return rows.length >= 2 ? rows : defaultRubric(kind);
  }
  const rubricTotal = (rows) => (rows || []).reduce((t, r) => t + (parseFloat(r.points) || 0), 0);
  function rubricTableHtml(rows, heading = "Rubric") {
    if (!(rows || []).length) return "";
    return "<h3>" + esc(heading) + " (" + rubricTotal(rows) + " points)</h3><table border='1' cellpadding='6' style='border-collapse:collapse'><tr><th>Criterion</th><th>What earns full credit</th><th>Points</th></tr>" +
      rows.map((r) => "<tr><td>" + esc(r.criterion) + "</td><td>" + esc(r.description) + "</td><td>" + esc(r.points) + "</td></tr>").join("") + "</table>";
  }
  // Canvas's course_settings/rubrics.xml. rubrics: [{ id, title, rows }]. Each row gets Full / Partial / No credit.
  function rubricsXml(rubrics) {
    const n = (v) => (Math.round((parseFloat(v) || 0) * 100) / 100).toFixed(1);
    const out = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<rubrics xmlns="http://canvas.instructure.com/xsd/cccv1p0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://canvas.instructure.com/xsd/cccv1p0 https://canvas.instructure.com/xsd/cccv1p0.xsd">'
    ];
    rubrics.forEach((rb) => {
      out.push('  <rubric identifier="' + esc(rb.id) + '">',
        "    <read_only>false</read_only>",
        "    <title>" + esc(rb.title) + "</title>",
        "    <reusable>false</reusable>",
        "    <public>false</public>",
        "    <points_possible>" + n(rubricTotal(rb.rows)) + "</points_possible>",
        "    <hide_score_total>false</hide_score_total>",
        "    <free_form_criterion_comments>false</free_form_criterion_comments>",
        "    <criteria>");
      rb.rows.forEach((r, i) => {
        const cid = rb.id + "_c" + (i + 1);
        const pts = parseFloat(r.points) || 0;
        out.push("      <criterion>",
          "        <criterion_id>" + esc(cid) + "</criterion_id>",
          "        <points>" + n(pts) + "</points>",
          "        <description>" + esc(r.criterion) + "</description>",
          "        <long_description>" + esc(r.description || "") + "</long_description>",
          "        <ratings>",
          ...[["Full credit", pts], ["Partial credit", Math.round(pts * 50) / 100], ["No credit", 0]].map(([d, p], k) =>
            "          <rating><description>" + d + "</description><long_description></long_description><points>" + n(p) + "</points><criterion_id>" + esc(cid) + "</criterion_id><id>" + esc(cid + "_r" + (k + 1)) + "</id></rating>"),
          "        </ratings>",
          "      </criterion>");
      });
      out.push("    </criteria>", "  </rubric>");
    });
    out.push("</rubrics>");
    return out.join("\n");
  }

  function rubricHtml(project) {
    const rows = project.rubric || [];
    if (!rows.length) return "";
    const total = rows.reduce((t, r) => t + (parseFloat(r.points) || 0), 0);
    return "<h3>Rubric (" + total + " points)</h3><table border='1' cellpadding='6' style='border-collapse:collapse'><tr><th>Criterion</th><th>Description</th><th>Points</th></tr>" +
      rows.map((r) => "<tr><td>" + esc(r.criterion) + "</td><td>" + esc(r.description) + "</td><td>" + esc(r.points) + "</td></tr>").join("") + "</table>";
  }

  // Milestones that fall in a module, with their project.
  function milestonesForModule(projects, moduleNumber) {
    const out = [];
    (projects || []).forEach((p) => (p.milestones || []).forEach((m) => {
      if (Number(m.module) === Number(moduleNumber)) out.push({ project: p, milestone: m });
    }));
    return out;
  }

  // ---- Course materials (ancillaries) -------------------------------------------------

  const MATERIAL_TYPES = [
    // Lecture slides and notes are delivered in class, so they're instructor-only by default (exported hidden);
    // untick "instructor only" to post them for students.
    { id: "slides", label: "Lecture slides", generate: true, instructorOnly: true },
    { id: "notes", label: "Lecture notes", generate: true, instructorOnly: true },
    { id: "study_guide", label: "Study guide", generate: true },
    { id: "flashcards", label: "Flashcards", generate: true },
    { id: "practice", label: "Practice problems", generate: true, needsAi: true },
    { id: "answer_key", label: "Answer key", instructorOnly: true },
    { id: "video", label: "Video" },
    { id: "homework", label: "Online homework" },
    { id: "test_bank", label: "Test bank", instructorOnly: true },
    { id: "instructor_guide", label: "Instructor guide", instructorOnly: true },
    { id: "other", label: "Other" }
  ];
  const typeInfo = (id) => MATERIAL_TYPES.find((t) => t.id === id) || MATERIAL_TYPES[MATERIAL_TYPES.length - 1];

  // Places to look. These are searches or index pages; nothing is claimed to exist.
  function findSuggestions({ topic, openStaxSlugs }) {
    const q = encodeURIComponent(String(topic || "").slice(0, 80));
    const out = [];
    (openStaxSlugs || []).forEach((slug) => out.push({
      label: "OpenStax instructor resources (slides, test bank, answer guide; some need an instructor account)",
      url: "https://openstax.org/details/books/" + slug
    }));
    out.push({ label: "OER Commons search", url: "https://oercommons.org/search?f.search=" + q });
    out.push({ label: "LibreTexts ADAPT (open homework)", url: "https://adapt.libretexts.org" });
    out.push({ label: "MyOpenMath (open math homework)", url: "https://www.myopenmath.com" });
    out.push({ label: "Khan Academy search (videos)", url: "https://www.khanacademy.org/search?page_search_query=" + q });
    return out;
  }

  // sections: from OerCoverage.sectionsForLabels (number, title, url, objectives, headings, terms, glossary, bookTitle, book)
  function attributionFor(sections) {
    const books = new Map();
    sections.forEach((s) => {
      const lic = s.book && s.book.license ? s.book.license : "";
      books.set(s.bookTitle, lic);
    });
    return Array.from(books.entries()).map(([title, lic]) =>
      "Adapted from " + title + (lic ? ", licensed " + lic : "") + ". Content outline drawn from the book's section titles, objectives and key terms."
    );
  }

  function slideOutline(mod, sections, outcomes) {
    const slides = [];
    slides.push({ title: "Module " + mod.moduleNumber + ": " + mod.title, bullets: sections.map((s) => "Reading: " + s.bookTitle + " " + s.number + " " + s.title), notes: "" });
    const objectives = sections.flatMap((s) => s.objectives || []);
    const goals = objectives.length ? objectives : (outcomes || []).map((o) => o.description || o.label);
    if (goals.length) slides.push({ title: "By the end of this module, you will be able to", bullets: goals.slice(0, 6), notes: "" });
    sections.forEach((s) => {
      const heads = (s.headings || []).filter(Boolean);
      slides.push({
        title: s.number + " " + s.title,
        bullets: heads.length ? heads.slice(0, 6) : (s.objectives || []).slice(0, 5),
        notes: "Section headings from the reading. Add your examples and explanations." + (s.url ? " Reading: " + s.url : "")
      });
      const gl = (s.glossary || []).slice(0, 6);
      if (gl.length) slides.push({ title: "Key terms: " + s.title, bullets: gl.map(([t, d]) => t + ": " + d), notes: "Definitions from the book's glossary." });
      else if ((s.terms || []).length) slides.push({ title: "Key terms: " + s.title, bullets: s.terms.slice(0, 8), notes: "" });
    });
    const allGloss = sections.flatMap((s) => (s.glossary || []).map((g) => g));
    if (allGloss.length >= 4) {
      const [term, def] = allGloss[0];
      const options = [term, ...allGloss.slice(1, 4).map((g) => g[0])].sort();
      slides.push({ title: "Check your understanding", bullets: ["Which term matches: “" + def + "”?", ...options.map((o, i) => String.fromCharCode(65 + i) + ". " + o)], notes: "Answer: " + term });
    }
    if (goals.length) slides.push({ title: "Before next class", bullets: goals.slice(0, 4).map((g) => "Can you " + g.charAt(0).toLowerCase() + g.slice(1).replace(/\.$/, "") + "?"), notes: "" });
    slides.push({ title: "Attribution", bullets: attributionFor(sections), notes: "" });
    return slides;
  }

  function notesHtml(mod, sections, outcomes, kind) {
    const parts = [];
    const study = kind === "study_guide";
    parts.push("<h1>" + esc((study ? "Study guide" : "Lecture notes") + " — Module " + mod.moduleNumber + ": " + mod.title) + "</h1>");
    const goals = sections.flatMap((s) => s.objectives || []);
    if (goals.length || (outcomes || []).length) {
      parts.push("<h2>" + (study ? "Check yourself: can you…" : "Learning objectives") + "</h2><ul>" +
        (goals.length ? goals : outcomes.map((o) => o.description || o.label)).map((g) => "<li>" + esc(study ? g.charAt(0).toLowerCase() + g.slice(1).replace(/\.$/, "") + "?" : g) + "</li>").join("") + "</ul>");
    }
    sections.forEach((s) => {
      parts.push("<h2>" + esc(s.number + " " + s.title) + "</h2>");
      if (s.url) parts.push("<p>Reading: <a href='" + esc(s.url) + "'>" + esc(s.bookTitle + " " + s.number + " " + s.title) + "</a></p>");
      if ((s.headings || []).length) parts.push("<h3>" + (study ? "Main ideas to review" : "Outline") + "</h3><ul>" + s.headings.slice(0, 10).map((h) => "<li>" + esc(h) + "</li>").join("") + "</ul>");
      const gl = s.glossary || [];
      if (gl.length) parts.push("<h3>Key terms</h3><dl>" + gl.map(([t, d]) => "<dt><strong>" + esc(t) + "</strong></dt><dd>" + esc(d) + "</dd>").join("") + "</dl>");
      else if ((s.terms || []).length) parts.push("<h3>Key terms</h3><p>" + esc(s.terms.slice(0, 15).join(", ")) + "</p>");
      if (study && s.url) parts.push("<p><strong>Practice:</strong> work the exercises at the end of <a href='" + esc(s.url) + "'>section " + esc(s.number) + "</a>.</p>");
      if (!study) parts.push("<p><em>[Add your explanations, worked examples and discussion questions here.]</em></p>");
    });
    parts.push("<p style='font-size:0.85em;color:#555'>" + attributionFor(sections).map(esc).join("<br>") + "</p>");
    return parts.join("\n");
  }

  // Cards come from the book's glossary: the section's own entries, or (for books that keep
  // their glossary elsewhere) book glossary entries for the section's listed key terms.
  function flashcards(sections) {
    const seen = new Set();
    const cards = [];
    const add = (t, d) => { if (t && d && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); cards.push([t, d]); } };
    sections.forEach((s) => {
      (s.glossary || []).forEach(([t, d]) => add(t, d));
      const terms = new Set((s.terms || []).map((x) => String(x).toLowerCase()));
      if (terms.size && s.book && Array.isArray(s.book.sections)) {
        s.book.sections.forEach((x) => (x.glossary || []).forEach(([t, d]) => { if (terms.has(String(t).toLowerCase())) add(t, d); }));
      }
    });
    return cards;
  }

  // Builds a material without AI. Returns null when the book has nothing to build from.
  function generateMaterial(kind, mod, sections, outcomes) {
    const base = { id: uid("mat"), type: kind, source: "generated", draft: true, createdAt: new Date().toISOString(), minutes: "", instructorOnly: Boolean(typeInfo(kind).instructorOnly) };
    if (kind === "slides") {
      const slides = global.SlideDesign ? global.SlideDesign.localDeck(mod, sections, outcomes, "", mod.cleanTitle) : slideOutline(mod, sections, outcomes);
      return { ...base, title: "Slides: Module " + mod.moduleNumber, slides };
    }
    if (kind === "notes" || kind === "study_guide") {
      if (!sections.length && !(outcomes || []).length) return null;
      return { ...base, title: (kind === "notes" ? "Lecture notes" : "Study guide") + ": Module " + mod.moduleNumber, html: notesHtml(mod, sections, outcomes, kind) };
    }
    if (kind === "flashcards") {
      const cards = flashcards(sections);
      if (!cards.length) return null;
      return { ...base, title: "Flashcards: Module " + mod.moduleNumber + " (" + cards.length + " terms)", cards };
    }
    return null;
  }

  // Prompt for AI expansion. Only titles, objectives, headings and key terms are sent.
  function aiPrompt(kind, mod, sections, outcomes, course, opts = {}) {
    const ctx =
      "Course: " + course + "\nModule " + mod.moduleNumber + ": " + mod.title + "\n" +
      "Outcomes: " + (outcomes || []).map((o) => o.description || o.label).join(" | ") + "\n" +
      sections.map((s) => "Reading " + s.bookTitle + " " + s.number + " " + s.title +
        (s.objectives?.length ? "\n  Objectives: " + s.objectives.join(" | ") : "") +
        (s.headings?.length ? "\n  Headings: " + s.headings.slice(0, 10).join(" | ") : "") +
        (s.terms?.length ? "\n  Key terms: " + s.terms.slice(0, 20).join(", ") : "")).join("\n") +
      "\nStay within what this reading covers.\n";
    if (kind === "slides") return ctx + 'Write a lecture slide deck (10-16 slides). Return JSON {"slides":[{"title":"...","bullets":["..."],"notes":"speaker notes"}]}. Max 6 short bullets per slide.';
    if (kind === "notes") return ctx + (opts.lectureMinutes ? "The lecture is about " + opts.lectureMinutes + " minutes long; size the notes to fit. " : "") + 'Write instructor lecture notes with explanations and 2 worked examples. Return JSON {"html":"<h2>…</h2><p>…</p>"} using only h2,h3,p,ul,ol,li,strong,em.';
    if (kind === "study_guide") return ctx + 'Write a student study guide: main ideas, key terms in plain language, 5 self-check questions. Return JSON {"html":"…"} using only h2,h3,p,ul,ol,li,strong,em.';
    if (kind === "flashcards") return ctx + 'Write 12-20 flashcards for this reading\'s key terms and ideas: a term or short question on the front, a plain-language definition or answer (under 35 words) on the back. Return JSON {"cards":[{"front":"...","back":"..."}]}.';
    if (kind === "practice") return ctx + (opts.part ? "This is part " + opts.part.n + " of " + opts.part.of + " of the practice set: " + (opts.part.n === 1 ? "start with the basics." : "harder, multi-step problems.") + (opts.part.avoid && opts.part.avoid.length ? " Don't repeat these problems: " + opts.part.avoid.map((x) => '"' + String(x).slice(0, 120) + '"').join("; ") + "." : "") + " " : "") + 'Write ' + (opts.count || 8) + ' practice problems of increasing difficulty with full worked solutions (keep each solution under 120 words). Each must have an answer a quiz can check: a number (answerType "numeric", with "answer" and an allowed "tolerance" for rounding), a choice among 4 options (answerType "multiple_choice", with "choices" and the 0-based index "correct"), or a short word or phrase (answerType "short_answer", with every acceptable spelling in "accepted"). Prefer numeric for calculations. Return JSON {"problems":[{"problem":"...","answerType":"numeric","answer":12.5,"tolerance":0.05,"solution":"..."},{"problem":"...","answerType":"multiple_choice","choices":["...","...","...","..."],"correct":2,"solution":"..."}]}.';
    return null;
  }

  function practiceAnswer(p) {
    if (p.answerType === "numeric" && p.answer != null) return String(p.answer) + (p.tolerance ? " (±" + p.tolerance + ")" : "");
    if (p.answerType === "multiple_choice" && Array.isArray(p.choices)) return p.choices[p.correct || 0] || "";
    if (p.answerType === "short_answer" && (p.accepted || []).length) return p.accepted.join(" / ");
    return "";
  }
  function practiceHtml(problems, withSolutions) {
    return "<ol>" + problems.map((p) => "<li><p>" + esc(p.problem) + "</p>" +
      (!withSolutions && p.answerType === "multiple_choice" && Array.isArray(p.choices) ? "<ol type='A'>" + p.choices.map((c) => "<li>" + esc(c) + "</li>").join("") + "</ol>" : "") +
      (withSolutions && practiceAnswer(p) ? "<p><strong>Answer:</strong> " + esc(practiceAnswer(p)) + "</p>" : "") +
      (withSolutions ? "<p><strong>Solution:</strong> " + esc(p.solution) + "</p>" : "") + "</li>").join("") + "</ol>";
  }

  // Sanitizes AI-written HTML to a small set of tags.
  function cleanHtml(html) {
    const doc = new DOMParser().parseFromString("<body>" + String(html || "") + "</body>", "text/html");
    const allowed = new Set(["H2", "H3", "P", "UL", "OL", "LI", "STRONG", "EM", "DL", "DT", "DD", "BR"]);
    const walk = (el) => {
      [...el.children].forEach((c) => {
        walk(c);
        if (!allowed.has(c.tagName)) c.replaceWith(...c.childNodes);
        else [...c.attributes].forEach((a) => c.removeAttribute(a.name));
      });
    };
    walk(doc.body);
    return doc.body.innerHTML;
  }

  // ---- Downloads -------------------------------------------------------------------------

  function loadPptx() {
    if (global.PptxGenJS) return Promise.resolve(global.PptxGenJS);
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js";
      s.onload = () => (global.PptxGenJS ? resolve(global.PptxGenJS) : reject(new Error("PowerPoint library didn't load")));
      s.onerror = () => reject(new Error("Couldn't load the PowerPoint library"));
      document.head.appendChild(s);
    });
  }

  // Designed decks (assets/slide-design.js) when available; the plain layout otherwise.
  async function slidesToPptxBlob(item, theme, meta) {
    if (global.SlideDesign) return global.SlideDesign.renderPptx(item.slides || [], theme || item.theme || {}, meta || { title: item.title });
    const Pptx = await loadPptx();
    const pptx = new Pptx();
    pptx.layout = "LAYOUT_WIDE";
    (item.slides || []).forEach((sl, i) => {
      const slide = pptx.addSlide();
      slide.background = { color: "FFFFFF" };
      slide.addText(sl.title || "", { x: 0.6, y: 0.4, w: 12.1, h: 1.0, fontSize: i === 0 ? 34 : 28, bold: true, color: "1E1B4B", fontFace: "Calibri" });
      const bullets = (sl.bullets || []).filter(Boolean);
      if (bullets.length) {
        slide.addText(bullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })), {
          x: 0.8, y: 1.6, w: 11.8, h: 5.3, fontSize: bullets.length > 5 ? 18 : 22, color: "1F2937", fontFace: "Calibri", valign: "top", paraSpaceAfter: 6
        });
      }
      if (sl.notes) slide.addNotes(sl.notes);
    });
    return pptx.write({ outputType: "blob" });
  }

  function pageHtml(title, body) {
    return "<!DOCTYPE html><html lang='en'><head><meta charset='UTF-8'><title>" + esc(title) +
      "</title><style>body{font-family:system-ui,sans-serif;max-width:800px;margin:1.5rem auto;padding:0 1rem;line-height:1.6;color:#0f172a}dt{margin-top:.5rem}</style></head><body>" +
      body + "</body></html>";
  }

  function flashcardsCsv(cards) {
    const q = (t) => '"' + String(t).replace(/"/g, '""') + '"';
    return cards.map(([t, d]) => q(t) + "," + q(d)).join("\n");
  }

  function flashcardsHtml(item) {
    return "<h1>" + esc(item.title) + "</h1><table border='1' cellpadding='6' style='border-collapse:collapse'>" +
      (item.cards || []).map(([t, d]) => "<tr><th style='text-align:left;vertical-align:top'>" + esc(t) + "</th><td>" + esc(d) + "</td></tr>").join("") + "</table>";
  }

  // Student-facing HTML for a material (for the module page / LMS export).
  function materialBodyHtml(item) {
    if (item.html) return item.html;
    if (item.cards) return flashcardsHtml(item);
    if (item.problems) return "<h1>" + esc(item.title) + "</h1>" + practiceHtml(item.problems, false);
    if (item.slides && global.SlideDesign) return "<h1>" + esc(item.title) + "</h1>" + item.slides.map((sl) => { const x = global.SlideDesign.slideText(sl); return "<h2>" + esc(x.title) + "</h2><ul>" + x.lines.map((b) => "<li>" + esc(b) + "</li>").join("") + "</ul>"; }).join("");
    if (item.slides) return "<h1>" + esc(item.title) + "</h1>" + item.slides.map((s) => "<h2>" + esc(s.title) + "</h2><ul>" + (s.bullets || []).map((b) => "<li>" + esc(b) + "</li>").join("") + "</ul>").join("");
    return "";
  }

  global.CourseExtras = {
    uid, esc, MILESTONE_DEFAULTS, defaultMilestones, draftRubric, newProject, milestonesForModule,
    newOpenPedagogyProject, milestonePoints, dueDateFor, assignmentXml, discussionXml, rubricHtml,
    defaultRubric, normalizeRubric, rubricTotal, rubricTableHtml, rubricsXml,
    MATERIAL_TYPES, typeInfo, findSuggestions, generateMaterial, aiPrompt, cleanHtml, practiceHtml,
    slidesToPptxBlob, pageHtml, flashcardsCsv, flashcardsHtml, materialBodyHtml
  };
})(window);
