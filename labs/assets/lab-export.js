/*
 * Getting a lab out: a student link, a Canvas package, a single web page, and the prompt that has an AI draft one.
 */
(function (global) {
  "use strict";
  const E = global.LabEngine;
  const x = (t) => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const named = (t, n) => String(t || "").replace(/\{sample\}/g, n);
  const paras = (t) => String(t || "").split(/\n\s*\n/).filter((p) => p.trim()).map((p) => "<p>" + x(p.trim()) + "</p>").join("");

  // ---------- Links ----------
  const pageUrl = () => new URL("lab.html", location.href.split("#")[0]).href.split("?")[0];
  async function studentLink(spec, sample) { return pageUrl() + (sample ? "?s=" + sample : "") + "#" + (await E.pack(spec)); }
  const embedCode = (link, spec) => '<iframe src="' + x(link) + '" title="' + x(spec.title) + '" width="100%" height="900" style="border:1px solid #ccc" allow="clipboard-write; fullscreen"></iframe>';

  // ---------- Zip (stored, not compressed; enough for a small package) ----------
  const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function zip(files) {
    const enc = new TextEncoder(), parts = [], dir = [], now = new Date();
    const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    let at = 0;
    Object.entries(files).forEach(([name, text]) => {
      const n = enc.encode(name), d = enc.encode(text); let c = 0xffffffff;
      for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8);
      c = (c ^ 0xffffffff) >>> 0;
      const head = (sig, central) => { const b = new DataView(new ArrayBuffer(central ? 46 : 30)); let o = 0; const u4 = (v) => { b.setUint32(o, v >>> 0, true); o += 4; }, u2 = (v) => { b.setUint16(o, v, true); o += 2; }; u4(sig); if (central) u2(20); u2(20); u2(0x0800); u2(0); u2(time); u2(date); u4(c); u4(d.length); u4(d.length); u2(n.length); u2(0); if (central) { u2(0); u2(0); u2(0); u4(0); u4(at); } return new Uint8Array(b.buffer); };
      dir.push(head(0x02014b50, true), n);
      const h = head(0x04034b50, false); parts.push(h, n, d); at += h.length + n.length + d.length;
    });
    const size = dir.reduce((a, b) => a + b.length, 0), end = new DataView(new ArrayBuffer(22)), count = Object.keys(files).length;
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, count, true); end.setUint16(10, count, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
    return new Blob([...parts, ...dir, new Uint8Array(end.buffer)], { type: "application/zip" });
  }

  // ---------- Canvas ----------
  function rubric(spec) {
    const rows = {
      scenario: [["Decisions", "Finishes the case and explains the reason for each choice.", 8], ["Analysis", "Answers every question with evidence from the case.", 9], ["Reflection", "Compares what was expected with what happened.", 3]],
      unknowns: [["Choice of tests", "Runs tests in an order that narrows the possibilities, and explains why.", 6], ["Identification", "Names the unknown and supports it with every result.", 7], ["Questions", "Answers every question completely and accurately.", 7]]
    }[spec.kind] || [["Data", "Records enough careful readings, over a wide range, with units.", 5], ["Graph and calculations", "Graphs the right quantities and shows how results were calculated.", 6], ["Questions", "Answers every question, using the data as evidence.", 7], ["Prediction", "Makes a reasoned prediction and compares it with the results.", 2]];
    return rows.map(([criterion, description, points]) => ({ criterion, description, points }));
  }
  const total = (rows) => rows.reduce((a, r) => a + r.points, 0);
  const rubricTable = (rows) => '<h2>How this is graded</h2><table border="1" cellpadding="6" style="border-collapse:collapse"><thead><tr><th scope="col">Criterion</th><th scope="col">What earns full credit</th><th scope="col">Points</th></tr></thead><tbody>' + rows.map((r) => '<tr><th scope="row">' + x(r.criterion) + "</th><td>" + x(r.description) + "</td><td>" + r.points + "</td></tr>").join("") + "</tbody></table>";
  function rubricsXml(id, title, rows) {
    const n = (v) => (Math.round(v * 100) / 100).toFixed(1);
    return '<?xml version="1.0" encoding="UTF-8"?>\n<rubrics xmlns="http://canvas.instructure.com/xsd/cccv1p0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://canvas.instructure.com/xsd/cccv1p0 https://canvas.instructure.com/xsd/cccv1p0.xsd">\n  <rubric identifier="' + id + '">\n    <read_only>false</read_only>\n    <title>' + x(title) + "</title>\n    <reusable>false</reusable>\n    <public>false</public>\n    <points_possible>" + n(total(rows)) + "</points_possible>\n    <hide_score_total>false</hide_score_total>\n    <free_form_criterion_comments>false</free_form_criterion_comments>\n    <criteria>\n" +
      rows.map((r, i) => { const c = id + "_c" + (i + 1); return "      <criterion><criterion_id>" + c + "</criterion_id><points>" + n(r.points) + "</points><description>" + x(r.criterion) + "</description><long_description>" + x(r.description) + "</long_description><ratings>" + [["Full credit", r.points], ["Partial credit", r.points / 2], ["No credit", 0]].map(([d, p], k) => "<rating><description>" + d + "</description><long_description></long_description><points>" + n(p) + "</points><criterion_id>" + c + "</criterion_id><id>" + c + "_r" + (k + 1) + "</id></rating>").join("") + "</ratings></criterion>"; }).join("\n") + "\n    </criteria>\n  </rubric>\n</rubrics>";
  }
  function assignmentXml(id, title, html, points, rubricId) {
    return '<?xml version="1.0" encoding="UTF-8"?>\n<assignment xmlns="http://www.imsglobal.org/xsd/imscc_extensions/assignment" identifier="' + id + '">\n  <title>' + x(title) + '</title>\n  <text texttype="text/html"><![CDATA[' + html.replace(/]]>/g, "]]]]><![CDATA[>") + ']]></text>\n  <gradable points_possible="' + points + '">true</gradable>\n  <submission_formats><format type="text"/><format type="file"/></submission_formats>\n  <extensions platform="canvas.instructure.com">\n    <assignment identifier="' + id + '">\n      <title>' + x(title) + "</title>\n      <points_possible>" + points + "</points_possible>\n      <grading_type>points</grading_type>\n      <submission_types>online_text_entry,online_upload</submission_types>\n      <workflow_state>unpublished</workflow_state>\n      <rubric_identifierref>" + rubricId + "</rubric_identifierref>\n      <rubric_use_for_grading>true</rubric_use_for_grading>\n      <rubric_hide_score_total>false</rubric_hide_score_total>\n    </assignment>\n  </extensions>\n</assignment>";
  }
  const openLink = (url, text) => '<a href="' + x(url) + '" target="_blank" rel="noopener">' + x(text) + "</a>";

  // Questions Canvas can grade. One that depends on the sample becomes a question bank with a version per sample,
  // and the quiz draws one version for each student.
  async function quizParts(spec, prefix) {
    const fixed = [], groups = [], banks = [], samples = E.sampleCount(spec), noun = spec.noun || "sample";
    for (const [i, q] of spec.analysis.entries()) {
      if (!q.canvas || q.type === "text") continue;
      const make = async (n) => {
        const link = await studentLink(spec, n || 0), prompt = named(q.prompt, n || "");
        const html = "<p>" + x(prompt) + "</p><p>" + openLink(link, n ? "Open the lab with " + noun + " " + n : "Open the lab") + "</p>", why = { correctFeedback: "Correct. " + named(q.why, n), incorrectFeedback: "Not quite. " + named(q.why, n) };
        if (q.type === "number") { const a = E.answerFor(spec, q, n || 1); return { type: "numerical", text: prompt, html: "<p>" + x(prompt) + (q.unit ? " Answer in " + x(q.unit) + "." : "") + " Enter the number only.</p>" + html.slice(html.indexOf("</p>") + 4), points: 2, exact: Number(a.toPrecision(8)), margin: Number(E.marginFor(q, a).toPrecision(6)), ...why }; }
        if (q.type === "specimen") { const names = spec.specimens.map((p) => p.name).sort((a, b) => a.localeCompare(b)); return { type: "multiple_choice", text: prompt, html, points: 2, choices: names, correct: names.indexOf(E.answerFor(spec, q, n)), ...why }; }
        return { type: "multiple_choice", text: prompt, html: "<p>" + x(prompt) + "</p>", points: 1, choices: q.options, correct: q.answer, ...why };
      };
      if (samples > 1 && E.usesSample(spec, q)) {
        const list = []; for (let n = 1; n <= samples; n++) list.push(await make(n));
        const bank = { id: prefix + "_bank" + (i + 1), title: "Lab: " + spec.title + " (question " + (i + 1) + ")", questions: list };
        banks.push(bank); groups.push({ id: prefix + "_group" + (i + 1), title: "One version per student", bankId: bank.id, pick: 1, points: 2 });
      } else fixed.push(await make(0));
    }
    return { fixed, groups, banks };
  }
  function keyHtml(spec) {
    const samples = E.sampleCount(spec), ns = samples ? [...Array(samples).keys()].map((i) => i + 1) : [1];
    const cell = (q, n) => { if (q.type === "choice") return x(q.options[q.answer]); if (q.type === "text") return x(q.model || "Answers will vary."); const a = E.answerFor(spec, q, n); return q.type === "specimen" ? x(a) : x(E.fmt(a) + (q.unit ? " " + q.unit : "") + " (accept within " + E.fmt(E.marginFor(q, a)) + ")"); };
    const per = spec.analysis.filter((q) => samples > 1 && E.usesSample(spec, q)), same = spec.analysis.filter((q) => !per.includes(q));
    const formulas = [...(spec.calc || []).map((c) => [c.id, c.expr + (c.note ? " (" + c.note + ")" : "")]), ...(spec.stocks || []).map((s) => [s.label, "starts at " + s.init + "; changes by " + s.rate]), ...(spec.outputs || []).map((o) => [o.label, o.expr + (o.noise ? ", with scatter of " + o.noise : "")]), ...(spec.draw && spec.draw.categories ? spec.draw.categories.map((c) => ["Chance of " + c.label, c.p]) : [])];
    return "<p>This page is for instructors. Keep it unpublished.</p>" + (same.length ? "<h2>Answers that are the same for everyone</h2><ol>" + same.map((q) => "<li>" + x(named(q.prompt, "")) + "<br><strong>" + cell(q, 1) + "</strong></li>").join("") + "</ol>" : "") +
      (per.length ? "<h2>Answers by " + x(spec.noun || "sample") + '</h2><table border="1" cellpadding="6" style="border-collapse:collapse"><thead><tr><th scope="col">' + x(spec.noun || "Sample") + "</th>" + per.map((q) => '<th scope="col">' + x(named(q.prompt, "N")) + "</th>").join("") + "</tr></thead><tbody>" + ns.map((n) => '<tr><th scope="row">' + n + "</th>" + per.map((q) => "<td>" + cell(q, n) + "</td>").join("") + "</tr>").join("") + "</tbody></table>" : "") +
      (formulas.length ? '<h2>The model</h2><table border="1" cellpadding="6" style="border-collapse:collapse"><thead><tr><th scope="col">Quantity</th><th scope="col">Formula</th></tr></thead><tbody>' + formulas.map(([a, b]) => '<tr><th scope="row">' + x(a) + "</th><td>" + x(b) + "</td></tr>").join("") + "</tbody></table>" : "") + (spec.limits ? "<h2>What the model leaves out</h2>" + paras(spec.limits) : "") +
      "<h2>About cheating</h2><p>The lab runs in the student's browser, so a determined student with technical skill could find the hidden values. Treat the quiz as practice or a small part of the grade, and the written report as the main evidence.</p>";
  }
  async function canvasFiles(raw) {
    const spec = E.normalize(raw), C = global.CanvasCartridge, slug = C.slugify(spec.title), k = "lab_" + (slug.replace(/-/g, "_").slice(0, 24) || "x") + "_" + Date.now().toString(36);
    const pkg = C.createPackage({ identifier: k, title: "Lab: " + spec.title }), link = await studentLink(spec), rows = rubric(spec), items = [];
    const quiz = await quizParts(spec, k), hasQuiz = quiz.fixed.length + quiz.groups.length > 0;
    const page = pkg.page(k + "_page", "Lab: " + spec.title, (spec.objectives.length ? "<h2>What you'll learn</h2><ul>" + spec.objectives.map((o) => "<li>" + x(o) + "</li>").join("") + "</ul>" : "") +
      "<h2>Do the lab</h2><p>Allow about " + spec.minutes + ' minutes. The lab opens in a new tab.</p><p><strong style="font-size:18px">' + openLink(link, "Open the lab: " + spec.title) + "</strong></p><p>Your work is saved in the browser you use, so finish on the same computer. The Report tab in the lab has a button to copy your report.</p>" +
      "<h2>Turn in your work</h2><ul><li>" + '<a href="' + C.assignmentLink(k + "_asg") + '">Lab report</a></li>' + (hasQuiz ? '<li><a href="' + C.quizLink(k + "_quiz") + '">Lab quiz</a>. Some questions tell you which ' + x(spec.noun || "sample") + " to use, so keep the lab handy.</li>" : "") + "</ul>" +
      (spec.kind === "embed" ? "<p>Simulation by " + x(spec.embed.credit) + (spec.embed.license ? ", licensed " + x(spec.embed.license) : "") + ".</p>" : "") + "<p>Lab" + (spec.author ? " by " + x(spec.author) : "") + ", licensed " + x(spec.license) + ".</p>", { published: false });
    items.push({ id: k + "_i1", type: "WikiPage", title: "Lab: " + spec.title, ref: page.id, published: false, keepInModule: true });
    const rid = k + "_rub", asg = k + "_asg";
    pkg.setting("course_settings/rubrics.xml", rubricsXml(rid, "Lab report: " + spec.title, rows));
    pkg.raw(asg + "/" + asg + ".xml", assignmentXml(asg, "Lab report: " + spec.title, "<p>Complete the lab: " + openLink(link, spec.title) + ".</p><p>In the lab's Report tab, select <strong>Copy my report</strong> and paste it here. To include your graph, save the report as a PDF and attach it.</p>" + rubricTable(rows), total(rows), rid));
    pkg.resource('    <resource identifier="' + asg + '" type="assignment_xmlv1p0"><file href="' + asg + "/" + asg + '.xml"/></resource>');
    items.push({ id: k + "_i2", type: "Assignment", title: "Lab report: " + spec.title, ref: asg, published: false, keepInModule: true });
    if (hasQuiz) {
      quiz.banks.forEach((b) => pkg.bank(b));
      pkg.quiz({ id: k + "_quiz", title: "Lab quiz: " + spec.title, description: "<p>Use the lab to answer these. If a question names a " + x(spec.noun || "sample") + ", open the lab with the link in that question so you measure the right one.</p>", questions: quiz.fixed, groups: quiz.groups, attempts: 2, published: false });
      items.push({ id: k + "_i3", type: "Quizzes::Quiz", title: "Lab quiz: " + spec.title, ref: k + "_quiz", published: false, keepInModule: true });
    }
    const key = pkg.page(k + "_key", "Instructor only: answers for " + spec.title, keyHtml(spec), { published: false });
    items.push({ id: k + "_i4", type: "WikiPage", title: "Instructor only: answers for " + spec.title, ref: key.id, published: false });
    pkg.files["imsmanifest.xml"] = pkg.manifest([{ id: k + "_m", title: "Lab: " + spec.title, published: false, items }]);
    return { files: pkg.files, name: "canvas-lab-" + slug + ".imscc", quiz: hasQuiz };
  }
  async function canvasPackage(spec) { const c = await canvasFiles(spec); return { blob: zip(c.files), name: c.name, quiz: c.quiz }; }

  // The whole lab as one web page that works anywhere, with nothing to install.
  async function standalone(raw) {
    const spec = E.normalize(raw), get = async (f) => { const r = await fetch(new URL("assets/" + f, location.href.split("#")[0])); if (!r.ok) throw new Error("Couldn't read part of the lab page. Reload and try again."); return r.text(); };
    const [css, engine, player] = await Promise.all(["lab.css", "lab-engine.js", "lab-player.js"].map(get)), safe = (t) => t.replace(/<\/(script|style)/gi, "<\\/$1");
    return '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' + x(spec.title) + "</title>\n<style>" + safe(css) + '</style>\n</head>\n<body class="lb">\n<main id="lab"></main>\n<script>' + safe(engine) + "</script>\n<script>" + safe(player) + '</script>\n<script>LabPlayer.mount(document.getElementById("lab"), ' + JSON.stringify(E.slim(spec)).replace(/</g, "\\u003c") + ", { sample: Number(new URLSearchParams(location.search).get(\"s\")) || 0 });</script>\n</body>\n</html>\n";
  }

  // ---------- AI drafting ----------
  const EXAMPLE = { experiment: "enzyme", overtime: "fishery", sampling: "genetics", unknowns: "minerals", scenario: "source" };
  const FORMULAS = "FORMULAS are plain arithmetic text: + - * / ^ ( ) and comparisons, with these functions only: " + Object.keys(E.FN).join(", ") + ", and the constants pi and e. sind/cosd/tand take degrees. if(condition, a, b). clamp(v, low, high). bell(v, middle, spread) is 1 at the middle. pulse(t, start, width, every) is 1 during each pulse. titration(acidM, acidVolume, baseM, baseVolume, pKa) gives pH; pKa 0 means a strong acid. A formula can use constants (consts), hidden values, inputs, and calc or outputs listed before it. No other names, no units, no equals signs.";
  const PARTS = {
    experiment: "inputs: what students change (min, max, step, value; or options with label and numeric value). calc: working values in order. outputs: what they measure, with expr, noise (\"2%\" or an absolute standard deviation) and digits. hidden + samples: values students must find, with 6 samples of realistic numbers. scene.type is one of " + E.SCENES.join(", ") + "; use none unless one truly fits. curves is optional, for a live graph of model lines.",
    overtime: "time.end and time.unit; stocks: quantities with init and rate (rate of change per time unit, using t, stocks, calc and inputs), min 0 where they can't be negative. calc formulas may use t and stocks. outputs are optional quantities worked out from stocks. Rates must be slow enough that nothing changes by more than about 5% of its size in 1/2000 of the run.",
    sampling: "draw.type \"counts\" with n and categories (each p is a chance), or \"numbers\" with n, shape (normal, uniform or skewed), mean and sd. n and the chances can use the inputs and hidden values.",
    unknowns: "tests (id, label, how) and 6 to 10 specimens, each with a typical, well-established result for every test. Every pair of specimens must differ on at least one test. If a test isn't used for a specimen, say so in the result.",
    scenario: "nodes: the first is the start. Each has an id, title, text and either choices (text, to, feedback, effects on meters) or end (\"best\", \"good\", \"fair\" or \"poor\"). 8 to 12 nodes, 2 to 4 choices each, at least 3 endings, no dead ends. Good choices shouldn't be obvious from their wording or length. meters: 1 or 2 measures."
  };
  function prompt({ kind, topic, course, level, notes, spec, change }) {
    const lib = global.LabLibrary.LABS, ex = spec || lib.find((l) => l.id === EXAMPLE[kind]);
    return "You design virtual labs for community college courses, of the quality commercial publishers sell. " + (spec ? "Revise the lab below as the instructor asks. Keep everything they didn't ask to change." : "Write a new lab.") + "\n\n" +
      (spec ? "THE INSTRUCTOR'S REQUEST:\n" + change + "\n" : "TOPIC: " + topic + "\nCOURSE: " + (course || "not given") + "\nSTUDENTS: " + (level || "first- or second-year college students") + (notes ? "\nINSTRUCTOR'S NOTES: " + notes : "") + "\n") +
      "\nKIND OF LAB: " + kind + ". " + PARTS[kind] + "\n\n" + (kind === "unknowns" || kind === "scenario" ? "" : FORMULAS + "\n\n") +
      "RULES\n- Accuracy comes first. Use the standard, accepted model and realistic values with correct units. If a value is simplified or made up, say so in \"limits\".\n- Never invent studies, statistics or real people. Don't give medical, legal or financial advice; keep any drug or patient fictional and say so.\n- objectives: 2 to 4, each starting with a verb. background: 3 or 4 short paragraphs separated by blank lines. steps: 4 to 6 instructions. limits: what the model leaves out.\n- prelab: 1 or 2 multiple-choice questions answerable from the background. predict: one question to answer before starting. minRows: readings to expect.\n- analysis: 3 to 5 questions. Types: choice (options, answer = index from 0), number (answer = a number or a formula, unit, tolerance such as \"8%\"), text (model = what a good answer includes)" + (kind === "unknowns" ? ", specimen (asks which one it is)" : "") + ". Set \"canvas\": true on every choice" + (kind === "unknowns" ? ", specimen" : "") + " and number question. At least one text question that asks students to argue from their data.\n- A question whose answer depends on the hidden values says \"Use sample {sample}.\" and its answer is a formula using those names. The tolerance must allow for the scatter in the data.\n- Every wrong choice should reflect a real misunderstanding, and the right one shouldn't stand out by length.\n- Write in plain, direct language. Plain text only: no Markdown and no LaTeX. Use characters like ², ₂, °, × and μ.\n\n" +
      (spec ? "THE LAB TO REVISE" : "AN EXAMPLE of the format, on a different topic (match its structure, not its content)") + ":\n" + JSON.stringify(E.slim(E.normalize(ex))) + "\n\nReturn only the lab as one JSON object with \"kind\": \"" + kind + "\".";
  }
  // Drafts or revises a lab, checks it, and sends any errors back to be fixed (twice at most).
  async function draft(ask, { onStep = () => {}, signal } = {}) {
    const base = prompt(ask);
    let p = base, last = null;
    for (let i = 0; i < 3; i++) {
      onStep(i ? "Fixing " + last.errors.length + " problem" + (last.errors.length === 1 ? "" : "s") + " the check found…" : ask.spec ? "Revising the lab…" : "Drafting the lab…");
      const r = await global.AiProviders.callJson(p, { plain: true, signal, timeoutMs: 180000 });
      if (!r || !r.data || typeof r.data !== "object") throw new Error("The AI didn't return a lab. Try again.");
      const got = Array.isArray(r.data) ? r.data[0] : r.data.lab || r.data;
      const c = E.check({ ...got, kind: ask.kind, ...(ask.spec ? { id: ask.spec.id, author: ask.spec.author, license: ask.spec.license } : { author: "", source: "Drafted with AI and reviewed by the instructor." }) });
      if (!last || c.errors.length <= last.errors.length) last = c;
      if (c.ok) return c;
      p = base + "\n\nYour last version was:\n" + JSON.stringify(E.slim(c.spec)) + "\n\nThe lab program checked it and found these problems. Return the whole corrected lab:\n- " + c.errors.slice(0, 15).join("\n- ");
    }
    return last;
  }

  global.LabExport = { pageUrl, studentLink, embedCode, zip, canvasFiles, canvasPackage, standalone, keyHtml, quizParts, prompt, draft };
})(typeof window !== "undefined" ? window : globalThis);
