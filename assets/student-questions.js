/*
 * Student-written questions (optional): the instructions students get, and reading back what they submit so an
 * instructor can review it. Everything runs in the browser. Student names (often in Canvas file names) are never
 * stored; a name is kept only when the student filled in "Credit:". Exposes window.StudentQuestions.
 */
(function (global) {
  "use strict";
  const esc = (v) => global.CourseExtras.esc(v);
  const clampEach = (n) => Math.max(1, Math.min(10, parseInt(n, 10) || 2));
  const FORMAT = ["Question: Write your question here.", "A) First choice", "B) Second choice", "C) Third choice", "D) Fourth choice", "Answer: B", "Why: Explain why that answer is right.", "Share: Yes or No", "Credit: Your name, or leave this blank"];

  function defaultInstructions(each) {
    const n = clampEach(each);
    return "Write " + n + " multiple-choice question" + (n === 1 ? "" : "s") + " that would help a classmate check whether they understand this module. Base " + (n === 1 ? "it" : "each one") +
      " on something from the reading. Ask students to use an idea, not just remember a definition, and make each wrong answer a mistake someone could really make.";
  }
  const sharingNote = "Your question may be used in this course's quizzes, now and in later terms, if you write \"Share: Yes\". Your name is used only if you add it after \"Credit:\". Writing \"Share: No\" doesn't affect your grade.";
  const rubric = () => [
    { id: "sq_clear", criterion: "Clear and correct", description: "The question makes sense on its own, matches the reading, and has one right answer.", points: 4 },
    { id: "sq_wrong", criterion: "Believable wrong answers", description: "Each wrong choice is a mistake a student could make.", points: 3 },
    { id: "sq_why", criterion: "Explanation", description: "Explains why the answer is right, using the reading.", points: 3 }
  ];
  function assignmentHtml(sq) {
    return "<p>" + esc(sq.instructions || defaultInstructions(sq.each)) + "</p><h2>How to write it</h2><p>Copy this format for each question. Leave a blank line between questions.</p><p>" +
      FORMAT.map(esc).join("<br/>") + "</p><h2>Sharing your question</h2><p>" + esc(sharingNote) + "</p>";
  }
  const assignmentText = (sq) => [sq.instructions || defaultInstructions(sq.each), "Copy this format for each question: " + FORMAT.join(" / "), sharingNote];

  const LABEL = /^\W*(question|q|answer|correct answer|correct|ans|why|explanation|rationale|share|credit)\s*(?:#?\s*\d+)?\s*[:.)\-–]\s*(.*)$/i;
  const NUMBERED = /^\s*\d+\s*[.)]\s+(.+\S)\s*$/;
  const OPTION = /^\s*[*•-]?\s*\(?([A-Ha-h])\s*[).:]\s*(.+?)\s*$/;
  const KIND = { question: "q", q: "q", answer: "answer", "correct answer": "answer", correct: "answer", ans: "answer", why: "why", explanation: "why", rationale: "why", share: "share", credit: "credit" };
  const norm = (s) => String(s || "").trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

  // Submitted text -> questions. Each: { question, options, correctIndex, type, rationale, share: "yes"|"no"|"", credit, problem }.
  // problem says what an instructor has to fix before the question can be used.
  function parse(text) {
    const blocks = [];
    let cur = null, field = "body";
    const start = (first) => { cur = { body: [], answer: [], why: [], share: [], credit: [] }; blocks.push(cur); field = "body"; if (first) cur.body.push(first); };
    String(text || "").replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").split("\n").forEach((line) => {
      if (!line.trim()) return;
      const m = LABEL.exec(line);
      const kind = m && KIND[m[1].toLowerCase()];
      if (kind === "q") { start(m[2]); return; }
      // "2. What is…" starts a new question once the one before it has its answer.
      const num = !kind && NUMBERED.exec(line);
      if (num && (!cur || field !== "body")) { start(num[1]); return; }
      if (!cur) return; // a name or heading above the first question
      if (kind) { field = kind; if (m[2]) cur[field].push(m[2]); return; }
      if (field === "share" || field === "credit") return; // one-line answers; anything after them isn't part of the question
      cur[field].push(line.trim());
    });
    return blocks.map((b) => {
      const lettered = b.body.some((l) => OPTION.test(l));
      const stem = [], options = [];
      let marked = -1;
      b.body.forEach((l, i) => {
        const o = lettered && OPTION.exec(l);
        if (o) { options.push(o[2].trim()); return; }
        if (lettered) { if (options.length) options[options.length - 1] += " " + l; else stem.push(l); return; }
        // Lists typed in Word lose their letters: the first line is the question and the rest are its choices.
        if (i === 0) stem.push(l); else options.push(l.replace(/^[*•-]\s*/, ""));
      });
      const ans = b.answer.join(" ").trim();
      const tf = /^(true|false)\b/i.exec(ans);
      const isTF = Boolean(tf && (!options.length || (options.length === 2 && options.every((o) => /^(true|false)$/i.test(norm(o))))));
      if (isTF) marked = /^true/i.test(ans) ? 0 : 1;
      else {
        const exact = options.findIndex((o) => norm(o) && norm(o) === norm(ans));
        const letter = /^\(?([A-Ha-h])(?:\s*[).:,\-–]|\s*$)/.exec(ans);
        marked = exact >= 0 ? exact : letter ? "abcdefgh".indexOf(letter[1].toLowerCase()) : -1;
        if (marked >= options.length) marked = -1;
      }
      const opts = isTF ? ["True", "False"] : options;
      const question = stem.join(" ").trim();
      const share = /^\s*y/i.test(b.share.join(" ")) && !/yes\s*or\s*no/i.test(b.share.join(" ")) ? "yes" : /^\s*n/i.test(b.share.join(" ")) ? "no" : "";
      const credit = b.credit.join(" ").trim().replace(/^your name.*$/i, "").slice(0, 80);
      return { type: isTF ? "true_false" : "multiple_choice", question, options: opts, correctIndex: marked < 0 ? 0 : marked, noAnswer: marked < 0, rationale: b.why.join(" ").trim(), share, credit };
    }).filter((q) => q.question && !/^write your question here\.?$/i.test(q.question));
  }

  // What still has to be fixed before a question can go in the bank ("" when it's ready).
  function problem(q) {
    const opts = (q.options || []).filter((o) => String(o || "").trim());
    if (opts.length < 2) return "Needs at least two choices.";
    if (q.noAnswer) return "No right answer was marked.";
    if (new Set(opts.map(norm)).size < opts.length) return "Two choices are the same.";
    return "";
  }

  function htmlText(html) {
    const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
    doc.querySelectorAll("script,style,title,head").forEach((e) => e.remove());
    doc.querySelectorAll("br").forEach((e) => e.replaceWith("\n"));
    doc.querySelectorAll("p,div,li,h1,h2,h3,h4,h5,h6,tr").forEach((e) => e.append("\n"));
    return doc.body ? doc.body.textContent : "";
  }
  // Reads .txt, .html, .docx, and the .zip Canvas makes ("Download Submissions"). Returns the texts, and the
  // names of files it couldn't read (shown once, not stored).
  async function readFiles(files) {
    const texts = [], unread = [];
    const one = async (name, buffer) => {
      const ext = (/\.([a-z0-9]+)$/i.exec(name) || [])[1];
      try {
        if (/^(txt|md)$/i.test(ext)) texts.push(new TextDecoder().decode(buffer));
        else if (/^html?$/i.test(ext)) texts.push(htmlText(new TextDecoder().decode(buffer)));
        else if (/^docx$/i.test(ext)) { await global.needLib("mammoth"); texts.push((await global.mammoth.extractRawText({ arrayBuffer: buffer })).value); }
        else unread.push(name);
      } catch (e) { unread.push(name); }
    };
    for (const f of Array.from(files || [])) {
      if (/\.zip$/i.test(f.name)) {
        try {
          await global.needLib("jszip");
          const zip = await global.JSZip.loadAsync(await f.arrayBuffer());
          for (const z of Object.values(zip.files)) if (!z.dir && !/(^|\/)(__MACOSX|\.)/.test(z.name)) await one(z.name.split("/").pop(), await z.async("arraybuffer"));
        } catch (e) { unread.push(f.name); }
      } else await one(f.name, await f.arrayBuffer());
    }
    return { texts, unread };
  }

  global.StudentQuestions = { FORMAT, clampEach, defaultInstructions, rubric, assignmentHtml, assignmentText, parse, problem, readFiles };
})(window);
