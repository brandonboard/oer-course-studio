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
  // Each milestone makes a piece of the final product; `feeds` tells students how they'll use it there.
  const MILESTONE_DEFAULTS = {
    proposal: { title: "Proposal", deliverable: "A short proposal: topic, question and plan (about 1 page).", minutes: 60, points: 5, feeds: "Your topic, question and plan set the direction for everything after it." },
    draft: { title: "Draft", deliverable: "A full working draft for feedback.", minutes: 180, points: 10, feeds: "You'll revise this draft into the final product." },
    review: { title: "Peer review", deliverable: "Written feedback on two classmates' drafts.", minutes: 60, points: 5, feeds: "Use the feedback you get to revise your own draft." },
    final: { title: "Final submission", deliverable: "The finished project, revised from feedback.", minutes: 240, points: null } // null: the rubric total
  };

  // The draft milestone when students choose their format: made in that format, not as a paper first.
  const FORMAT_DRAFT = "A working draft in the format you chose: draft pages, a script with a rough cut, or sample slides. It should have all your main points and evidence.";
  function defaultMilestones(start, due, anyFormat = false) {
    const s = Math.min(start, due), d = Math.max(start, due);
    const span = d - s + 1;
    const pick = (key, module) => ({ id: uid("ms"), module, ...MILESTONE_DEFAULTS[key],
      ...(anyFormat && key === "proposal" ? { deliverable: "A short proposal: topic, question, plan and the format you'll use (about 1 page, or 2 minutes recorded)." } : {}),
      ...(anyFormat && key === "draft" ? { deliverable: FORMAT_DRAFT } : {}) });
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
      "  <submission_formats>" + [...new Set(submissionTypes.map((t) => (t === "online_upload" || t === "media_recording" ? "file" : t === "online_url" ? "url" : "text")))].map((f) => '<format type="' + f + '"/>').join("") + "</submission_formats>",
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
    return "<h2>" + esc(heading) + " (" + rubricTotal(rows) + " points)</h2><table border='1' cellpadding='6' style='border-collapse:collapse'><tr><th scope='col'>Criterion</th><th scope='col'>What earns full credit</th><th scope='col'>Points</th></tr>" +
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

  // ---- Choice of format (Universal Design for Learning) ----------------------------------------
  // A project's final product can be shown in a format each student chooses. Each format takes about the same
  // effort, works with a phone or computer and free tools, and carries its accessibility requirement.
  const FORMAT_LIBRARY = [
    { id: "paper", label: "Written report or paper", deliverable: "About 1,500–2,000 words, with sources cited", access: "" },
    { id: "video", label: "Video or recorded presentation", deliverable: "8–10 minutes", access: "Add captions or a transcript" },
    { id: "podcast", label: "Podcast or audio essay", deliverable: "10–12 minutes", access: "Include a transcript" },
    { id: "visual", label: "Infographic, poster or slide deck", deliverable: "One poster, or 10–15 slides with speaker notes", access: "Describe every image (alt text)" },
    { id: "teach", label: "Teaching guide or lesson", deliverable: "A lesson and materials a classmate could learn from, with an answer key", access: "" },
    { id: "solutions", label: "Worked problem set", deliverable: "6–8 original problems with complete worked solutions", access: "" },
    { id: "web", label: "Website, story map or interactive", deliverable: "A shared link, with a short written overview", access: "Make sure it works with a keyboard" },
    { id: "propose", label: "Propose your own format", deliverable: "Describe your idea to the instructor by the first milestone; it needs approval before you start", access: "" }
  ];
  const COMMUNICATION_CRITERION = "Communication in the chosen format";
  // Formats that suit the subject: a problem set for quantitative courses, a website or story map for the
  // social sciences and humanities, a teaching guide for education and health.
  function formatsFor(courseText) {
    const t = String(courseText || "").toLowerCase();
    const ids = ["paper", "video", "visual"];
    if (/\b(math|mth|calculus|statistic|physics|chem|accounting|finance|economics|engineering)/.test(t)) ids.push("solutions");
    else if (/\b(history|geograph|sociology|anthropolog|political|art|english|literature|humanities)/.test(t)) ids.push("web");
    else if (/\b(education|nursing|health|biology|psychology|early childhood)/.test(t)) ids.push("teach");
    else ids.push("podcast");
    ids.push("propose");
    return ids.map((id) => ({ ...FORMAT_LIBRARY.find((f) => f.id === id) }));
  }
  // Turns format choice on or off for a project. On: the subject's formats (unless it has its own) and a
  // rubric criterion for communicating in the chosen format, so the other criteria grade the thinking.
  function withFormatChoice(project, on, courseText) {
    const rubric = (project.rubric || []).filter((r) => r.criterion !== COMMUNICATION_CRITERION);
    // Suggested milestones nobody has edited follow the choice; anything else is left alone.
    const mine = (list) => (list || []).map((m) => [m.title, m.deliverable].join("|")).join("||");
    const untouched = mine(project.milestones) === mine(defaultMilestones(project.startModule, project.dueModule, !on));
    const fresh = untouched ? defaultMilestones(project.startModule, project.dueModule, on) : [];
    const milestones = untouched ? project.milestones.map((m, i) => ({ ...m, deliverable: fresh[i].deliverable })) : project.milestones;
    if (!on) return { ...project, milestones, formatChoice: { ...(project.formatChoice || {}), on: false }, rubric };
    const total = rubric.reduce((t, r) => t + (parseFloat(r.points) || 0), 0);
    const pts = Math.max(5, Math.round((total || 50) * 0.15 / 5) * 5);
    return {
      ...project,
      milestones,
      formatChoice: { on: true, formats: (project.formatChoice && (project.formatChoice.formats || []).length) ? project.formatChoice.formats : formatsFor(courseText) },
      rubric: [...rubric, { id: uid("rb"), criterion: COMMUNICATION_CRITERION, description: "Clear, well organized and suited to its audience in the chosen format; meets that format's length and accessibility requirements.", points: pts }]
    };
  }
  // ---- Social annotation (off unless an instructor turns it on for a module): students mark up the reading together ----
  const ANNOTATION_TOOLS = ["Hypothesis", "Perusall", "Another tool"];
  const ANNOTATION_DEFAULT = { on: true, tool: "Hypothesis", points: 5, minutes: 30, instructions:
    "As you read, add at least three annotations for your classmates: one question you have, one connection to something else you know, and one place where the reading surprised you or could be clearer. Then reply to at least two classmates' annotations." };
  const annotationOn = (mod) => Boolean(mod && mod.annotation && mod.annotation.on);
  function annotationText(mod) {
    const a = { ...ANNOTATION_DEFAULT, ...(mod.annotation || {}) };
    return [a.instructions, a.tool && a.tool !== "Another tool" ? "Use " + a.tool + "." : "", "Submit a link to one of your annotations, or a sentence or two on what you added."].filter(Boolean);
  }
  const annotationHtml = (mod, readingsLink) => (readingsLink ? "<p><strong>Reading:</strong> <a href='" + readingsLink + "'>Module " + mod.moduleNumber + " Readings</a></p>" : "") + annotationText(mod).map((t) => "<p>" + esc(t) + "</p>").join("");

  // A project description as HTML: blank lines between paragraphs, "- " lines as a list, "Heading:" lines bold.
  function descriptionHtml(text) {
    return String(text || "").split(/\n\s*\n/).map((block) => {
      const out = [];
      let items = [];
      const flush = () => { if (items.length) out.push("<ul>" + items.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>"); items = []; };
      block.split("\n").map((l) => l.trim()).filter(Boolean).forEach((l) => {
        if (/^[-•]\s+/.test(l)) { items.push(l.replace(/^[-•]\s+/, "")); return; }
        flush();
        out.push(/^[A-Z][^.:]{2,40}:$/.test(l) ? "<p><strong>" + esc(l.slice(0, -1)) + "</strong></p>" : "<p>" + esc(l) + "</p>");
      });
      flush();
      return out.join("");
    }).join("");
  }
  // For the AI: a real assignment, not a summary of the outcomes.
  function projectPrompt(outcomes) {
    return "Design one concrete assignment, not a summary of the outcomes. A student who reads it must know exactly what to do and what they'll hand in.\n" +
      "- situation: 2-4 sentences setting up a specific, believable scenario or problem with real details (a kind of organization, place, people, numbers or a constraint), and the student's role in it.\n" +
      "- task: 2-3 sentences telling the student (as \"you\") what to work out, decide, make or argue, ending in one question the project answers.\n" +
      "- product: 1-2 sentences naming what they'll hand in at the end and who it's for.\n" +
      "- mustInclude: one entry for each outcome listed above, in that order. Say the specific piece of work in this project that shows it, using this scenario (for example \"A one-page comparison of two ownership forms for your business, with the one you chose and why\"). Never restate the outcome.\n" +
      "- choices: 1-2 sentences on what students decide for themselves.\n" +
      ((outcomes || []).length > 1 ? "Every outcome must be needed to finish the task; choose a scenario where they fit together.\n" : "") +
      "Leave out phrases like \"this comprehensive project\", \"apply concepts\", \"demonstrate mastery\" or \"bridges theory and practice\", and don't mention module numbers, outcomes, milestones or the course code.\n";
  }
  // The AI's assignment as the description text an instructor edits.
  function descriptionFromAi(d) {
    const t = (x) => String(x || "").trim();
    const list = (Array.isArray(d.mustInclude) ? d.mustInclude : []).map((x) => t(x && typeof x === "object" ? x.work || x.piece || x.text || x.description : x)).filter(Boolean);
    const parts = [t(d.situation), t(d.task) && "Your task:\n" + t(d.task), t(d.product) && "What you'll hand in:\n" + t(d.product),
      list.length && "It must include:\n" + list.map((x) => "- " + x.replace(/^[-•]\s*/, "")).join("\n"), t(d.choices) && "What you decide:\n" + t(d.choices)].filter(Boolean);
    return t(d.situation) && t(d.task) ? parts.join("\n\n") : t(d.description);
  }
  // For the AI: milestones that build the final product piece by piece, whatever format each student picks.
  function milestonePrompt(project) {
    const fc = project.formatChoice, formats = fc && fc.on ? (fc.formats || []).map((f) => f.label).filter(Boolean) : [];
    return "The final milestone is the finished product, and it must be a culmination: students assemble, revise and finish what they already made in the earlier milestones, not start something new. " +
      "Every earlier milestone makes a piece that goes into the final product (its question, evidence, analysis, outline or script, a draft of part of it, feedback on it). Don't ask for a separate finished product along the way that isn't used later. " +
      "In \"feeds\", tell students in one sentence how that piece is used in the final product (leave it empty for the final milestone).\n" +
      (formats.length ? "Each student chooses the final product's format: " + formats.join(", ") + ". Every milestone must work for every format. Early ones make content any format needs (question, evidence, key points) and can be handed in as brief notes, a table or a short recording, never as a report. Have students name their format in the first milestone. " +
        "Later ones are made in the student's chosen format, such as an outline, script or storyboard, then a draft section, rough cut or sample slides. Don't name one format as if everyone uses it.\n" : "");
  }
  function formatChoiceHtml(project, heading = "h2") {
    const fc = project && project.formatChoice;
    if (!fc || !fc.on || !(fc.formats || []).length) return "";
    return "<" + heading + ">Choose your format</" + heading + "><p>Show what you've learned in the format that suits you best. Every format is graded with the same rubric: it's what you show about the outcomes that counts, not the format. Each takes about the same amount of work, and you can make any of them with a phone or a computer and free tools.</p>" +
      "<table border='1' cellpadding='6' style='border-collapse:collapse'><thead><tr><th scope='col'>Format</th><th scope='col'>What to submit</th><th scope='col'>Accessibility</th></tr></thead><tbody>" +
      fc.formats.map((f) => "<tr><td>" + esc(f.label) + "</td><td>" + esc(f.deliverable) + "</td><td>" + esc(f.access || "") + "</td></tr>").join("") +
      "</tbody></table>";
  }

  // ---- Student choice on one module's discussion or written assignment (off unless an instructor turns it on) ----
  // Smaller than a project's formats: each is about the work of a 2-page paper, or of a 150-250 word post.
  const MODULE_FORMATS = {
    assignment: [
      { id: "paper", label: "Written paper", deliverable: "The length given in the instructions, with sources cited", access: "" },
      { id: "video", label: "Recorded video", deliverable: "4–5 minutes, with sources listed", access: "Add captions or a transcript" },
      { id: "audio", label: "Audio recording", deliverable: "5–6 minutes, with sources listed", access: "Include a transcript" },
      { id: "visual", label: "Infographic or short slide deck", deliverable: "One page, or 5–6 slides with speaker notes; sources listed", access: "Describe every image (alt text)" },
      { id: "solutions", label: "Worked problems", deliverable: "3–4 original problems with complete worked solutions", access: "" }
    ],
    discussion: [
      { id: "text", label: "Written post", deliverable: "150–250 words", access: "" },
      { id: "video", label: "Short video", deliverable: "1–2 minutes", access: "Add captions, or a written summary of what you say" },
      { id: "audio", label: "Audio recording", deliverable: "1–2 minutes", access: "Add a transcript, or a written summary of what you say" },
      { id: "visual", label: "Annotated image or diagram", deliverable: "One image, with about 100 words explaining it", access: "Describe the image (alt text)" }
    ]
  };
  function withModuleFormats(piece, kind, on, courseText) {
    const formats = (piece.choice && piece.choice.formats) || {};
    const quant = /\b(math|mth|calculus|statistic|physics|chem|accounting|finance|economics|engineering)/i.test(String(courseText || ""));
    const start = MODULE_FORMATS[kind].filter((f) => f.id !== "solutions" || quant).map((f) => (f.id === "paper" && piece.deliverable ? { ...f, deliverable: piece.deliverable } : { ...f }));
    const next = { ...piece, choice: { ...(piece.choice || {}), formats: { on, list: (formats.list || []).length ? formats.list : start } } };
    return kind === "assignment" ? { ...next, rubric: withCommunication(piece.rubric, on) } : next;
  }
  // The criterion for communicating in the chosen format, so the other criteria grade the thinking.
  function withCommunication(rows, on) {
    const rubric = (rows || []).filter((r) => r.criterion !== COMMUNICATION_CRITERION);
    if (!on || !rubric.length) return rubric.length || rows ? rubric : rows;
    const kept = (rows || []).find((r) => r.criterion === COMMUNICATION_CRITERION);
    return [...rubric, kept || { id: uid("rb"), criterion: COMMUNICATION_CRITERION, description: "Clear and well organized in the chosen format; meets that format's length and accessibility requirements.", points: Math.max(2, Math.round(rubricTotal(rubric) * 0.15)) }];
  }
  // What students actually see: at least two formats, and at least two topics (or one, if they can propose their own).
  function choiceOf(piece) {
    const c = (piece && piece.choice) || {}, f = c.formats || {}, t = c.topics || {};
    const formats = f.on ? (f.list || []).filter((x) => String(x.label || "").trim()) : [];
    const topics = t.on ? (t.list || []).map((x) => String(x || "").trim()).filter(Boolean) : [];
    return { formats: formats.length >= 2 ? formats : [], topics: topics.length >= (t.own ? 1 : 2) ? topics : [], own: Boolean(t.own) };
  }
  const hasChoice = (piece) => { const c = choiceOf(piece); return Boolean(c.formats.length || c.topics.length); };
  const OWN_TOPIC = "Your own topic: get your instructor's approval before you start";
  function choiceHtml(piece) {
    const c = choiceOf(piece);
    return (c.topics.length ? "<h2>Choose your topic</h2><p>Pick one:</p><ul>" + [...c.topics, ...(c.own ? [OWN_TOPIC] : [])].map((t) => "<li>" + esc(t) + "</li>").join("") + "</ul>" : "") +
      (c.formats.length ? "<h2>Choose your format</h2><p>Pick the format that suits you best. They're all graded on the same criteria and take about the same amount of work.</p>" +
        "<table border='1' cellpadding='6' style='border-collapse:collapse'><thead><tr><th scope='col'>Format</th><th scope='col'>What to submit</th><th scope='col'>Accessibility</th></tr></thead><tbody>" +
        c.formats.map((f) => "<tr><td>" + esc(f.label) + "</td><td>" + esc(f.deliverable) + "</td><td>" + esc(f.access || "None needed") + "</td></tr>").join("") + "</tbody></table>" : "");
  }
  // The same, as lines of text for the student preview.
  function choiceText(piece) {
    const c = choiceOf(piece);
    return [
      c.topics.length ? "Choose your topic: " + [...c.topics, ...(c.own ? [OWN_TOPIC] : [])].join("; ") + "." : "",
      c.formats.length ? "Choose your format (same criteria for every format): " + c.formats.map((f) => f.label + " (" + [f.deliverable, f.access].filter(Boolean).join("; ") + ")").join("; ") + "." : ""
    ].filter(Boolean);
  }
  // For rewriting a piece that has choices, so the new wording fits every one of them.
  function choicePrompt(kind, piece) {
    const c = choiceOf(piece), noun = kind === "discussion" ? "discussion" : "written assignment";
    return (c.formats.length ? "For the " + noun + ", each student chooses a format (" + c.formats.map((f) => f.label).join(", ") + "): word the prompt so it fits every format, and don't call it a paper or essay or give a length.\n" : "") +
      (c.topics.length ? "For the " + noun + ", each student chooses one of these topics: " + c.topics.join("; ") + ". Word the prompt so it works with any of them, and don't list them.\n" : "");
  }
  function keepChoice(prev, next) {
    if (!prev || !prev.choice || !next || next === prev || next.choice) return next;
    const on = Boolean(prev.choice.formats && prev.choice.formats.on);
    const comm = (prev.rubric || []).find((r) => r.criterion === COMMUNICATION_CRITERION);
    const rubric = on && comm && (next.rubric || []).length && !next.rubric.some((r) => r.criterion === COMMUNICATION_CRITERION) ? [...next.rubric, comm] : next.rubric;
    return { ...next, choice: prev.choice, ...(rubric ? { rubric } : {}) };
  }

  function rubricHtml(project) {
    const rows = project.rubric || [];
    if (!rows.length) return "";
    const total = rows.reduce((t, r) => t + (parseFloat(r.points) || 0), 0);
    return "<h2>Rubric (" + total + " points)</h2><table border='1' cellpadding='6' style='border-collapse:collapse'><tr><th scope='col'>Criterion</th><th scope='col'>Description</th><th scope='col'>Points</th></tr>" +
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

  const READABLE = "Make it easy to read on screen: an h2 for each main part and an h3 for each idea within it; short paragraphs of 2-4 sentences, one idea per paragraph; bulleted lists for related items; bold each key term where it's first explained.";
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
    if (kind === "notes") return ctx + (opts.meetings > 1
        ? "This module is taught over " + opts.meetings + " class meetings" + (opts.lectureMinutes ? ", about " + opts.lectureMinutes + " minutes of lecture each" : "") + ". Give each meeting its own h2 titled \"Class 1: topic\", \"Class 2: topic\" and so on, spreading the reading across them in order. " + (opts.classPlans ? "Follow the instructor's plan for the meetings: " + String(opts.classPlans).slice(0, 2500) + "\n" : "")
        : opts.lectureMinutes ? "The lecture is about " + opts.lectureMinutes + " minutes long; size the notes to fit. " : "") + 'Write instructor lecture notes with explanations and ' + Math.max(2, Math.min(6, opts.meetings || 1)) + ' worked examples. ' + READABLE + ' Give each worked example its own h3 and its steps as a numbered list. Return JSON {"html":"<h2>…</h2><p>…</p>"} using only h2,h3,p,ul,ol,li,strong,em.';
    if (kind === "study_guide") return ctx + 'Write a student study guide: main ideas, key terms in plain language, 5 self-check questions. ' + READABLE + ' Put the key terms in a bulleted list (term in <strong>, then a one-sentence meaning) and the self-check questions in a numbered list. Return JSON {"html":"…"} using only h2,h3,p,ul,ol,li,strong,em.';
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

  // ---- Readable pages ---------------------------------------------------------------------
  // AI-written notes and study guides often come back as a few long paragraphs. This splits a
  // paragraph at blank lines, before "Step 2:"-style steps and "Example:" labels, and breaks one
  // longer than about 90 words into paragraphs of 2-3 sentences. Breaks are only made between
  // sentences outside bold/italic text, so no tag is cut in half. Running it twice changes nothing.
  const LONG_PARAGRAPH_WORDS = 90;
  function readableHtml(html) {
    const src = String(html || "").trim();
    if (!src) return "";
    if (typeof DOMParser === "undefined") return src;
    // Plain text with no tags: blank lines (or single line breaks) become paragraphs.
    if (!/<(p|h[1-6]|ul|ol|li|dl|div|table|br)\b/i.test(src)) {
      return src.split(/\n\s*\n|\n/).map((x) => x.trim()).filter(Boolean).map((x) => "<p>" + x + "</p>").join("");
    }
    const doc = new DOMParser().parseFromString("<body>" + src + "</body>", "text/html");
    const words = (t) => (String(t).trim().match(/\S+/g) || []).length;
    const BREAK = /(\n\s*\n)|(?<=[.!?]["\u201d)]?)\s+(?=(?:Step \d+[:.)]|Example\b[^.]{0,30}:|For example,|Note:|Tip:))/;
    [...doc.body.querySelectorAll("p")].forEach((p) => {
      if (p.closest("li,dd,td")) return;
      // Pieces: groups of child nodes, split at sentence ends inside top-level text nodes.
      const sentences = [[]];
      [...p.childNodes].forEach((node) => {
        if (node.nodeType !== 3) { sentences[sentences.length - 1].push(node.cloneNode(true)); return; }
        const parts = node.nodeValue.split(/(?<=[.!?]["\u201d)]?)(\s+)(?=["\u201c(]?[A-Z0-9])|(\n\s*\n)/);
        let hardNext = false;
        parts.forEach((part, i) => {
          if (part === undefined) return;
          if (i % 3 === 0) {
            if (part) {
              if (hardNext) { sentences.push([]); sentences[sentences.length - 1].hard = true; hardNext = false; }
              sentences[sentences.length - 1].push(doc.createTextNode(part));
            }
          } else if (i % 3 === 2 && part) hardNext = true; // blank line: always a new paragraph
          else if (i % 3 === 1 && part) { sentences.push([]); }
        });
      });
      const text = (nodes) => nodes.map((n) => n.textContent).join("");
      if (sentences.length < 2) return;
      const total = words(p.textContent);
      const groups = [];
      let cur = null;
      sentences.forEach((sNodes) => {
        const t = text(sNodes);
        const starts = /^\s*(?:Step \d+[:.)]|Example\b[^.]{0,30}:|For example,|Note:|Tip:)/.test(t);
        const curWords = cur ? words(text(cur.nodes)) : 0;
        const tooLong = total > LONG_PARAGRAPH_WORDS && curWords >= 45 && curWords + words(t) > 70;
        if (!cur || sNodes.hard || starts || tooLong) { cur = { nodes: [] }; groups.push(cur); }
        cur.nodes.push(...sNodes, doc.createTextNode(" "));
      });
      if (groups.length < 2) return;
      const frag = doc.createDocumentFragment();
      groups.forEach((g) => {
        const np = doc.createElement("p");
        g.nodes.forEach((n) => np.appendChild(n));
        np.innerHTML = np.innerHTML.trim();
        if (np.textContent.trim()) frag.appendChild(np);
      });
      p.replaceWith(frag);
    });
    return doc.body.innerHTML;
  }

  // ---- Math --------------------------------------------------------------------------------
  // The AI writes math as LaTeX between \( and \) (display math between \[ and \]). Canvas shows
  // that as typeset math (MathJax), which screen readers can read as math. The app shows it with
  // KaTeX (typeset, with MathML for screen readers). Where math can't be typeset (PowerPoint,
  // CSV, an answer a student types), latexToText gives a readable plain version: x², ½, √(x), θ.
  const MATH_RE = /\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]/g;
  const hasMath = (t) => /\\\(|\\\[/.test(String(t || ""));
  let katexPromise = null;
  function loadKatex() {
    if (global.katex) return Promise.resolve(global.katex);
    if (katexPromise) return katexPromise;
    katexPromise = new Promise((resolve, reject) => {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css";
      document.head.appendChild(css);
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js";
      s.onload = () => (global.katex ? resolve(global.katex) : reject(new Error("KaTeX didn't load")));
      s.onerror = () => { katexPromise = null; reject(new Error("Couldn't load KaTeX")); };
      document.head.appendChild(s);
    });
    return katexPromise;
  }
  const unEntity = (t) => String(t).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  function texHtml(tex, display) {
    if (global.katex) {
      try { return global.katex.renderToString(tex, { displayMode: display, throwOnError: false, output: "htmlAndMathml" }); } catch (e) {}
    }
    return esc(latexToText(tex));
  }
  // Plain text (a question, a choice) → HTML with its math typeset.
  function mathHtml(text) {
    const t = String(text == null ? "" : text);
    let out = "", at = 0, m;
    MATH_RE.lastIndex = 0;
    while ((m = MATH_RE.exec(t))) {
      out += esc(t.slice(at, m.index)) + texHtml(m[1] != null ? m[1] : m[2], m[2] != null);
      at = m.index + m[0].length;
    }
    return out + esc(t.slice(at));
  }
  // HTML (notes, a study guide) → the same HTML with its math typeset.
  function mathInHtml(html) {
    const h = String(html || "");
    if (!hasMath(h)) return h;
    return h.replace(MATH_RE, (all, a, b) => texHtml(unEntity(a != null ? a : b), b != null));
  }
  const SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "n": "ⁿ", "(": "⁽", ")": "⁾" };
  const SUB = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋" };
  const SYMBOLS = {
    times: "×", cdot: "·", div: "÷", pm: "±", mp: "∓", le: "≤", leq: "≤", ge: "≥", geq: "≥", ne: "≠", neq: "≠", approx: "≈", sim: "~", equiv: "≡",
    infty: "∞", to: "→", rightarrow: "→", Rightarrow: "⇒", leftarrow: "←", leftrightarrow: "↔", rightleftharpoons: "⇌", degree: "°", circ: "°",
    alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", epsilon: "ε", varepsilon: "ε", theta: "θ", lambda: "λ", mu: "μ", nu: "ν", pi: "π", rho: "ρ",
    sigma: "σ", Sigma: "Σ", tau: "τ", phi: "φ", Phi: "Φ", omega: "ω", Omega: "Ω", eta: "η", kappa: "κ", chi: "χ", psi: "ψ", zeta: "ζ", xi: "ξ", Gamma: "Γ", Theta: "Θ", Lambda: "Λ", Pi: "Π",
    sum: "Σ", prod: "Π", int: "∫", partial: "∂", nabla: "∇", in: "∈", notin: "∉", subset: "⊂", cup: "∪", cap: "∩", forall: "∀", exists: "∃", neg: "¬", land: "∧", lor: "∨",
    ldots: "…", cdots: "⋯", dots: "…", percent: "%", angle: "∠", perp: "⊥", parallel: "∥", propto: "∝", therefore: "∴", quad: " ", qquad: "  ", ",": " ", ";": " ", "!": "", " ": " "
  };
  const FRACS = { "1/2": "½", "1/3": "⅓", "2/3": "⅔", "1/4": "¼", "3/4": "¾", "1/5": "⅕", "1/8": "⅛" };
  // A LaTeX fragment → readable plain text ("\\frac{3}{4} x^{2}" → "¾ x²").
  function latexToText(tex) {
    let t = String(tex || "");
    const group = /\{([^{}]*)\}/.source;
    for (let i = 0; i < 6; i++) {
      const before = t;
      t = t.replace(new RegExp("\\\\[dt]?frac\\s*" + group + "\\s*" + group, "g"), (m, a, b) => {
        const k = a.trim() + "/" + b.trim();
        if (FRACS[k]) return FRACS[k];
        const wrap = (x) => (/^(?:\d+(?:\.\d+)?|[A-Za-z]|[\w]+[²³]?)$/.test(x.trim()) && !/^\d+[A-Za-z]/.test(x.trim()) ? x.trim() : "(" + x.trim() + ")");
        return wrap(a) + "/" + wrap(b);
      });
      t = t.replace(new RegExp("\\\\sqrt\\s*\\[([^\\]]*)\\]\\s*" + group, "g"), (m, n, a) => (n.trim() === "3" ? "∛" : n.trim() + "√") + "(" + a.trim() + ")");
      t = t.replace(new RegExp("\\\\sqrt\\s*" + group, "g"), (m, a) => "√" + (/^\w+$/.test(a.trim()) ? a.trim() : "(" + a.trim() + ")"));
      t = t.replace(new RegExp("\\\\(?:text|textbf|textit|textrm|mathrm|mathbf|mathit|operatorname|mbox|mathsf)\\s*" + group, "g"), "$1");
      t = t.replace(new RegExp("\\\\(?:overline|bar)\\s*" + group, "g"), "$1\u0304");
      t = t.replace(new RegExp("\\\\vec\\s*" + group, "g"), "$1\u20d7");
      if (t === before) break;
    }
    t = t.replace(/\^\s*\{?\s*\\circ\s*\}?/g, "°");
    t = t.replace(/\\(left|right|big|Big|bigg|Bigg|displaystyle)\b\s*/g, "");
    t = t.replace(/\\([A-Za-z]+|[,;! %])/g, (m, name) => (SYMBOLS[name] != null ? SYMBOLS[name] : name === "%" ? "%" : SYMBOLS[name.toLowerCase()] != null && name.length > 1 ? SYMBOLS[name.toLowerCase()] : name));
    t = t.replace(/\\([{}$&#_%])/g, "$1");
    const script = (map, x) => ([...x].every((c) => map[c]) ? [...x].map((c) => map[c]).join("") : null);
    t = t.replace(/\^\s*\{([^{}]*)\}|\^\s*([A-Za-z0-9+-])/g, (m, a, b) => { const x = a != null ? a.trim() : b; const sup = script(SUP, x); return sup != null ? sup : "^" + (x.length > 1 ? "(" + x + ")" : x); });
    t = t.replace(/_\s*\{([^{}]*)\}|_\s*([A-Za-z0-9])/g, (m, a, b) => { const x = a != null ? a.trim() : b; const sub = script(SUB, x); return sub != null ? sub : "_" + x; });
    t = t.replace(/[{}]/g, "");
    return t.replace(/\s{2,}/g, " ").trim();
  }
  // Text with \( … \) math → the same text with the math made plain ("Find \(x^2\)" → "Find x²").
  function plainMath(text) {
    const t = String(text == null ? "" : text);
    return hasMath(t) ? t.replace(MATH_RE, (all, a, b) => latexToText(a != null ? a : b)) : t;
  }
  // Spellings of a typed answer: x², x^2 and x2 are the same answer to a student.
  function answerVariants(ans) {
    const plain = plainMath(ans).trim();
    const out = new Set([String(ans).trim(), plain]);
    const caret = plain.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ]+/g, (m) => "^" + [...m].map((c) => Object.keys(SUP).find((k) => SUP[k] === c)).join(""))
      .replace(/[₀₁₂₃₄₅₆₇₈₉]+/g, (m) => [...m].map((c) => Object.keys(SUB).find((k) => SUB[k] === c)).join(""))
      .replace(/√\(?([^()\s]+)\)?/g, "sqrt($1)").replace(/π/g, "pi").replace(/[½⅓⅔¼¾⅕⅛]/g, (c) => Object.keys(FRACS).find((k) => FRACS[k] === c));
    out.add(caret);
    out.add(caret.replace(/\^\(?([0-9+-]+|n)\)?/g, (m, x) => [...x].map((c) => SUP[c]).join("")));
    out.add(caret.replace(/\^/g, ""));
    return [...out].filter(Boolean);
  }

  // ---- Formulas (algorithmic questions) ---------------------------------------------------
  // A small, safe formula reader (no eval): + - * / ^, parentheses, names, and sqrt, sin, cos, tan, exp,
  // ln, log (base 10), abs, min, max, round, pi, e. Trig is in radians, as in Canvas.
  const FORMULA_FN = { sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp, ln: Math.log, log: Math.log10, abs: Math.abs, min: Math.min, max: Math.max, round: Math.round };
  function parseFormula(src) {
    const toks = String(src).replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").match(/\d*\.?\d+(?:e[+-]?\d+)?|[A-Za-z_]\w*|\S/gi) || [];
    let i = 0;
    const names = new Set();
    const peek = () => toks[i], next = () => toks[i++];
    const expect = (t) => { if (next() !== t) throw new Error("expected “" + t + "”"); };
    const expr = () => { let n = term(); while (peek() === "+" || peek() === "-") { const op = next(), a = n, b = term(); n = op === "+" ? (s) => a(s) + b(s) : (s) => a(s) - b(s); } return n; };
    const term = () => { let n = power(); while (peek() === "*" || peek() === "/") { const op = next(), a = n, b = power(); n = op === "*" ? (s) => a(s) * b(s) : (s) => a(s) / b(s); } return n; };
    const power = () => { const a = unary(); if (peek() === "^") { next(); const b = power(); return (s) => Math.pow(a(s), b(s)); } return a; };
    const unary = () => { if (peek() === "-") { next(); const a = power(); return (s) => -a(s); } if (peek() === "+") { next(); return power(); } return atom(); };
    const atom = () => {
      const t = next();
      if (t === undefined) throw new Error("the formula ends too soon");
      if (t === "(") { const n = expr(); expect(")"); return n; }
      if (/^[\d.]/.test(t)) { const v = parseFloat(t); return () => v; }
      if (/^[A-Za-z_]/.test(t)) {
        if (peek() === "(") {
          if (!FORMULA_FN[t]) throw new Error("unknown function “" + t + "”");
          next(); const args = [];
          if (peek() !== ")") { args.push(expr()); while (peek() === ",") { next(); args.push(expr()); } }
          expect(")"); const f = FORMULA_FN[t];
          return (s) => f(...args.map((a) => a(s)));
        }
        if (t === "pi") return () => Math.PI;
        if (t === "e") return () => Math.E;
        names.add(t);
        return (s) => { if (!(t in s)) throw new Error("unknown name “" + t + "”"); return s[t]; };
      }
      throw new Error("unexpected “" + t + "”");
    };
    const fn = expr();
    if (i < toks.length) throw new Error("unexpected “" + toks[i] + "”");
    return { fn, names: [...names] };
  }
  // A seeded random generator, so a question's sample numbers are the same each time.
  function seededRandom(seed) {
    let a = 0; for (const c of String(seed)) a = (a * 31 + c.charCodeAt(0)) | 0;
    return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // One student's version of an algorithmic question: { values, answer, text }.
  function formulaInstance(q, seed) {
    const rnd = seededRandom(String(seed) + "|" + (q.question || ""));
    const values = {};
    (q.variables || []).forEach((v) => {
      const d = Math.max(0, Math.min(6, parseInt(v.decimals, 10) || 0));
      const x = Number(v.min) + rnd() * (Number(v.max) - Number(v.min));
      values[v.name] = Number(x.toFixed(d));
    });
    const answer = parseFormula(q.formula).fn(values);
    const text = String(q.question || "").replace(/\[([A-Za-z_]\w*)\]/g, (m, n) => (n in values ? String(values[n]) : m));
    return { values, answer, text };
  }
  // Problems with an algorithmic question, or [] when it's usable: every variable has a range and appears in
  // the question as [name], the formula uses only those variables, and gives a number across the ranges.
  function checkFormulaQuestion(q) {
    const p = [];
    const vars = q.variables || [];
    if (!vars.length) p.push("Add at least one variable.");
    vars.forEach((v) => {
      if (!/^[A-Za-z_]\w*$/.test(v.name || "")) p.push("“" + (v.name || "") + "” isn't a usable variable name.");
      if (!(Number(v.max) > Number(v.min))) p.push((v.name || "A variable") + ": the highest value must be above the lowest.");
      if (!String(q.question || "").includes("[" + v.name + "]")) p.push("The question doesn't show [" + v.name + "].");
    });
    if (/\b(rad|deg)\s*\(/.test(q.formula || "")) p.push("Write degrees as x*pi/180 (Canvas has no rad or deg).");
    let parsed = null;
    try { parsed = parseFormula(q.formula || ""); } catch (e) { p.push("Formula: " + e.message); }
    if (parsed) {
      parsed.names.filter((n) => !vars.some((v) => v.name === n)).forEach((n) => p.push("The formula uses “" + n + "”, which isn't a variable."));
      if (!p.length) {
        let bad = 0;
        for (let k = 0; k < 30; k++) { try { if (!Number.isFinite(formulaInstance(q, "check" + k).answer)) bad++; } catch (e) { bad++; } }
        if (bad) p.push("Some numbers in these ranges give no answer (for example dividing by zero or a square root of a negative); narrow the ranges.");
      }
    }
    return p;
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
      "</title><style>body{font-family:system-ui,sans-serif;max-width:800px;margin:1.5rem auto;padding:0 1rem;line-height:1.6;color:#0f172a}dt{margin-top:.5rem}p{margin:.7em 0}h2{margin-top:1.6em}</style>" +
      (hasMath(body) ? "<link rel='stylesheet' href='https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css'><script defer src='https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js'></script><script defer src='https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js' onload=\"renderMathInElement(document.body,{delimiters:[{left:'\\\\(',right:'\\\\)',display:false},{left:'\\\\[',right:'\\\\]',display:true}]})\"></script>" : "") +
      "</head><body>" + body + "</body></html>";
  }

  function flashcardsCsv(cards) {
    const q = (t) => '"' + String(t).replace(/"/g, '""') + '"';
    return cards.map(([t, d]) => q(plainMath(t)) + "," + q(plainMath(d))).join("\n");
  }

  function flashcardsHtml(item) {
    return "<h1>" + esc(item.title) + "</h1><table border='1' cellpadding='6' style='border-collapse:collapse'>" +
      (item.cards || []).map(([t, d]) => "<tr><th style='text-align:left;vertical-align:top'>" + esc(t) + "</th><td>" + esc(d) + "</td></tr>").join("") + "</table>";
  }

  // Student-facing HTML for a material (for the module page / LMS export).
  function materialBodyHtml(item) {
    if (item.html) return readableHtml(item.html);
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
    ANNOTATION_TOOLS, ANNOTATION_DEFAULT, annotationOn, annotationText, annotationHtml,
    milestonePrompt, projectPrompt, descriptionFromAi, descriptionHtml, FORMAT_LIBRARY, COMMUNICATION_CRITERION, formatsFor, withFormatChoice, formatChoiceHtml,
    MODULE_FORMATS, withModuleFormats, choiceOf, hasChoice, choiceHtml, choiceText, choicePrompt, keepChoice,
    MATERIAL_TYPES, typeInfo, findSuggestions, generateMaterial, aiPrompt, cleanHtml, practiceHtml,
    parseFormula, formulaInstance, checkFormulaQuestion, seededRandom,
    readableHtml, loadKatex, hasMath, mathHtml, mathInHtml, latexToText, plainMath, answerVariants,
    slidesToPptxBlob, pageHtml, flashcardsCsv, flashcardsHtml, materialBodyHtml
  };
})(window);
