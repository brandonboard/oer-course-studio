// Builds a Canvas-format Common Cartridge (the format Canvas's own course export uses), so HTML
// comes in as Canvas pages, materials as quizzes, pages and files, and modules keep their order.
// Follows Canvas's importer (lib/cc/importer/canvas): a resource whose href is
// course_settings/canvas_export.txt marks the package; modules come from
// course_settings/module_meta.xml; pages are wiki_content/*.html with <meta name="identifier">;
// files live under web_resources/; quizzes are QTI 1.2 in non_cc_assessments/ with
// <id>/assessment_meta.xml. Assignments and discussions use the standard CC resources, which
// Canvas also reads. Other LMSs still get a valid CC 1.1 package (organization + resources).
(function (global) {
  const NL = "\n";
  const CANVAS_NS = "http://canvas.instructure.com/xsd/cccv1p0";
  const CANVAS_XSD = "https://canvas.instructure.com/xsd/cccv1p0.xsd";
  const LOR = "associatedcontent/imscc_xmlv1p1/learning-application-resource";
  const x = (t) => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const slugify = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "page";

  // Links Canvas rewrites on import.
  const pageLink = (urlName) => "$WIKI_REFERENCE$/pages/" + urlName;
  const quizLink = (id) => "$CANVAS_OBJECT_REFERENCE$/quizzes/" + id;
  const assignmentLink = (id) => "$CANVAS_OBJECT_REFERENCE$/assignments/" + id;
  const discussionLink = (id) => "$CANVAS_OBJECT_REFERENCE$/discussion_topics/" + id;
  // Canvas shows an item's title as its top heading, so the text under it starts at h2 and never skips a level.
  function headingLevels(html) {
    const stack = [];
    let level = 0;
    return String(html || "").replace(/<(\/?)h([1-6])(\b[^>]*)>/gi, (m, slash, n, rest) => {
      if (slash) return "</h" + level + ">";
      const was = Number(n);
      while (stack.length && stack[stack.length - 1][0] >= was) stack.pop();
      level = Math.min(6, stack.length ? stack[stack.length - 1][1] + 1 : 2);
      stack.push([was, level]);
      return "<h" + level + rest + ">";
    });
  }
  const fileLink = (path) => "$IMS-CC-FILEBASE$/" + String(path).replace(/^web_resources\//, "");

  function pageHtml(title, identifier, body, { published = true } = {}) {
    return [
      "<html lang=\"en\">",
      "<head>",
      '<meta http-equiv="Content-Type" content="text/html; charset=utf-8">',
      "<title>" + x(title) + "</title>",
      '<meta name="identifier" content="' + x(identifier) + '">',
      '<meta name="editing_roles" content="teachers">',
      '<meta name="workflow_state" content="' + (published ? "active" : "unpublished") + '">',
      "</head>",
      "<body>",
      headingLevels(body),
      "</body>",
      "</html>"
    ].join(NL);
  }

  // ---------- Questions ----------
  // q: { type: multiple_choice | true_false | short_answer | numerical | essay, text, choices, correct (index),
  //      accepted: [text], exact, margin, correctFeedback, incorrectFeedback, generalFeedback, points }
  const QTYPE = {
    multiple_choice: "multiple_choice_question",
    true_false: "true_false_question",
    short_answer: "short_answer_question",
    numerical: "numerical_question",
    essay: "essay_question",
    matching: "matching_question",
    multiple_answers: "multiple_answers_question",
    fill_in_blanks: "fill_in_multiple_blanks_question",
    dropdowns: "multiple_dropdowns_question",
    // New Quizzes only (see quizQuestionsFromItems' engine option).
    new_dropdowns: "fill_in_multiple_blanks_question",
    ordering: "ordering_question",
    categorization: "categorization_question",
    passage: "text_only_question", // a passage or case shown before its questions (New Quizzes: a stimulus)
    formula: "calculated_question"
  };
  const CC_PROFILE = {
    multiple_choice: "cc.multiple_choice.v0p1",
    true_false: "cc.true_false.v0p1",
    short_answer: "cc.fib.v0p1",
    numerical: "cc.fib.v0p1",
    essay: "cc.essay.v0p1",
    matching: "cc.essay.v0p1",
    multiple_answers: "cc.multiple_response.v0p1",
    fill_in_blanks: "cc.essay.v0p1",
    dropdowns: "cc.essay.v0p1",
    formula: "cc.fib.v0p1"
  };
  const mat = (html) => '<material><mattext texttype="text/html">' + x(html) + "</mattext></material>";
  const meta = (label, value) => "<qtimetadatafield><fieldlabel>" + x(label) + "</fieldlabel><fieldentry>" + x(value) + "</fieldentry></qtimetadatafield>";
  const para = (t) => "<p>" + x(t).replace(/\n/g, "<br>") + "</p>";
  const fb = (id, text) => (text ? '<itemfeedback ident="' + id + '"><flow_mat>' + mat(para(text)) + "</flow_mat></itemfeedback>" : "");
  const other = (cont, ref) => '<respcondition continue="' + cont + '"><conditionvar><other/></conditionvar>' + (ref ? '<displayfeedback feedbacktype="Response" linkrefid="' + ref + '"/>' : "") + "</respcondition>";

  // A steady, UUID-shaped id made from a text (New Quizzes names its answers this way).
  function uuidFor(t) {
    const h = (seed) => { let v = seed >>> 0; for (const c of String(t)) { v ^= c.codePointAt(0); v = Math.imul(v, 16777619) >>> 0; } v ^= v >>> 13; v = Math.imul(v, 0x5bd1e995) >>> 0; return ((v ^ (v >>> 15)) >>> 0).toString(16).padStart(8, "0"); };
    const s = h(2166136261) + h(84696351) + h(1540483477) + h(3266489917);
    return s.slice(0, 8) + "-" + s.slice(8, 12) + "-4" + s.slice(13, 16) + "-a" + s.slice(17, 20) + "-" + s.slice(20, 32);
  }
  // The same mixed-up order every time, never the order given (for ordering items and answer lists).
  function mixed(list) {
    const out = (list || []).map((v, i) => ({ v, i, k: uuidFor("mix" + i + "|" + (typeof v === "string" ? v : JSON.stringify(v))) })).sort((a, b) => (a.k < b.k ? -1 : 1));
    if (out.length > 1 && out.every((o, i) => o.i === i)) out.push(out.shift());
    return out.map((o) => o.v);
  }
  const ordinal = (n) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  // Ordering and categorization as a matching question, for places without those types (Classic Quizzes,
  // other LMSs, Moodle): each item is matched to its position or its group. Other questions come back as they are.
  function asMatching(q) {
    if (q && q.type === "ordering" && (q.items || []).filter(Boolean).length >= 2) {
      const items = q.items.filter(Boolean);
      return { ...q, type: "matching", options: [], points: 1, pairs: mixed(items.map((left, i) => ({ left, right: ordinal(i + 1) }))) };
    }
    if (q && q.type === "categorization") {
      const cats = (q.categories || []).filter((c) => c && c.name && (c.items || []).filter(Boolean).length);
      if (cats.length < 2) return q;
      const loose = (q.distractors || []).filter(Boolean);
      return { ...q, type: "matching", options: [], points: 1, distractors: [],
        pairs: mixed([...cats.flatMap((c) => c.items.filter(Boolean).map((left) => ({ left, right: c.name }))), ...loose.map((left) => ({ left, right: "None of these" }))]) };
    }
    return q;
  }

  function questionItem(qIn, ident, forCc, stimulusId = "") {
    // Common Cartridge has no matching type: other LMSs get the pairs to match as an essay question.
    const q = forCc && qIn.type === "matching"
      ? (() => {
          const pairs = qIn.pairs || [];
          // Answers listed in a shifted order, so no answer sits beside its own item.
          const answers = [...new Set([...pairs.map((p) => p.right), ...(qIn.distractors || [])])];
          const shown = answers.map((_, i) => answers[(i + 1) % answers.length]);
          return { ...qIn, type: "essay", html: (qIn.html || para(qIn.text)) + "<p>Match each numbered item with a lettered answer (write pairs like 1-C):</p><ol>" +
            pairs.map((p) => "<li>" + x(p.left) + "</li>").join("") + "</ol><ol type='A'>" + shown.map((a) => "<li>" + x(a) + "</li>").join("") + "</ol>" };
        })()
      : forCc && qIn.type === "formula"
        // Common Cartridge has no algorithmic type: other LMSs get one version of it as a numeric question.
        ? (() => { const v = global.CourseExtras.formulaInstance(qIn, "cc"); return { ...qIn, type: "numerical", text: v.text, html: null, exact: Number(v.answer.toFixed(qIn.answerDecimals ?? 2)), margin: qIn.tolerance || 0 }; })()
        : forCc && qIn.type === "fill_in_blanks"
        // Common Cartridge has no multi-blank type: other LMSs get it as a question with blanks to fill in by hand.
        ? { ...qIn, type: "essay", html: para(String(qIn.text || "").replace(/\[(b\d+)\]/g, "_____")) }
        : forCc && qIn.type === "dropdowns"
        ? { ...qIn, type: "essay", html: para(String(qIn.text || "").replace(/\[(b\d+)\]/g, (m, b) => "_____ (" + mixed((qIn.blanks || {})[b] || []).join(" / ") + ")")) }
        : qIn;
    if (q.type === "passage") {
      return '<item ident="' + ident + '" title="' + x(q.title || "Passage") + '"><itemmetadata><qtimetadata>' + meta("question_type", QTYPE.passage) + meta("points_possible", 0) +
        meta("original_answer_ids", "") + (q.stimulus ? meta("passage", "false") : "") + '</qtimetadata></itemmetadata><presentation><material' + (q.stimulus ? ' orientation="left"' : "") + '><mattext texttype="text/html">' + x("<div>" + q.html + "</div>") + "</mattext></material></presentation></item>";
    }
    const type = QTYPE[q.type] ? q.type : "essay";
    const pts = q.points != null ? q.points : 1;
    const choices = type === "true_false" ? ["True", "False"] : (q.choices || []);
    const answerIds = type === "ordering" ? (q.items || []).map((t, i) => uuidFor(ident + "|item" + i))
      : type === "new_dropdowns" ? Object.keys(q.blanks || {}).flatMap((b) => (q.blanks[b] || []).map((a, k) => uuidFor(ident + "|" + b + "|" + k)))
      : choices.map((c, i) => ident + "_a" + (i + 1));
    const header =
      '<item ident="' + ident + '" title="Question">' +
      "<itemmetadata><qtimetadata>" +
      (forCc ? meta("cc_profile", CC_PROFILE[type]) + meta("cc_weighting", pts) : meta("question_type", QTYPE[type]) + meta("points_possible", pts) + meta("original_answer_ids", type === "new_dropdowns" ? JSON.stringify(answerIds) : answerIds.join(",")) +
        (type === "categorization" ? meta("score_method", "all_or_nothing") : "") + (stimulusId ? meta("parent_stimulus_item_ident", stimulusId) : "")) +
      "</qtimetadata></itemmetadata>";
    // New Quizzes marks a drop-down in the text by the blank's own id.
    const stem = type === "new_dropdowns" ? { ...q, html: q.html && q.html.replace(/\[(b\d+)\]/g, (m, b) => "[" + uuidFor(ident + "|" + b) + "]"), text: String(q.text || "").replace(/\[(b\d+)\]/g, (m, b) => "[" + uuidFor(ident + "|" + b) + "]") } : q;
    let presentation = "<presentation>" + mat("<div>" + (stem.html || para(stem.text)) + "</div>");
    let res = '<resprocessing><outcomes><decvar maxvalue="100" minvalue="0" varname="SCORE" vartype="Decimal"/></outcomes>';
    const newOnly = ["ordering", "categorization", "new_dropdowns"].includes(type);
    if (q.generalFeedback && !newOnly) res += other("Yes", "general_fb");
    if (type === "multiple_choice" || type === "true_false") {
      presentation += '<response_lid ident="response1" rcardinality="Single"><render_choice>' +
        choices.map((c, i) => '<response_label ident="' + answerIds[i] + '"><material><mattext texttype="text/plain">' + x(c) + "</mattext></material></response_label>").join("") +
        "</render_choice></response_lid>";
      const correctId = answerIds[Math.max(0, Math.min(choices.length - 1, q.correct || 0))];
      res += '<respcondition continue="No"><conditionvar><varequal respident="response1">' + correctId + '</varequal></conditionvar><setvar action="Set" varname="SCORE">100</setvar>' +
        (q.correctFeedback ? '<displayfeedback feedbacktype="Response" linkrefid="correct_fb"/>' : "") + "</respcondition>";
    } else if (type === "formula") {
      // Canvas's formula (calculated) question: [name] in the text, variable ranges, the formula, and 20
      // worked sets of numbers. The answers are computed here, so grading doesn't depend on Canvas re-reading
      // the formula; Canvas hands each student one of the sets.
      presentation += '<response_str ident="response1" rcardinality="Single"><render_fib fibtype="Decimal"><response_label ident="answer1"/></render_fib></response_str>';
      res += '<respcondition title="correct"><conditionvar><other/></conditionvar><setvar varname="SCORE" action="Set">100</setvar></respcondition>' +
        '<respcondition title="incorrect"><conditionvar><not><other/></not></conditionvar><setvar varname="SCORE" action="Set">0</setvar></respcondition>';
      const sets = [];
      for (let k = 0; k < 20; k++) { const v = global.CourseExtras.formulaInstance(q, "set" + k); if (Number.isFinite(v.answer)) sets.push(v); }
      const dp = q.answerDecimals ?? 2;
      q.calc = "<itemproc_extension><calculated><answer_tolerance>" + (Number(q.tolerance) || 0) + "</answer_tolerance>" +
        '<formulas decimal_places="' + dp + '"><formula>' + x(q.formula) + "</formula></formulas><vars>" +
        (q.variables || []).map((v) => '<var name="' + x(v.name) + '" scale="' + (v.decimals || 0) + '"><min>' + v.min + "</min><max>" + v.max + "</max></var>").join("") +
        "</vars><var_sets>" + sets.map((v, k) => '<var_set ident="' + (k + 1) + '">' + Object.entries(v.values).map(([n, val]) => '<var name="' + x(n) + '">' + val + "</var>").join("") + "<answer>" + Number(v.answer.toFixed(dp)) + "</answer></var_set>").join("") +
        "</var_sets></calculated></itemproc_extension>";
    } else if (type === "multiple_answers") {
      // Select all that apply: full credit only for exactly the correct set.
      const right = new Set((q.correctSet || []).filter((i) => i >= 0 && i < choices.length));
      presentation += '<response_lid ident="response1" rcardinality="Multiple"><render_choice>' +
        choices.map((c, i) => '<response_label ident="' + answerIds[i] + '"><material><mattext texttype="text/plain">' + x(c) + "</mattext></material></response_label>").join("") +
        "</render_choice></response_lid>";
      res += '<respcondition continue="No"><conditionvar><and>' +
        choices.map((c, i) => (right.has(i) ? '<varequal respident="response1">' + answerIds[i] + "</varequal>" : '<not><varequal respident="response1">' + answerIds[i] + "</varequal></not>")).join("") +
        '</and></conditionvar><setvar action="Set" varname="SCORE">100</setvar>' + (q.correctFeedback ? '<displayfeedback feedbacktype="Response" linkrefid="correct_fb"/>' : "") + "</respcondition>";
    } else if (type === "fill_in_blanks") {
      // Canvas's fill in multiple blanks: [b1], [b2] in the text; each blank lists its accepted answers.
      const ids = Object.keys(q.blanks || {});
      const each = ids.length ? Math.round((100 / ids.length) * 100) / 100 : 0;
      ids.forEach((b, bi) => {
        const answers = (q.blanks[b] || []).map(String);
        presentation += '<response_lid ident="response_' + x(b) + '"><material><mattext>' + x(b) + "</mattext></material><render_choice>" +
          answers.map((a, k) => '<response_label ident="' + ident + "_b" + (bi + 1) + "_" + (k + 1) + '"><material><mattext texttype="text/plain">' + x(a) + "</mattext></material></response_label>").join("") +
          "</render_choice></response_lid>";
        answers.forEach((a, k) => {
          res += '<respcondition><conditionvar><varequal respident="response_' + x(b) + '">' + ident + "_b" + (bi + 1) + "_" + (k + 1) + '</varequal></conditionvar><setvar varname="SCORE" action="Add">' + each + "</setvar></respcondition>";
        });
      });
    } else if (type === "ordering") {
      // New Quizzes' ordering: the items in a mixed order, then their ids in the right order.
      const at = mixed((q.items || []).map((t, i) => i));
      presentation += '<response_lid ident="response1" rcardinality="Ordered"><render_extension><material position="top"><mattext/></material><ims_render_object shuffle="No"><flow_label>' +
        at.map((i) => '<response_label ident="' + answerIds[i] + '"><material><mattext texttype="text/html">' + x(x(q.items[i])) + "</mattext></material></response_label>").join("") +
        '</flow_label></ims_render_object><material position="bottom"><mattext/></material></render_extension></response_lid>';
      res = '<resprocessing><outcomes><decvar defaultval="1" varname="ORDERSCORE" vartype="Integer"/></outcomes><respcondition continue="No"><conditionvar>' +
        answerIds.map((id) => '<varequal respident="response1">' + id + "</varequal>").join("") + '</conditionvar><setvar action="Set" varname="SCORE">100</setvar></respcondition>';
    } else if (type === "categorization") {
      // New Quizzes' categorization: every category offers every item (extras included); each lists its own as right.
      const cats = (q.categories || []).filter((c) => c && c.name && (c.items || []).length);
      const all = mixed([...cats.flatMap((c, ci) => c.items.map((t, k) => ({ t, id: uuidFor(ident + "|c" + ci + "|" + k), ci }))), ...(q.distractors || []).map((t, k) => ({ t, id: uuidFor(ident + "|x" + k), ci: -1 }))]);
      const each = cats.length ? (Math.floor(10000 / cats.length) / 100).toFixed(2) : "0";
      cats.forEach((c, ci) => {
        const cid = uuidFor(ident + "|cat" + ci);
        presentation += '<response_lid ident="' + cid + '" rcardinality="Multiple"><material><mattext texttype="text/plain">' + x(c.name) + "</mattext></material><render_choice>" +
          all.map((o) => '<response_label ident="' + o.id + '"><material><mattext texttype="text/plain">' + x(o.t) + "</mattext></material></response_label>").join("") + "</render_choice></response_lid>";
        res += "<respcondition><conditionvar>" + all.filter((o) => o.ci === ci).map((o) => '<varequal respident="' + cid + '">' + o.id + "</varequal>").join("") +
          '</conditionvar><setvar action="Add" varname="SCORE">' + each + "</setvar></respcondition>";
      });
    } else if (type === "dropdowns" || type === "new_dropdowns") {
      // A menu in the text for each [b1], [b2]; the first choice listed is the right one, shown in a mixed order.
      const ids = Object.keys(q.blanks || {});
      const each = ids.length ? (Math.floor(10000 / ids.length) / 100).toFixed(2) : "0";
      ids.forEach((b) => {
        const opts = (q.blanks[b] || []).map((t, k) => ({ t: String(t), k, id: type === "new_dropdowns" ? uuidFor(ident + "|" + b + "|" + k) : ident + "_" + b + "_" + (k + 1) }));
        const rid = "response_" + (type === "new_dropdowns" ? uuidFor(ident + "|" + b) : b);
        presentation += '<response_lid ident="' + rid + '"><material><mattext>' + x(type === "new_dropdowns" ? (opts[0] || {}).t : b) + "</mattext></material><render_choice>" +
          mixed(opts).map((o, pos) => "<response_label" + (type === "new_dropdowns" ? ' scoring_algorithm="Equivalence" answer_type="dropdown" position="' + (pos + 1) + '"' : "") + ' ident="' + o.id + '"><material><mattext texttype="text/plain">' + x(o.t) + "</mattext></material></response_label>").join("") +
          "</render_choice></response_lid>";
        if (opts.length) res += '<respcondition><conditionvar><varequal respident="' + rid + '">' + opts[0].id + '</varequal></conditionvar><setvar action="Add" varname="SCORE">' + each + "</setvar></respcondition>";
      });
    } else if (type === "short_answer") {
      presentation += '<response_str ident="response1" rcardinality="Single"><render_fib><response_label ident="answer1" rshuffle="No"/></render_fib></response_str>';
      res += '<respcondition continue="No"><conditionvar>' + (q.accepted || []).map((a) => '<varequal respident="response1">' + x(a) + "</varequal>").join("") +
        '</conditionvar><setvar action="Set" varname="SCORE">100</setvar>' + (q.correctFeedback ? '<displayfeedback feedbacktype="Response" linkrefid="correct_fb"/>' : "") + "</respcondition>";
    } else if (type === "matching") {
      // Canvas's matching question: one response per left-hand item, each choosing from every right-hand answer.
      const pairs = (q.pairs || []).filter((p) => p && p.left && p.right);
      const rights = [...new Set([...pairs.map((p) => p.right), ...((q.distractors || []).filter(Boolean))])]; // a group can be the match of several items
      const rightIds = rights.map((_, i) => ident + "_m" + (i + 1));
      const each = pairs.length ? Math.round((100 / pairs.length) * 100) / 100 : 0;
      pairs.forEach((p, i) => {
        presentation += '<response_lid ident="response_' + ident + "_l" + (i + 1) + '"><material><mattext texttype="text/plain">' + x(p.left) + "</mattext></material><render_choice>" +
          rights.map((r, k) => '<response_label ident="' + rightIds[k] + '"><material><mattext>' + x(r) + "</mattext></material></response_label>").join("") +
          "</render_choice></response_lid>";
        res += '<respcondition><conditionvar><varequal respident="response_' + ident + "_l" + (i + 1) + '">' + rightIds[rights.indexOf(p.right)] + '</varequal></conditionvar><setvar varname="SCORE" action="Add">' + each + "</setvar></respcondition>";
      });
    } else if (type === "numerical") {
      presentation += '<response_str ident="response1" rcardinality="Single"><render_fib fibtype="Decimal"><response_label ident="answer1"/></render_fib></response_str>';
      const exact = Number(q.exact);
      const margin = Math.abs(Number(q.margin) || 0);
      res += '<respcondition continue="No"><conditionvar><or><varequal respident="response1">' + exact + "</varequal>" +
        (margin ? '<and><vargte respident="response1">' + (exact - margin) + '</vargte><varlte respident="response1">' + (exact + margin) + "</varlte></and>" : "") +
        '</or></conditionvar><setvar action="Set" varname="SCORE">100</setvar>' + (q.correctFeedback ? '<displayfeedback feedbacktype="Response" linkrefid="correct_fb"/>' : "") + "</respcondition>";
    } else {
      presentation += '<response_str ident="response1" rcardinality="Single"><render_fib><response_label ident="answer1" rshuffle="No"/></render_fib></response_str>';
      res += other("No");
    }
    if (q.generalFeedback && newOnly) res += other("Yes", "general_fb");
    if (q.incorrectFeedback && type !== "essay") res += other("Yes", "general_incorrect_fb");
    res += "</resprocessing>";
    presentation += "</presentation>";
    return header + presentation + res + (type === "formula" && q.calc ? q.calc : "") +
      fb("general_fb", q.generalFeedback) + fb("correct_fb", q.correctFeedback) + fb("general_incorrect_fb", q.incorrectFeedback) +
      "</item>";
  }

  // groups: [{ id, title, bankId, pick, points }]: question groups that draw `pick` questions at random from
  // the bank `bankId` (a bank() in the same package), each worth `points`. Canvas imports them as question
  // groups linked to that bank (Classic Quizzes).
  function groupSection(g) {
    return [
      '      <section ident="' + x(g.id) + '" title="' + x(g.title || "Question group") + '">',
      "        <selection_ordering>",
      "          <selection>",
      "            <sourcebank_ref>" + x(g.bankId) + "</sourcebank_ref>",
      "            <selection_number>" + g.pick + "</selection_number>",
      "            <selection_extension>",
      "              <points_per_item>" + (g.points != null ? g.points : 1) + "</points_per_item>",
      "            </selection_extension>",
      "          </selection>",
      "        </selection_ordering>",
      "      </section>"
    ].join(NL);
  }
  // A quiz's items. A passage comes before its questions (fromPassage); New Quizzes attaches them to it. Common
  // Cartridge has no text-only item, so other LMSs get the passage at the top of its first question.
  function quizItems(questions, id, forCc) {
    let stimulus = "", lead = "";
    const out = [];
    questions.forEach((q, i) => {
      const ident = id + "_q" + (i + 1);
      if (q.type === "passage") {
        stimulus = q.stimulus && !forCc ? ident : "";
        if (forCc) { lead = q.html; return; }
      } else if (!q.fromPassage) { stimulus = ""; lead = ""; }
      const shown = forCc && lead && q.type !== "passage" ? { ...q, html: lead + (q.html || para(q.text)) } : q;
      if (q.type !== "passage") lead = "";
      out.push("      " + questionItem(shown, ident, forCc, q.type !== "passage" && q.fromPassage ? stimulus : ""));
    });
    return out;
  }
  function qtiXml(id, title, questions, forCc, { attempts = -1, groups = [] } = {}) {
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<questestinterop xmlns="http://www.imsglobal.org/xsd/ims_qtiasiv1p2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.imsglobal.org/xsd/ims_qtiasiv1p2 ' +
        (forCc ? "http://www.imsglobal.org/profile/cc/ccv1p1/ccv1p1_qtiasiv1p2p1_v1p0.xsd" : "http://www.imsglobal.org/xsd/ims_qtiasiv1p2p1.xsd") + '">',
      '  <assessment ident="' + x(id) + '" title="' + x(title) + '">',
      "    <qtimetadata>" + (forCc ? meta("cc_profile", "cc.exam.v0p1") + meta("qmd_assessmenttype", "Examination") + meta("qmd_scoretype", "Percentage") : "") +
        meta("cc_maxattempts", attempts === -1 ? "unlimited" : attempts) + "</qtimetadata>",
      '    <section ident="root_section">',
      quizItems(questions, id, forCc).join(NL),
      ...groups.map(groupSection),
      "    </section>",
      "  </assessment>",
      "</questestinterop>"
    ].join(NL);
  }

  // quiz: { id, title, description (html), practice (bool), questions, groups (see qtiXml), dueAt, published }
  function quizFiles(quiz) {
    const groups = quiz.groups || [];
    const points = quiz.questions.reduce((t, q) => t + (q.points != null ? q.points : 1), 0) + groups.reduce((t, g) => t + g.pick * (g.points != null ? g.points : 1), 0);
    const practice = Boolean(quiz.practice);
    const attempts = practice ? -1 : (quiz.attempts || 1);
    const assignmentBlock = practice ? "" : [
      '  <assignment identifier="' + x(quiz.id) + '_asg">',
      "    <title>" + x(quiz.title) + "</title>",
      quiz.dueAt ? "    <due_at>" + x(quiz.dueAt) + "</due_at>" : "",
      "    <points_possible>" + points + "</points_possible>",
      "    <grading_type>points</grading_type>",
      "    <submission_types>online_quiz</submission_types>",
      "    <workflow_state>" + (quiz.published ? "published" : "unpublished") + "</workflow_state>",
      "    <quiz_identifierref>" + x(quiz.id) + "</quiz_identifierref>",
      "  </assignment>"
    ].filter(Boolean).join(NL);
    const metaXml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<quiz identifier="' + x(quiz.id) + '" xmlns="' + CANVAS_NS + '" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="' + CANVAS_NS + " " + CANVAS_XSD + '">',
      "  <title>" + x(quiz.title) + "</title>",
      "  <description>" + x(quiz.description || "") + "</description>",
      quiz.dueAt && !practice ? "  <due_at>" + x(quiz.dueAt) + "</due_at>" : "",
      "  <shuffle_answers>" + (practice ? "false" : "true") + "</shuffle_answers>",
      "  <scoring_policy>keep_highest</scoring_policy>",
      "  <hide_results></hide_results>",
      "  <quiz_type>" + (practice ? "practice_quiz" : "assignment") + "</quiz_type>",
      "  <points_possible>" + points + "</points_possible>",
      "  <show_correct_answers>" + (practice ? "true" : "false") + "</show_correct_answers>",
      "  <allowed_attempts>" + attempts + "</allowed_attempts>",
      "  <one_question_at_a_time>false</one_question_at_a_time>",
      "  <cant_go_back>false</cant_go_back>",
      "  <available>" + (quiz.published ? "true" : "false") + "</available>",
      "  <one_time_results>false</one_time_results>",
      "  <show_correct_answers_last_attempt>false</show_correct_answers_last_attempt>",
      "  <only_visible_to_overrides>false</only_visible_to_overrides>",
      assignmentBlock,
      "</quiz>"
    ].filter(Boolean).join(NL);
    const files = {};
    files[quiz.id + "/assessment_qti.xml"] = qtiXml(quiz.id, quiz.title, quiz.questions, true, { attempts, groups });
    files["non_cc_assessments/" + quiz.id + ".xml.qti"] = qtiXml(quiz.id, quiz.title, quiz.questions, false, { attempts, groups });
    files[quiz.id + "/assessment_meta.xml"] = metaXml;
    const resources = [
      '    <resource identifier="' + x(quiz.id) + '" type="imsqti_xmlv1p2/imscc_xmlv1p1/assessment"><file href="' + quiz.id + '/assessment_qti.xml"/><dependency identifierref="' + x(quiz.id) + '_meta"/></resource>',
      '    <resource identifier="' + x(quiz.id) + '_meta" type="' + LOR + '" href="' + quiz.id + '/assessment_meta.xml"><file href="' + quiz.id + '/assessment_meta.xml"/><file href="non_cc_assessments/' + quiz.id + '.xml.qti"/></resource>'
    ];
    return { files, resources, points };
  }

  // ---------- Modules ----------
  // modules: [{ id, title, published, items: [{ id, type: WikiPage|Assignment|Quizzes::Quiz|DiscussionTopic|Attachment|ExternalUrl|ContextModuleSubHeader, title, ref, url, indent, newTab }] }]
  function moduleMetaXml(modules) {
    const out = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<modules xmlns="' + CANVAS_NS + '" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="' + CANVAS_NS + " " + CANVAS_XSD + '">'
    ];
    modules.forEach((m, mi) => {
      out.push('  <module identifier="' + x(m.id) + '">');
      out.push("    <title>" + x(m.title) + "</title>");
      out.push("    <workflow_state>" + (m.published ? "active" : "unpublished") + "</workflow_state>");
      out.push("    <position>" + (mi + 1) + "</position>");
      out.push("    <require_sequential_progress>false</require_sequential_progress>");
      out.push("    <locked>false</locked>");
      out.push("    <items>");
      m.items.forEach((it, ii) => {
        out.push('      <item identifier="' + x(it.id) + '">');
        out.push("        <content_type>" + x(it.type) + "</content_type>");
        out.push("        <workflow_state>" + (it.published === false ? "unpublished" : "active") + "</workflow_state>");
        out.push("        <title>" + x(it.title) + "</title>");
        if (it.ref) out.push("        <identifierref>" + x(it.ref) + "</identifierref>");
        if (it.url) out.push("        <url>" + x(it.url) + "</url>");
        out.push("        <position>" + (ii + 1) + "</position>");
        out.push("        <new_tab>" + (it.newTab ? "true" : "false") + "</new_tab>");
        out.push("        <indent>" + (it.indent || 0) + "</indent>");
        out.push("        <link_settings_json>null</link_settings_json>");
        out.push("      </item>");
      });
      out.push("    </items>");
      out.push("  </module>");
    });
    out.push("</modules>");
    return out.join(NL);
  }

  // ---------- Package ----------
  // A collector: add pages, files, quizzes, raw files and resources; then build the manifest.
  function createPackage({ identifier, title }) {
    const files = {};      // path → string | Blob
    const resources = [];  // manifest <resource> lines
    const orgItems = [];   // organization <item> lines (for LMSs that read the CC organization)
    const pageNames = new Set();
    const hiddenFolders = new Set(); // course-file folders students can't see (instructor-only files)
    const settingFiles = []; // extra course_settings files (rubrics.xml, …), listed with the settings resource
    const api = {
      files, resources, orgItems,
      // Adds a Canvas page; returns { id, urlName, link }.
      page(id, pageTitle, body, opts = {}) {
        let urlName = opts.urlName || slugify(pageTitle);
        let n = 2;
        while (pageNames.has(urlName)) urlName = (opts.urlName || slugify(pageTitle)) + "-" + n++;
        pageNames.add(urlName);
        const href = "wiki_content/" + urlName + ".html";
        files[href] = pageHtml(pageTitle, id, body, opts);
        resources.push('    <resource identifier="' + x(id) + '" type="webcontent" href="' + href + '"><file href="' + href + '"/></resource>');
        return { id, urlName, link: pageLink(urlName) };
      },
      // Adds a course file under web_resources/; returns { id, link }.
      // opts.hidden: put it in a folder that's hidden from students in Canvas.
      file(id, path, content, opts = {}) {
        const rel = String(path).replace(/^\/+/, "");
        if (opts.hidden) hiddenFolders.add(rel.split("/")[0]);
        const href = "web_resources/" + rel;
        files[href] = content;
        resources.push('    <resource identifier="' + x(id) + '" type="webcontent" href="' + href + '"><file href="' + href + '"/></resource>');
        return { id, link: fileLink(href), href };
      },
      quiz(quiz) {
        const q = quizFiles(quiz);
        Object.assign(files, q.files);
        resources.push(...q.resources);
        return { id: quiz.id, link: quizLink(quiz.id), points: q.points };
      },
      // A Canvas question bank (non_cc_assessments/<id>.xml.qti with an objectbank); Canvas lists it under
      // Quizzes → Manage question banks, for random question groups.
      bank({ id, title, questions }) {
        const href = "non_cc_assessments/" + id + ".xml.qti";
        files[href] = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<questestinterop xmlns="http://www.imsglobal.org/xsd/ims_qtiasiv1p2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.imsglobal.org/xsd/ims_qtiasiv1p2 http://www.imsglobal.org/xsd/ims_qtiasiv1p2p1.xsd">',
          '  <objectbank ident="' + x(id) + '">',
          "    <qtimetadata>" + meta("bank_title", title) + "</qtimetadata>",
          questions.map((q, i) => "    " + questionItem(q, id + "_q" + (i + 1), false)).join(NL),
          "  </objectbank>",
          "</questestinterop>"
        ].join(NL);
        resources.push('    <resource identifier="' + x(id) + '" type="associatedcontent/imscc_xmlv1p1/learning-application-resource" href="' + href + '"><file href="' + href + '"/></resource>');
        return { id };
      },
      raw(path, content) { files[path] = content; },
      // A Canvas course_settings file (e.g. course_settings/rubrics.xml), read with the course settings.
      setting(path, content) { files[path] = content; if (!settingFiles.includes(path)) settingFiles.push(path); },
      resource(line) { resources.push(line); },
      manifest(modules) {
        files["course_settings/module_meta.xml"] = moduleMetaXml(modules);
        files["course_settings/canvas_export.txt"] = "Exported from OER Course Studio in Canvas's course-export format.\n";
        if (hiddenFolders.size) {
          // Canvas reads folder visibility from files_meta.xml: these folders arrive hidden from students.
          files["course_settings/files_meta.xml"] = [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<fileMeta xmlns="' + CANVAS_NS + '" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="' + CANVAS_NS + " " + CANVAS_XSD + '">',
            "  <folders>",
            ...[...hiddenFolders].map((f) => '    <folder path="' + x(f) + '">' + NL + "      <hidden>true</hidden>" + NL + "    </folder>"),
            "  </folders>",
            "</fileMeta>"
          ].join(NL);
        }
        resources.push('    <resource identifier="' + x(identifier) + '_settings" type="' + LOR + '" href="course_settings/canvas_export.txt"><file href="course_settings/module_meta.xml"/>' +
          (hiddenFolders.size ? '<file href="course_settings/files_meta.xml"/>' : "") + settingFiles.map((f) => '<file href="' + x(f) + '"/>').join("") + '<file href="course_settings/canvas_export.txt"/></resource>');
        // Other LMSs read the organization and ignore Canvas's unpublished settings, so instructor-only
        // items are gathered under one clearly labeled heading there.
        const orgItem = (it) => '          <item identifier="org_' + x(it.id) + '" identifierref="' + x(it.ref) + '"><title>' + x(it.title) + "</title></item>";
        const org = modules.map((m) => [
          '        <item identifier="org_' + x(m.id) + '">',
          "          <title>" + x(m.title) + "</title>",
          ...m.items.filter((it) => it.ref && (it.published !== false || it.keepInModule)).map(orgItem),
          "        </item>"
        ].join(NL));
        // keepInModule: unpublished only until the instructor finishes it (Start Here), so it stays in its module.
        const hiddenItems = modules.flatMap((m) => m.items.filter((it) => it.ref && it.published === false && !it.keepInModule).map((it) => ({ ...it, title: m.title + ": " + it.title })));
        if (hiddenItems.length) {
          org.push(['        <item identifier="org_instructor_only">', "          <title>Instructor only (hide before publishing)</title>", ...hiddenItems.map(orgItem), "        </item>"].join(NL));
        }
        return [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<manifest identifier="' + x(identifier) + '" xmlns="http://www.imsglobal.org/xsd/imsccv1p1/imscp_v1p1" xmlns:lom="http://ltsc.ieee.org/xsd/imsccv1p1/LOM/resource" xmlns:lomimscc="http://ltsc.ieee.org/xsd/imsccv1p1/LOM/manifest" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
          "  <metadata>",
          "    <schema>IMS Common Cartridge</schema>",
          "    <schemaversion>1.1.0</schemaversion>",
          '    <lomimscc:lom><lomimscc:general><lomimscc:title><lomimscc:string language="en-US">' + x(title) + "</lomimscc:string></lomimscc:title></lomimscc:general></lomimscc:lom>",
          "  </metadata>",
          modules.length ? '  <organizations default="org_1">' : "  <organizations/>",
          modules.length ? '    <organization identifier="org_1" structure="rooted-hierarchy">' : "",
          modules.length ? '      <item identifier="root">' : "",
          org.join(NL),
          modules.length ? "      </item>" : "",
          modules.length ? "    </organization>" : "",
          modules.length ? "  </organizations>" : "",
          "  <resources>",
          resources.join(NL),
          "  </resources>",
          "</manifest>"
        ].filter((l) => l !== "").join(NL);
      }
    };
    return api;
  }

  // ---------- Materials ----------
  // Flashcards that reveal their back on click, without scripts (Canvas allows <details>/<summary>).
  function flashcardsPageBody(item) {
    const cards = item.cards || [];
    return "<p>Select a card to show its answer. Try to answer before you open it.</p>" +
      cards.map(([front, back]) =>
        '<details style="border:1px solid #c7d2fe;border-radius:8px;padding:10px 14px;margin:8px 0;background:#f8fafc">' +
        '<summary style="cursor:pointer;font-weight:bold">' + x(front) + "</summary>" +
        '<p style="margin:8px 0 2px">' + x(back) + "</p></details>"
      ).join("");
  }
  // A traditional flashcard deck as a self-contained HTML file (Canvas pages strip scripts, but files keep
  // them): flip, previous/next, shuffle, and "Got it" / "Review again" piles. Keyboard: Space or Enter flips,
  // arrows move. Respects reduced motion.
  function flashcardsDeckHtml(item) {
    // The deck file stands alone (no math library), so math shows as readable text (x², ¾).
    const pm = (t) => (global.CourseExtras && global.CourseExtras.plainMath ? global.CourseExtras.plainMath(t) : t);
    const cards = (item.cards || []).map(([f, b]) => ({ f: String(pm(f) || ""), b: String(pm(b) || "") }));
    const data = JSON.stringify(cards).replace(/</g, "\\u003c");
    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${x(item.title || "Flashcards")}</title>
<style>
  :root { --ink:#0f172a; --muted:#475569; --accent:#4f46e5; --ok:#047857; --again:#b45309; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color:var(--ink); background:#f8fafc; }
  main { max-width: 640px; margin: 0 auto; padding: 16px; }
  .top { display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px; font-size:14px; color:var(--muted); }
  .scene { perspective: 1200px; }
  .card { position:relative; width:100%; min-height:240px; border:0; padding:0; background:none; cursor:pointer; transform-style:preserve-3d; transition: transform .45s ease; display:block; }
  .card.flipped { transform: rotateY(180deg); }
  .face { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:24px; border-radius:16px; backface-visibility:hidden; box-shadow:0 4px 14px rgba(15,23,42,.12); text-align:center; }
  .front { background:#fff; border:2px solid #c7d2fe; font-size:clamp(20px, 4vw, 28px); font-weight:700; }
  .back { background:#eef2ff; border:2px solid var(--accent); transform: rotateY(180deg); font-size:clamp(16px, 3vw, 20px); line-height:1.45; }
  .hint { position:absolute; bottom:10px; font-size:12px; font-weight:400; color:var(--muted); }
  .row { display:flex; flex-wrap:wrap; gap:8px; justify-content:center; margin-top:14px; }
  button.btn { font:inherit; font-size:15px; padding:9px 14px; border-radius:10px; border:1px solid #cbd5e1; background:#fff; color:var(--ink); cursor:pointer; min-width:44px; }
  button.btn:hover { background:#f1f5f9; }
  button.btn.ok { border-color:var(--ok); color:var(--ok); font-weight:700; }
  button.btn.again { border-color:var(--again); color:var(--again); font-weight:700; }
  button:focus-visible { outline:3px solid var(--accent); outline-offset:2px; }
  .done { text-align:center; padding:28px; background:#fff; border-radius:16px; border:2px solid #c7d2fe; }
  .sr { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
  @media (prefers-reduced-motion: reduce) { .card { transition:none; } }
</style></head>
<body><main>
  <div class="top"><span id="pos"></span><span id="piles"></span></div>
  <div id="deck">
    <div class="scene"><button class="card" id="card" aria-describedby="hint">
      <span class="face front" id="front"></span>
      <span class="face back" id="back"></span>
    </button></div>
    <p class="sr" id="hint">Press Space or Enter to flip. Left and right arrows move between cards.</p>
    <div class="row">
      <button class="btn" id="prev" aria-label="Previous card">&larr; Previous</button>
      <button class="btn" id="flip">Flip</button>
      <button class="btn" id="next" aria-label="Next card">Next &rarr;</button>
    </div>
    <div class="row">
      <button class="btn again" id="again">Review again</button>
      <button class="btn ok" id="got">Got it</button>
      <button class="btn" id="shuffle">Shuffle</button>
    </div>
  </div>
  <div id="end" class="done" hidden></div>
  <p class="sr" aria-live="polite" id="live"></p>
</main>
<script>
(function () {
  var all = ${data};
  var order = all.map(function (_, i) { return i; });
  var i = 0, flipped = false, got = {}, again = {};
  var $ = function (id) { return document.getElementById(id); };
  function say(t) { $("live").textContent = t; }
  function show() {
    if (!order.length) return finish();
    var c = all[order[i]];
    flipped = false;
    $("card").classList.remove("flipped");
    $("front").innerHTML = "";
    $("front").appendChild(document.createTextNode(c.f + " "));
    var h = document.createElement("span"); h.className = "hint"; h.textContent = "Click to see the answer"; $("front").appendChild(h);
    $("back").textContent = c.b;
    $("back").setAttribute("aria-hidden", "true");
    $("front").removeAttribute("aria-hidden");
    $("card").setAttribute("aria-label", "Card " + (i + 1) + " of " + order.length + ": " + c.f + ". Click to see the answer.");
    $("pos").textContent = "Card " + (i + 1) + " of " + order.length;
    $("piles").textContent = Object.keys(got).length + " got it · " + Object.keys(again).length + " to review";
    $("prev").disabled = i === 0;
  }
  function flip() {
    var c = all[order[i]];
    flipped = !flipped;
    $("card").classList.toggle("flipped", flipped);
    $("back").setAttribute("aria-hidden", flipped ? "false" : "true");
    $("front").setAttribute("aria-hidden", flipped ? "true" : "false");
    $("card").setAttribute("aria-label", "Card " + (i + 1) + " of " + order.length + ": " + (flipped ? c.b : c.f) + (flipped ? ". Showing the answer." : ". Click to see the answer."));
    say(flipped ? c.b : c.f);
  }
  function go(d) { var n = i + d; if (n < 0) return; if (n >= order.length) return finish(); i = n; show(); }
  function mark(pile) {
    var k = order[i];
    if (pile === "got") { got[k] = 1; delete again[k]; } else { again[k] = 1; delete got[k]; }
    go(1);
  }
  function finish() {
    $("deck").hidden = true;
    var miss = Object.keys(again).map(Number);
    var end = $("end"); end.hidden = false; end.innerHTML = "";
    var h = document.createElement("h2"); h.textContent = "Round done"; end.appendChild(h);
    var p = document.createElement("p"); p.textContent = Object.keys(got).length + " of " + all.length + " marked “Got it”."; end.appendChild(p);
    var row = document.createElement("div"); row.className = "row";
    if (miss.length) {
      var b1 = document.createElement("button"); b1.className = "btn again"; b1.textContent = "Review the " + miss.length + (miss.length === 1 ? " card" : " cards") + " marked \u201cReview again\u201d";
      b1.onclick = function () { order = miss; again = {}; restart(); }; row.appendChild(b1);
    }
    var b2 = document.createElement("button"); b2.className = "btn"; b2.textContent = "Start over with all cards";
    b2.onclick = function () { order = all.map(function (_, j) { return j; }); got = {}; again = {}; restart(); }; row.appendChild(b2);
    end.appendChild(row);
    say("Round done. " + Object.keys(got).length + " of " + all.length + " marked got it.");
    (miss.length ? row.firstChild : b2).focus();
  }
  function restart() { i = 0; $("end").hidden = true; $("deck").hidden = false; show(); $("card").focus(); }
  function shuffle() {
    for (var j = order.length - 1; j > 0; j--) { var r = Math.floor(Math.random() * (j + 1)); var t = order[j]; order[j] = order[r]; order[r] = t; }
    i = 0; show(); say("Shuffled.");
  }
  $("card").onclick = flip; $("flip").onclick = flip;
  $("prev").onclick = function () { go(-1); }; $("next").onclick = function () { go(1); };
  $("got").onclick = function () { mark("got"); }; $("again").onclick = function () { mark("again"); };
  $("shuffle").onclick = shuffle;
  document.addEventListener("keydown", function (e) {
    if (e.target && e.target.tagName === "BUTTON" && e.target.id !== "card" && (e.key === " " || e.key === "Enter")) return;
    if (e.key === "ArrowRight") { go(1); e.preventDefault(); }
    else if (e.key === "ArrowLeft") { go(-1); e.preventDefault(); }
  });
  show();
})();
</script>
</body></html>`;
  }

  // Practice problems as quiz questions. Problems with a checkable answer get right/wrong feedback;
  // others are open responses that show the worked solution after submitting.
  function practiceQuestions(problems) {
    return (problems || []).map((p) => {
      const sol = p.solution ? "Worked solution: " + p.solution : "";
      const base = { text: p.problem, points: 1 };
      if (p.answerType === "multiple_choice" && Array.isArray(p.choices) && p.choices.length >= 2) {
        return { ...base, type: "multiple_choice", choices: p.choices, correct: p.correct || 0, correctFeedback: "Correct. " + sol, incorrectFeedback: "Not quite. " + sol };
      }
      if (p.answerType === "numeric" && p.answer !== "" && p.answer != null && !isNaN(Number(p.answer))) {
        return { ...base, type: "numerical", exact: Number(p.answer), margin: Number(p.tolerance) || 0, correctFeedback: "Correct. " + sol, incorrectFeedback: "Not quite. " + sol };
      }
      if (p.answerType === "short_answer" && (p.accepted || []).length) {
        // Each accepted answer with its other common spellings (x², x^2, x2), since students type them differently.
        const av = global.CourseExtras && global.CourseExtras.answerVariants;
        const accepted = [...new Set(p.accepted.flatMap((a) => (av ? av(a) : [a])))];
        return { ...base, type: "short_answer", accepted, correctFeedback: "Correct. " + sol, incorrectFeedback: "Not quite. " + sol };
      }
      return { ...base, type: "essay", generalFeedback: sol || "Compare your work with the course materials." };
    });
  }
  // Assessment quiz items from the app (multiple_choice | true_false | short_answer).
  // A question's image (q.image: { url, alt, credit }), shown above the question text.
  function imageHtml(img) {
    if (!img || !img.url) return "";
    return "<p><img src='" + x(img.url) + "'" + (String(img.alt || "").trim() ? " alt='" + x(img.alt) + "'" : "") + " style='max-width:100%;max-height:420px'></p>" + (img.credit ? "<p><small>" + x(img.credit) + "</small></p>" : "");
  }
  // engine: "new" writes ordering and categorization as New Quizzes questions (Canvas converts the quiz on import);
  // otherwise they become matching questions, since Classic Quizzes has neither.
  // A passage set ({ title, text, dataset, image, questions }) as quiz questions: the passage, then its questions.
  function passageHtml(p) {
    return (p.title ? "<h3>" + x(p.title) + "</h3>" : "") + (p.image && p.image.url ? imageHtml(p.image) : "") +
      String(p.text || "").split(/\n{2,}/).filter((t) => t.trim()).map(para).join("") + (p.dataset ? datasetTableHtml(p.dataset) : "") + (p.credit ? "<p><small>" + x(p.credit) + "</small></p>" : "");
  }
  const passageReady = (p) => Boolean(p && (String(p.text || "").trim() || p.dataset || (p.image && p.image.url)) && (p.questions || []).some((q) => q && String(q.question || "").trim()));
  function passageQuestions(p, opts = {}) {
    if (!passageReady(p)) return [];
    return [{ type: "passage", title: p.title || "Read this, then answer the questions", html: passageHtml(p), points: 0, stimulus: opts.engine === "new" },
      ...quizQuestionsFromItems(p.questions, opts).map((q) => ({ ...q, fromPassage: true }))];
  }
  // The same set as ordinary questions, for files that can't hold a separate passage: it leads the first question.
  function passageAsItems(p) {
    if (!passageReady(p)) return [];
    const t = p.title || "the passage";
    const table = p.dataset ? [p.dataset.title, (p.dataset.columns || []).join(" | "), ...(p.dataset.rows || []).slice(0, 40).map((r) => r.join(" | "))].filter(Boolean).join("\n") : "";
    const qs = p.questions.filter((q) => q && String(q.question || "").trim());
    return qs.map((q, i) => ({ ...q, ...(i === 0 && p.image && p.image.url && !q.image ? { image: p.image } : {}),
      question: i === 0 ? "Read this, then answer " + (qs.length > 1 ? "this and the next " + (qs.length - 1) + " question" + (qs.length > 2 ? "s" : "") : "the question") + ".\n\n" + (p.title ? p.title + "\n\n" : "") + [p.text, table, p.credit].filter((v) => String(v || "").trim()).join("\n\n") + "\n\n" + q.question
        : "(About \u201c" + t + "\u201d) " + q.question }));
  }
  function quizQuestionsFromItems(items, { feedback = true, engine = "classic" } = {}) {
    return (items || []).filter((q) => q && q.question).map((q0) => {
      const q = engine === "new" ? q0 : asMatching(q0);
      const why = q.rationale ? String(q.rationale) : "";
      const html = q.image && q.image.url ? imageHtml(q.image) + para(q.question) : null;
      if (q.type === "matching" && (q.pairs || []).filter((p) => p && p.left && p.right).length >= 2) {
        const pairs = q.pairs.filter((p) => p && p.left && p.right);
        return { type: "matching", text: q.question, html, points: q.points || pairs.length, pairs, distractors: q.distractors || [], generalFeedback: feedback ? why : "" };
      }
      if (q.type === "ordering" && (q.items || []).filter(Boolean).length >= 2) return { type: "ordering", text: q.question, html, points: 1, items: q.items.filter(Boolean), generalFeedback: feedback ? why : "" };
      if (q.type === "categorization" && (q.categories || []).length >= 2) return { type: "categorization", text: q.question, html, points: 1, categories: q.categories.map((c) => ({ name: c.name, items: (c.items || []).filter(Boolean) })), distractors: (q.distractors || []).filter(Boolean), generalFeedback: feedback ? why : "" };
      if (q.type === "dropdowns" && q.blanks && Object.keys(q.blanks).length) return { type: engine === "new" ? "new_dropdowns" : "dropdowns", text: q.question, html, points: Object.keys(q.blanks).length, blanks: q.blanks, generalFeedback: feedback ? why : "" };
      if (q.type === "short_answer" || q.type === "essay") return { type: "essay", text: q.question, html, points: 1, generalFeedback: why };
      const right = feedback ? { correctFeedback: "Correct." + (why ? " " + why : ""), incorrectFeedback: "Not quite." + (why ? " " + why : "") } : {};
      if (q.type === "formula" && q.formula && (q.variables || []).length) return { type: "formula", text: q.question, html, points: 1, variables: q.variables, formula: q.formula, tolerance: q.tolerance || 0, answerDecimals: q.answerDecimals ?? 2, generalFeedback: feedback ? why : "" };
      if (q.type === "numeric" && Number.isFinite(Number(q.answer))) return { type: "numerical", text: q.question, html, points: 1, exact: Number(q.answer), margin: Math.abs(Number(q.tolerance) || 0), ...right };
      if (q.type === "multiple_answers" && (q.options || []).length >= 2) return { type: "multiple_answers", text: q.question, html, points: 1, choices: q.options, correctSet: q.correctIndexes || [], ...right };
      if (q.type === "fill_in_blanks" && q.blanks && Object.keys(q.blanks).length) return { type: "fill_in_blanks", text: q.question, html, points: Object.keys(q.blanks).length, blanks: q.blanks, generalFeedback: feedback ? why : "" };
      const choices = q.type === "true_false" ? ["True", "False"] : (q.options || []);
      if (choices.length < 2) return { type: "essay", text: q.question, html, points: 1, generalFeedback: why };
      return {
        type: q.type === "true_false" ? "true_false" : "multiple_choice", text: q.question, html, points: 1, choices,
        correct: typeof q.correctIndex === "number" ? q.correctIndex : 0,
        correctFeedback: feedback ? "Correct." + (why ? " " + why : "") : "",
        incorrectFeedback: feedback ? "Not quite." + (why ? " " + why : "") : ""
      };
    });
  }
  // A dataset ({ title, columns, rows }) as CSV and as an accessible HTML table.
  function datasetCsv(ds) {
    const cell = (v) => { const s = String(v == null ? "" : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return [ds.columns || [], ...(ds.rows || [])].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
  }
  function datasetTableHtml(ds, maxRows = 40) {
    const rows = (ds.rows || []).slice(0, maxRows);
    return '<table style="border-collapse:collapse" border="1" cellpadding="4"><caption>' + x(ds.title || "Data") + "</caption><thead><tr>" +
      (ds.columns || []).map((c) => '<th scope="col">' + x(c) + "</th>").join("") + "</tr></thead><tbody>" +
      rows.map((r) => "<tr>" + r.map((v) => "<td>" + x(v) + "</td>").join("") + "</tr>").join("") + "</tbody></table>" +
      ((ds.rows || []).length > maxRows ? "<p><em>Showing " + maxRows + " of " + ds.rows.length + " rows; the CSV file has them all.</em></p>" : "");
  }
  // Does text ask students to work with data they'd need to be given?
  const mentionsData = (t) => /\b(data ?set|the data|this data|these data|data (?:below|provided|given|from)|table (?:below|provided)|spreadsheet|csv|sample of \d+|the following (?:data|values|observations|table))\b/i.test(String(t || ""));

  global.CanvasCartridge = { headingLevels,
    asMatching, mixed, passageQuestions, passageAsItems, passageReady,
    createPackage, pageHtml, qtiXml, quizFiles, questionItem, moduleMetaXml, slugify,
    pageLink, quizLink, assignmentLink, discussionLink, fileLink, imageHtml,
    flashcardsPageBody, flashcardsDeckHtml, practiceQuestions, quizQuestionsFromItems, datasetCsv, datasetTableHtml, mentionsData
  };
})(window);
