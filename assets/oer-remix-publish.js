/*
 * OER Remix & Publish — import and publishing engine for remix.html. Plain JavaScript (no JSX).
 * Depends on assets/lazy-libs.js (loads JSZip and mammoth on first use) and assets/oer-remix-core.js. Exposes window.OerRemixPublish.
 *
 *  - Imports EPUB and Word (.docx) files into chapters + images (stored in IndexedDB).
 *  - Assembles a course reader (About page, one page per module, Attributions page).
 *  - Packages it as an EPUB (imports into Pressbooks; opens in e-readers) or a static website ZIP
 *    ready for GitHub Pages.
 */
(function (global) {
  "use strict";

  // ---------- Imported OER content (EPUB / Word files) ----------
  // Chapter HTML and images are far too large for localStorage, so they live in IndexedDB keyed by
  // source id. Project snapshots keep only the source's metadata plus that id (source.contentId).
  // If IndexedDB is unavailable (some sandboxed previews), content is kept in memory for the session.
  const OerContentStore = (() => {
    const DB_NAME = "iai_oer_content_v1";
    const STORE = "sources";
    const memory = new Map();
    let persistent = true;
    let dbPromise = null;
    const open = () => {
      if (!dbPromise) {
        dbPromise = new Promise((resolve) => {
          try {
            const req = indexedDB.open(DB_NAME, 1);
            req.onupgradeneeded = () => req.result.createObjectStore(STORE);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => { persistent = false; resolve(null); };
          } catch (e) { persistent = false; resolve(null); }
        });
      }
      return dbPromise;
    };
    const run = async (mode, op) => {
      const db = await open();
      if (!db) return undefined;
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = op(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(req ? req.result : undefined);
        tx.onerror = () => reject(tx.error);
      });
    };
    return {
      isPersistent: () => persistent,
      async put(id, record) {
        memory.set(id, record);
        try { await run("readwrite", (s) => s.put(record, id)); } catch (e) { persistent = false; }
      },
      async get(id) {
        if (memory.has(id)) return memory.get(id);
        try {
          const rec = await run("readonly", (s) => s.get(id));
          if (rec) memory.set(id, rec);
          return rec || null;
        } catch (e) { return null; }
      },
      async remove(id) {
        memory.delete(id);
        try { await run("readwrite", (s) => s.delete(id)); } catch (e) {}
      }
    };
  })();

  function resolveZipPath(baseFile, rel) {
    const clean = decodeURIComponent(String(rel || "").split("#")[0].split("?")[0]);
    if (/^[a-z]+:/i.test(clean) || clean.startsWith("/")) return clean.replace(/^\//, "");
    const parts = baseFile.split("/").slice(0, -1);
    clean.split("/").forEach((seg) => {
      if (seg === "..") parts.pop();
      else if (seg && seg !== ".") parts.push(seg);
    });
    return parts.join("/");
  }

  // Finds a Creative Commons license in a rights statement or copyright page, e.g. a
  // creativecommons.org/licenses/by-nc-sa/4.0 link, and returns it in this app's label format.
  function detectLicenseInText(text) {
    const t = String(text || "");
    if (/creativecommons\.org\/publicdomain\/zero|\bCC0\b/i.test(t)) return "CC0 1.0";
    const url = t.match(/creativecommons\.org\/licenses\/(by(?:-nc)?(?:-sa|-nd)?)\/(\d\.\d)/i);
    if (url) return "CC " + url[1].toUpperCase() + " " + url[2];
    const label = t.match(/\bCC[\s-]+(BY(?:-NC)?(?:-SA|-ND)?)(?:\s+(\d\.\d))?/i);
    if (label) return "CC " + label[1].toUpperCase() + " " + (label[2] || "4.0");
    const words = t.match(/Creative Commons Attribution(-NonCommercial)?(-ShareAlike|-NoDerivatives)?\s+(\d\.\d)/i);
    if (words) return "CC BY" + (words[1] ? "-NC" : "") + (words[2] ? (/share/i.test(words[2]) ? "-SA" : "-ND") : "") + " " + words[3];
    return "";
  }

  // Strips scripts, styles, forms and inline event handlers from imported chapter HTML. Embedded
  // players (iframes) become plain links, since EPUB imports drop them. Images are tagged with
  // data-oer-img="<storage key>" via resolveImage(src) so exports can package them later.
  function sanitizeImportedChapter(bodyEl, resolveImage) {
    // Self-check quizzes and other forms can't be kept; leave a marker so exports can say so.
    bodyEl.querySelectorAll("form").forEach((el) => {
      const p = bodyEl.ownerDocument.createElement("p");
      p.textContent = INTERACTIVE_ACTIVITY_MARK;
      el.replaceWith(p);
    });
    bodyEl.querySelectorAll("script,style,link,meta,object,embed,input,button,select,textarea,noscript,nav[epub\\:type='toc']").forEach((el) => el.remove());
    bodyEl.querySelectorAll("iframe,video,audio").forEach((el) => {
      const src = el.getAttribute("src") || el.querySelector("source")?.getAttribute("src") || "";
      const p = bodyEl.ownerDocument.createElement("p");
      if (/^https?:/i.test(src)) {
        const a = bodyEl.ownerDocument.createElement("a");
        a.setAttribute("href", src);
        a.textContent = "Open the embedded media or activity";
        p.appendChild(a);
      } else {
        p.textContent = "[Embedded media from the original source — see the original reading.]";
      }
      el.replaceWith(p);
    });
    bodyEl.querySelectorAll("img").forEach((img) => {
      const key = resolveImage(img.getAttribute("src") || "");
      const hadAlt = img.hasAttribute("alt");
      const alt = img.getAttribute("alt") || "";
      [...img.attributes].forEach((a) => img.removeAttribute(a.name));
      if (key) {
        img.setAttribute("data-oer-img", key);
        if (hadAlt) img.setAttribute("alt", alt); // none stays none, so it can be described later
      } else {
        const span = bodyEl.ownerDocument.createElement("span");
        span.textContent = alt ? "[Image: " + alt + "]" : "";
        img.replaceWith(span);
      }
    });
    bodyEl.querySelectorAll("*").forEach((el) => {
      [...el.attributes].forEach((a) => {
        const n = a.name.toLowerCase();
        if (n.startsWith("on") || n === "style" || n === "class" || n.startsWith("xml") || n.includes(":")) el.removeAttribute(a.name);
        if ((n === "href" || n === "src") && /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name);
      });
    });
    return bodyEl.innerHTML.trim();
  }

  // ---------- Interactive parts of a reading ----------
  // Importers replace what a static book can't hold (embedded video, simulations, H5P, self-check forms)
  // with a link or a marker. These find them again, so exports can flag them.
  const INTERACTIVE_ACTIVITY_MARK = "[Interactive activity from the original source — see the original reading.]";
  function interactiveKinds(html) {
    const h = String(html || "");
    const kinds = [];
    const add = (k, n) => { if (n > 0) kinds.push(n > 1 ? k + " (" + n + ")" : k); };
    const count = (re) => (h.match(re) || []).length;
    const h5pLinks = count(/<a href="[^"]*h5p[^"]*">Open the embedded media or activity/gi);
    add("H5P activity", h5pLinks + count(/\[h5p\b/gi));
    add("embedded media or activity", count(/Open the embedded media or activity/g) - h5pLinks + count(/\[Embedded media from the original source/g));
    add("interactive (simulation or online activity)", count(/Open the interactive:/g));
    add("self-check quiz or form", count(/\[Interactive activity from the original source/g));
    return kinds;
  }
  // The callout that replaces an interactive part in a Pressbooks chapter.
  function interactiveCallouts(html) {
    const box = (inner) => "<div class='textbox shaded interactive-note'><p><strong>Interactive in the original.</strong> This part of the reading is interactive and isn't included here. " + inner + "</p></div>";
    return String(html || "")
      .replace(/<p[^>]*>\s*<a href="([^"]+)">(?:Open the embedded media or activity|Open the interactive:[^<]*)<\/a>\s*<\/p>/g, (m, href) => box("<a href=\"" + href + "\">Open it in the original</a>."))
      .replace(/<p>\s*\[(?:Embedded media|Interactive activity) from the original source[^\]]*\]\s*<\/p>/g, () => box("Open the original reading to use it."));
  }

  // Parts in the Pressbooks export: one per module, or a single "Main Body". mode: auto | always | never.
  // Automatic uses parts when at least a third of the modules have two or more chapters.
  function pressbooksPartsPlan(pbModules, mode = "auto") {
    const seen = new Set();
    const counts = (pbModules || []).map((m) => (m.items || []).filter((it) => {
      if (it.kind === "note" || it.kind === "part" || seen.has(it.dupKey)) return false;
      seen.add(it.dupKey);
      return true;
    }).length).filter((n, i) => n > 0 || ((pbModules[i].items || []).length > 0));
    const total = counts.length;
    const multi = counts.filter((n) => n >= 2).length;
    const auto = total > 0 && multi * 3 >= total;
    const breaks = (pbModules || []).reduce((t, m) => t + (m.items || []).filter((it) => it.kind === "part").length, 0);
    // "Automatic" follows the instructor's part breaks when there are any.
    if (mode === "breaks" || (mode === "auto" && breaks)) {
      return { mode: "breaks", useParts: true, multi, total, breaks, reason: breaks ? "Using your " + breaks + " part break" + (breaks === 1 ? "" : "s") + " from the reading list." : "No part breaks yet: add one with + Part in a module's reading list." };
    }
    const useParts = mode === "always" ? true : mode === "never" ? false : auto;
    const why = multi + " of " + total + " module" + (total === 1 ? "" : "s") + (multi === 1 ? " has" : " have") + " more than one reading";
    return { mode, useParts, multi, total, reason: mode === "auto" ? (auto ? "Using parts: " + why + "." : "No parts: only " + why + ", so one chapter list reads better.") : "" };
  }

  const IMAGE_MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", svg: "image/svg+xml", webp: "image/webp" };

  async function parseEpubFile(file) {
    await global.needLib("jszip");
    const zip = await JSZip.loadAsync(file);
    const readText = async (p) => (zip.file(p) ? zip.file(p).async("string") : "");
    const xml = (s) => new DOMParser().parseFromString(s, "application/xml");
    const container = xml(await readText("META-INF/container.xml"));
    const opfPath = container.getElementsByTagName("rootfile")[0]?.getAttribute("full-path");
    if (!opfPath) throw new Error("This file doesn't look like an EPUB (no META-INF/container.xml).");
    const opf = xml(await readText(opfPath));
    const dc = (name) => [...opf.getElementsByTagNameNS("*", name)].map((n) => n.textContent.trim()).filter(Boolean);

    const manifest = {};
    [...opf.getElementsByTagNameNS("*", "item")].forEach((it) => {
      manifest[it.getAttribute("id")] = { href: it.getAttribute("href"), type: it.getAttribute("media-type") || "", props: it.getAttribute("properties") || "" };
    });
    const spine = [...opf.getElementsByTagNameNS("*", "itemref")]
      .filter((r) => r.getAttribute("linear") !== "no")
      .map((r) => manifest[r.getAttribute("idref")])
      .filter((m) => m && /html/.test(m.type) && !/\bnav\b/.test(m.props));

    const images = {};
    const chapters = [];
    let rightsText = dc("rights").join(" ");
    for (const item of spine) {
      const path = resolveZipPath(opfPath, item.href);
      const raw = await readText(path);
      if (!raw) continue;
      let doc = new DOMParser().parseFromString(raw, "application/xhtml+xml");
      if (doc.getElementsByTagName("parsererror").length) doc = new DOMParser().parseFromString(raw, "text/html");
      const body = doc.body || doc.getElementsByTagName("body")[0];
      if (!body) continue;
      const pageText = body.textContent.replace(/\s+/g, " ").trim();
      if (/creativecommons\.org|creative commons/i.test(raw)) rightsText += " " + (raw.match(/creativecommons\.org\/[^"'\s<]+/gi) || []).join(" ") + " " + pageText.slice(0, 2000);
      const heading = body.querySelector("h1,h2,h3");
      const title = (doc.getElementsByTagName("title")[0]?.textContent || heading?.textContent || "").replace(/\s+/g, " ").trim();
      const pending = [];
      const html = sanitizeImportedChapter(body, (src) => {
        const imgPath = resolveZipPath(path, src);
        const entry = zip.file(imgPath);
        if (!entry) return null;
        const ext = (imgPath.split(".").pop() || "").toLowerCase();
        const key = "epub:" + imgPath;
        if (!images[key]) {
          images[key] = { name: imgPath.split("/").pop(), type: IMAGE_MIME[ext] || "application/octet-stream" };
          pending.push(entry.async("blob").then((b) => { images[key].blob = new Blob([b], { type: images[key].type }); }));
        }
        return key;
      });
      await Promise.all(pending);
      const hasImage = html.includes("data-oer-img");
      if (pageText.length < 40 && !hasImage) continue; // skip blank/cover-only pages
      chapters.push({ id: "ch" + (chapters.length + 1), title: title || "Section " + (chapters.length + 1), html, text: pageText });
    }
    return {
      format: "EPUB",
      title: dc("title")[0] || file.name.replace(/\.epub$/i, ""),
      author: dc("creator").join(", "),
      license: detectLicenseInText(rightsText),
      chapters,
      images
    };
  }

  async function parseDocxFile(file) {
    await global.needLib("mammoth");
    const images = {};
    let count = 0;
    const result = await mammoth.convertToHtml(
      { arrayBuffer: await file.arrayBuffer() },
      {
        convertImage: mammoth.images.imgElement(async (image) => {
          const b64 = await image.read("base64");
          const type = image.contentType || "image/png";
          const ext = (Object.keys(IMAGE_MIME).find((k) => IMAGE_MIME[k] === type) || "png").replace("jpeg", "jpg");
          const key = "docx:image" + (++count) + "." + ext;
          const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
          images[key] = { name: "image" + count + "." + ext, type, blob: new Blob([bytes], { type }) };
          return { src: "oer-key:" + key };
        })
      }
    );
    const doc = new DOMParser().parseFromString("<body>" + result.value + "</body>", "text/html");
    const level = doc.body.querySelector("h1") ? "H1" : doc.body.querySelector("h2") ? "H2" : null;
    const groups = [];
    let current = { title: "", nodes: [] };
    [...doc.body.childNodes].forEach((node) => {
      if (level && node.nodeName === level) {
        if (current.title || current.nodes.some((n) => (n.textContent || "").trim() || n.querySelector?.("img"))) groups.push(current);
        current = { title: node.textContent.trim(), nodes: [] };
      } else {
        current.nodes.push(node);
      }
    });
    groups.push(current);
    const fullText = doc.body.textContent;
    const chapters = groups
      .map((g, idx) => {
        const wrap = doc.createElement("div");
        g.nodes.forEach((n) => wrap.appendChild(n));
        const html = sanitizeImportedChapter(wrap, (src) => (src.startsWith("oer-key:") ? src.slice(8) : null));
        return { id: "ch" + (idx + 1), title: g.title || (idx === 0 ? "Introduction" : "Section " + (idx + 1)), html, text: wrap.textContent.replace(/\s+/g, " ").trim() };
      })
      .filter((c) => c.text.length >= 40 || c.html.includes("data-oer-img"));
    return {
      format: "Word",
      title: file.name.replace(/\.docx$/i, ""),
      author: "",
      license: detectLicenseInText(fullText),
      chapters,
      images
    };
  }

  // Pressbooks' EPUB importer keeps only JPG/GIF/PNG, so other formats (SVG, WebP…) are
  // rasterized to PNG in the browser. Very large images are scaled to at most 2000px wide.
  async function toPortableImage(record) {
    const ext = (record.name.split(".").pop() || "").toLowerCase();
    if (["jpg", "jpeg", "png", "gif"].includes(ext) && record.blob) {
      return { blob: record.blob, ext: ext === "jpeg" ? "jpg" : ext };
    }
    if (!record.blob) return null;
    const url = URL.createObjectURL(record.blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = url;
      });
      let w = img.naturalWidth || 800;
      let h = img.naturalHeight || 600;
      if (w > 2000) { h = Math.round(h * 2000 / w); w = 2000; }
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d").drawImage(img, 0, 0, w, h);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      return blob ? { blob, ext: "png" } : null;
    } catch (e) {
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // Shift imported headings down so each reading sits under its section heading (h2 → h3, etc.).
  function demoteHeadings(html, by = 2) {
    return html.replace(/<(\/?)h([1-6])(\b[^>]*)>/gi, (m, slash, lvl, rest) => "<" + slash + "h" + Math.min(6, Number(lvl) + by) + rest + ">");
  }


  // ---------- Course reader assembly (shared by the EPUB and website exports) ----------
  const esc = (v) => OerRemixCore.escapeHtml(v);
  const pad2 = (n) => String(n).padStart(2, "0");

  function defaultBookTitle(courseCode, courseTitle) {
    return (courseCode ? courseCode + ": " : "") + (courseTitle || "Course") + " — Course Reader";
  }

  // modules: [{ moduleNumber, title, pacing, items: [resolved remix items] }]
  // sources: every source an item may point at (course library + reader-only imports)
  async function assembleCourseReader({ courseCode, courseTitle, modules, sources, settings }) {
    const warnings = [];
    const a11yFixes = {};
    const firstReading = new Map(); // reading → { moduleNumber, itemId } where it first appears
    const a11yIssues = [];
    const undescribed = new Map(); // images that still need a description, by key
    const title = (settings.bookTitle || "").trim() || defaultBookTitle(courseCode, courseTitle);
    const notesLicense = OerRemixCore.parseOerLicense(settings.notesLicense || "CC BY 4.0");
    const records = new Map();
    const imageFiles = [];
    const imagePathByKey = new Map();
    let imageCounter = 0;

    const loadRecord = async (contentId) => {
      if (!records.has(contentId)) records.set(contentId, await OerContentStore.get(contentId));
      return records.get(contentId);
    };

    // Swap data-oer-img placeholders for packaged files under images/.
    const packageImages = async (html, record, readingLabel) => {
      const doc = new DOMParser().parseFromString("<!DOCTYPE html><html><body><div id='x'>" + html + "</div></body></html>", "text/html");
      const root = doc.getElementById("x");
      for (const img of [...root.querySelectorAll("img[data-oer-img]")]) {
        const key = img.getAttribute("data-oer-img");
        img.removeAttribute("data-oer-img");
        if (!imagePathByKey.has(key)) {
          const rec = record.images && record.images[key];
          const portable = rec ? await toPortableImage(rec) : null;
          if (!portable && rec && rec.url) {
            imagePathByKey.set(key, rec.url); // shown from the book's own website
          } else if (!portable) {
            imagePathByKey.set(key, null);
            warnings.push("An image in “" + readingLabel + "” couldn't be converted and was replaced by its description.");
          } else {
            imageCounter += 1;
            const path = "images/img-" + String(imageCounter).padStart(3, "0") + "." + portable.ext;
            imagePathByKey.set(key, path);
            imageFiles.push({ path, blob: portable.blob });
          }
        }
        const path = imagePathByKey.get(key);
        if (path) img.setAttribute("src", path);
        else {
          const span = doc.createElement("span");
          span.textContent = img.getAttribute("alt") ? "[Image: " + img.getAttribute("alt") + "]" : "";
          img.replaceWith(span);
        }
      }
      return root.innerHTML;
    };

    const pages = [];
    const contentsItems = [];
    // Structured copy of the reader for the Pressbooks export: one part per module,
    // one chapter per reading or note, each with its own license and author.
    const pbModules = [];
    const taslById = new Map();
    const usedModules = modules.filter((m) => (m.items || []).some((i) => i.type === "oer"));
    const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };

    for (const m of usedModules) {
      const slug = "module-" + pad2(m.moduleNumber);
      const modTitle = "Module " + m.moduleNumber + ": " + OerRemixCore.stripModulePrefix(m.title);
      const parts = ["<h1>" + esc(modTitle) + "</h1>"];
      if (m.pacing) parts.push("<p class='pacing'>" + esc(m.pacing) + "</p>");
      const pbItems = [];
      for (const item of m.items) {
        if (item.type === "part") { pbItems.push({ kind: "part", title: String(item.title || "").trim() }); continue; }
        if (item.type === "note") {
          if (!String(item.text || "").trim()) continue;
          const noteHtml = "<p>" + esc(item.text.trim()).replace(/\n/g, "<br/>") + "</p>";
          parts.push("<aside class='instructor-note'><h2 class='note-label'>Instructor note</h2>" + noteHtml + "</aside>");
          pbItems.push({ kind: "note", title: "Instructor note", html: noteHtml, text: item.text.trim() });
          continue;
        }
        // The reader has its own order, so the source's chapter numbers are dropped from titles.
        const fullLabel = item.section || item.title;
        const label = OerRemixCore.stripSectionNumber(fullLabel);
        // The same reading in an earlier module: point back to it instead of repeating it.
        const dupKey = (item.sourceId || "") + "|" + (item.contentChapterId || label.toLowerCase());
        const earlier = (item.contentChapterId || (item.section || "").trim()) ? firstReading.get(dupKey) : null;
        if (earlier) {
          const back = "<p class='repeat'>This reading is also assigned in Module " + earlier.moduleNumber + ": <a href='page:module-" + pad2(earlier.moduleNumber) + "#r-" + esc(earlier.itemId) + "'>“" + esc(label) + "” in Module " + earlier.moduleNumber + "</a>.</p>";
          parts.push("<section class='reading' id='r-" + esc(item.id) + "'><h2>" + esc(label) + "</h2>" + (item.instructions ? "<p class='instructions'><strong>Reading instructions:</strong> " + esc(item.instructions) + "</p>" : "") + back + "</section>");
          pbItems.push({ kind: "reading", itemId: item.id, dupKey, title: label, repeat: true });
          continue;
        }
        if (item.contentChapterId || (item.section || "").trim()) firstReading.set(dupKey, { moduleNumber: m.moduleNumber, itemId: item.id });
        let body = "";
        let rawHtml = "";
        let record = null;
        let chapter = null;
        const src = (sources || []).find((s) => s.id === item.sourceId);
        if (item.contentChapterId && src && src.contentId) {
          record = await loadRecord(src.contentId);
          chapter = record && (record.chapters || []).find((c) => c.id === item.contentChapterId);
          if (chapter) {
            const sourceHtml = typeof item.editedHtml === "string" ? item.editedHtml : chapter.html;
            const text0 = stripRepeatedTitle(sourceHtml, [label, fullLabel, chapter.title, OerRemixCore.stripSectionNumber(chapter.title)]);
            // Accessibility cleanup: in a Pressbooks chapter the text starts at h2 (the chapter title is h1);
            // in the EPUB and website it sits under the module (h1) and reading (h2) headings.
            const A = global.OerA11y;
            const described = A ? A.describe(text0, settings.imageAlts || {}) : { html: text0, todo: [] };
            const stripped = described.html;
            described.todo.forEach((im) => {
              if (undescribed.has(im.key)) return;
              const rec = record.images && record.images[im.key];
              undescribed.set(im.key, { ...im, blob: (rec && rec.blob) || null, src: im.src || (rec && rec.url) || "", where: "Module " + m.moduleNumber + ", “" + label + "”" });
            });
            const pageUrl = chapter.link || chapter.url || "";
            const forPb = A ? A.clean(stripped, { base: 2, pageUrl }) : { html: demoteHeadings(stripped, 2), fixes: {}, issues: [] };
            const forBook = A ? A.clean(stripped, { base: 3, pageUrl }) : { html: demoteHeadings(stripped, 2) };
            rawHtml = forPb.html;
            if (A) {
              A.addFixes(a11yFixes, forPb.fixes);
              forPb.issues.forEach((iss) => a11yIssues.push({ ...iss, where: "Module " + m.moduleNumber + ", “" + label + "”" }));
            }
            body = "<div class='reading-text'>" + (await packageImages(forBook.html, record, label)) + "</div>";
          } else {
            warnings.push("The text of “" + label + "” isn't available in this browser (it was imported on another device or the browser data was cleared). It's linked instead. Re-import the file to include it.");
          }
        }
        // The reading's own web address and license, when its chapter has them.
        const tasl = {
          ...item,
          // A link typed for this reading wins; then the chapter's own page; then the book.
          sourceUrl: (item.sourceUrl && item.sourceUrl !== item.bookUrl ? item.sourceUrl : "") || (chapter && (chapter.link || chapter.url)) || item.sourceUrl || item.url || "",
          license: (chapter && chapter.license) || item.license
        };
        taslById.set(item.id, tasl);
        const readOnline = tasl.sourceUrl || item.url;
        if (!body) {
          body = readOnline
            ? "<p class='read-online'><a href='" + esc(readOnline) + "'>Read “" + esc(label) + "” online" + (hostOf(readOnline) ? " at " + esc(hostOf(readOnline)) : "") + "</a></p>"
            : "<p class='read-online'><em>See the original source for this reading.</em></p>";
        }
        const glossary = (chapter && Array.isArray(chapter.glossary) ? chapter.glossary : []).filter((g) => g && g[0] && g[1]);
        const glossaryList = "<dl>" + glossary.map(([t, d]) => "<dt>" + esc(t) + "</dt><dd>" + esc(d) + "</dd>").join("") + "</dl>";
        const glossaryHtml = glossary.length ? "<section class='key-terms'><h3>Key terms</h3>" + glossaryList + "</section>" : "";
        // In a Pressbooks chapter, Key terms sits one level under the chapter title.
        const glossaryHtmlPb = glossary.length ? "<section class='key-terms'><h2>Key terms</h2>" + glossaryList + "</section>" : "";
        const rule = OerRemixCore.adaptationRule(tasl.license);
        const adaptedNote = item.adapted && typeof item.editedHtml === "string" && rule.resultLicense
          ? " This adapted version is licensed under " + esc(rule.resultLicense) + "."
          : "";
        const attributionHtml = "<p class='attribution'><small>" + OerRemixCore.buildTaslAttributionHtml(tasl) + adaptedNote + "</small></p>";
        const sourceLine = "<p class='reading-source'>From <cite>" + esc(item.title) + "</cite>" + (item.author ? " by " + esc(item.author) : "") + "</p>";
        const instructions = item.instructions ? "<p class='instructions'><strong>Reading instructions:</strong> " + esc(item.instructions) + "</p>" : "";
        parts.push("<section class='reading' id='r-" + esc(item.id) + "'><h2>" + esc(label) + "</h2>" + sourceLine + instructions + body + glossaryHtml + attributionHtml + "</section>");
        pbItems.push({
          kind: "reading",
          itemId: item.id,
          // Same source and chapter as a reading in an earlier module: one chapter in Pressbooks.
          dupKey,
          title: label,
          author: item.author || "",
          license: item.adapted && rule.resultLicense ? rule.resultLicense : tasl.license,
          // Text with image placeholders; the Pressbooks export turns them into web or embedded images.
          rawHtml,
          record,
          linkHtml: rawHtml ? "" : body,
          lead: sourceLine + instructions,
          glossary,
          glossaryHtml: glossaryHtmlPb,
          attributionHtml
        });
      }
      pages.push({ slug, kind: "chapter", title: modTitle, bodyHtml: parts.join("\n") });
      contentsItems.push("<li><a href='page:" + slug + "'>" + esc(modTitle) + "</a></li>");
      pbModules.push({ moduleNumber: m.moduleNumber, title: modTitle, pacing: m.pacing || "", items: pbItems });
    }

    const notesStatement = notesLicense.kind === "unknown"
      ? "Instructor notes and connecting text are © " + esc(settings.compiler || "the course instructor") + "."
      : "Instructor notes and connecting text are licensed under <a href='" + esc(OerRemixCore.licenseUrl(notesLicense)) + "'>" + esc(notesLicense.label) + "</a>.";
    const aboutHtml = [
      "<h1>" + esc(title) + "</h1>",
      "<p>A course reader for <strong>" + esc((courseCode ? courseCode + ": " : "") + courseTitle) + "</strong>" + (settings.compiler ? ", compiled by " + esc(settings.compiler) : "") + ".</p>",
      "<p>This reader is a collection of openly licensed readings. Each reading keeps its original license, shown at the end of the reading and on the Attributions page. " + notesStatement + "</p>",
      "<h2>Contents</h2>",
      "<ol class='contents'>" + contentsItems.join("") + "<li><a href='page:attributions'>Attributions</a></li></ol>"
    ].join("\n");
    pages.unshift({ slug: "about", kind: "front", title: "About This Reader", bodyHtml: aboutHtml });

    const attributionHtml = "<h1>Attributions</h1>\n<p>Readings are listed by module with title, author, source and license (TASL).</p>\n" +
      OerRemixCore.attributionListHtml(usedModules.map((m) => ({ moduleNumber: m.moduleNumber, title: m.title, items: m.items.map((i) => taslById.get(i.id) || i) })), "h2") +
      "\n<p>" + notesStatement + "</p>";
    pages.push({ slug: "attributions", kind: "back", title: "Attributions", bodyHtml: attributionHtml });

    // Accessibility problems a person needs to fix, grouped by reading.
    const grouped = new Map();
    a11yIssues.forEach((iss) => {
      const k = iss.where + "|" + iss.text;
      grouped.set(k, { ...iss, n: (grouped.get(k)?.n || 0) + 1 });
    });
    const a11yWarnings = [...grouped.values()].map((g) => "Accessibility, " + g.where + ": " + (g.n > 1 ? g.n + "× " : "") + g.text + ".");
    return { title, pages, images: imageFiles, warnings: [...new Set(warnings)], a11y: { fixes: a11yFixes, images: [...undescribed.values()], warnings: a11yWarnings, summary: global.OerA11y ? global.OerA11y.summarize(a11yFixes) : "" }, compiler: settings.compiler || "", notesStatement, notesLicense, pbModules, courseCode, courseTitle };
  }

  // ---------- Pressbooks export (WordPress WXR, the format Pressbooks imports) ----------
  // Each module becomes a part and each reading a chapter. Every chapter carries its own
  // license (pb_section_license) and author (pb_section_author), which Pressbooks reads on
  // import, so the license sits in the book's metadata rather than only in the text.
  // Images: web images stay linked; images from uploaded files are embedded (PNG/JPEG).
  async function buildPressbooksWxr(book, opts = {}) {
    const partsPlan = pressbooksPartsPlan(book.pbModules, opts.parts || "auto");
    const interactive = []; // { module, title, kinds }
    const cdata = (t) => "<![CDATA[" + String(t || "").replace(/]]>/g, "]]]]><![CDATA[>") + "]]>";
    const x = (t) => String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const dataUriCache = new Map();
    const blobToDataUri = (blob) => new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
    async function embeddable(rec) {
      if (!rec) return null;
      if (rec.url) return rec.url; // e.g. OpenStax figures on GitHub
      const portable = await toPortableImage(rec);
      if (!portable) return null;
      let blob = portable.blob;
      if (portable.ext === "gif") {
        // Pressbooks keeps embedded PNG/JPEG only.
        const png = await toPortableImage({ name: "x.bmp", blob });
        if (!png) return null;
        blob = png.blob;
      }
      return blobToDataUri(blob);
    }
    async function withImages(html, record) {
      const doc = new DOMParser().parseFromString("<!DOCTYPE html><html><body><div id='x'>" + html + "</div></body></html>", "text/html");
      const root = doc.getElementById("x");
      for (const img of [...root.querySelectorAll("img[data-oer-img]")]) {
        const key = img.getAttribute("data-oer-img");
        img.removeAttribute("data-oer-img");
        if (!dataUriCache.has(key)) dataUriCache.set(key, await embeddable(record && record.images && record.images[key]));
        const src = dataUriCache.get(key);
        if (src) img.setAttribute("src", src);
        else {
          const span = doc.createElement("span");
          span.textContent = img.getAttribute("alt") ? "[Image: " + img.getAttribute("alt") + "]" : "";
          img.replaceWith(span);
        }
      }
      return root.innerHTML;
    }

    let nextId = 1;
    const items = [];
    const usedSlugs = new Set();
    const uniqueSlug = (slug) => {
      let out = slug, n = 2;
      while (usedSlugs.has(out)) out = slug + "-" + n++;
      usedSlugs.add(out);
      return out;
    };
    const date = new Date().toISOString().replace("T", " ").slice(0, 19);
    const post = ({ id, title, type, content, parent = 0, order = 0, meta = [], categories = [], slug = "" }) => {
      items.push(
        "  <item>\n" +
        "    <title>" + x(title) + "</title>\n" +
        "    <dc:creator>" + cdata(book.compiler || "") + "</dc:creator>\n" +
        "    <content:encoded>" + cdata(content) + "</content:encoded>\n" +
        "    <excerpt:encoded>" + cdata("") + "</excerpt:encoded>\n" +
        "    <wp:post_id>" + id + "</wp:post_id>\n" +
        "    <wp:post_date>" + date + "</wp:post_date>\n" +
        "    <wp:post_date_gmt>" + date + "</wp:post_date_gmt>\n" +
        "    <wp:comment_status>closed</wp:comment_status>\n" +
        "    <wp:ping_status>closed</wp:ping_status>\n" +
        "    <wp:post_name>" + cdata(uniqueSlug(slug || String(title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "item-" + id)) + "</wp:post_name>\n" +
        "    <wp:status>publish</wp:status>\n" +
        "    <wp:post_parent>" + parent + "</wp:post_parent>\n" +
        "    <wp:menu_order>" + order + "</wp:menu_order>\n" +
        "    <wp:post_type>" + type + "</wp:post_type>\n" +
        "    <wp:post_password></wp:post_password>\n" +
        "    <wp:is_sticky>0</wp:is_sticky>\n" +
        categories.map((c) => "    <category domain=\"" + c.domain + "\" nicename=\"" + c.slug + "\">" + cdata(c.name) + "</category>\n").join("") +
        meta.filter(([, v]) => v !== "" && v != null).map(([k, v]) => "    <wp:postmeta>\n      <wp:meta_key>" + k + "</wp:meta_key>\n      <wp:meta_value>" + cdata(v) + "</wp:meta_value>\n    </wp:postmeta>\n").join("") +
        "  </item>"
      );
    };

    const notesSlug = OerRemixCore.pressbooksLicenseSlug(book.notesLicense ? book.notesLicense.label : "");
    const about = book.pages.find((p) => p.slug === "about");
    const aboutHtml = about ? about.bodyHtml.replace(/<h2>Contents<\/h2>[\s\S]*$/, "").replace(/^<h1>[\s\S]*?<\/h1>/, "") : "";
    post({ id: nextId++, title: "About This Reader", type: "front-matter", content: aboutHtml, order: 1, meta: [["pb_section_license", notesSlug], ["pb_section_author", book.compiler || ""], ["pb_show_title", "on"]] });

    const glossary = new Map();
    // Pressbooks keeps chapters only when they belong to a part. With parts, each module is a part
    // ("Module 3: Cell Structure"); without, everything goes in one part with Pressbooks' default name,
    // in module order. Instructor notes join the reading that follows them (or the one before, at the
    // end of a module).
    // With part breaks (from the reading list), each break starts a part named by the instructor; readings
    // before the first break go in "Main Body".
    let partId = 0, partOrder = 0;
    const openPart = (title, content = "", slug = "") => { partId = nextId++; post({ id: partId, title, type: "part", content, order: ++partOrder, slug }); };
    if (partsPlan.mode === "never" || (!partsPlan.useParts && partsPlan.mode !== "breaks")) openPart("Main Body");
    let chOrder = 0;
    const seen = new Set();
    for (const m of book.pbModules || []) {
      // The module's items in segments: a part break starts a new segment.
      const segments = [{ part: null, items: [] }];
      (m.items || []).forEach((it) => {
        if (it.kind === "part") { if (partsPlan.mode === "breaks") segments.push({ part: it, items: [] }); return; }
        segments[segments.length - 1].items.push(it);
      });
      if (partsPlan.mode !== "breaks" && partsPlan.useParts) {
        const hasContent = (m.items || []).some((it) => it.kind === "note" || (it.kind !== "part" && !seen.has(it.dupKey)));
        if (!hasContent) continue;
        openPart(m.title, m.pacing ? "<p>" + x(m.pacing) + "</p>" : "", "module-" + m.moduleNumber);
      }
      for (const seg of segments) {
        if (seg.part) openPart(String(seg.part.title || "").trim() || "Part " + (partOrder + 1));
        if (!seg.items.length) continue;
        if (!partId) openPart("Main Body");
        await writeSegment(m, seg.items);
      }
    }
    async function writeSegment(m, segItems) {
      const chapters = [];
      let pendingNotes = [];
      for (const it of segItems) {
        if (it.kind === "note") { pendingNotes.push(it); continue; }
        if (seen.has(it.dupKey)) continue; // already in the book from an earlier module
        seen.add(it.dupKey);
        chapters.push({ it, notesBefore: pendingNotes, notesAfter: [] });
        pendingNotes = [];
      }
      if (pendingNotes.length) {
        if (chapters.length) chapters[chapters.length - 1].notesAfter = pendingNotes;
        else {
          // A module with notes and no new readings: the notes still get a chapter.
          post({ id: nextId++, title: "Instructor Notes: " + OerRemixCore.stripModulePrefix(m.title), type: "chapter", content: pendingNotes.map((n) => n.html).join(""), parent: partId, order: ++chOrder,
            slug: pressbooksChapterSlug(m.moduleNumber, "instructor-notes"),
            meta: [["pb_section_license", notesSlug], ["pb_section_author", book.compiler || ""], ["pb_show_title", "on"]] });
        }
      }
      const noteBox = (notes) => notes.length
        ? "<div class='textbox shaded instructor-note'><p class='note-label'>Instructor note</p>" + notes.map((n) => n.html).join("") + "</div>"
        : "";
      for (const { it, notesBefore, notesAfter } of chapters) {
        const kinds = it.rawHtml ? interactiveKinds(it.rawHtml) : [];
        if (kinds.length) interactive.push({ module: m.title, title: it.title, kinds });
        const text = it.rawHtml ? interactiveCallouts(await withImages(it.rawHtml, it.record)) : it.linkHtml;
        (it.glossary || []).forEach(([t, d]) => { if (!glossary.has(t.toLowerCase())) glossary.set(t.toLowerCase(), [t, d]); });
        const hasNotes = notesBefore.length || notesAfter.length;
        const notesCredit = hasNotes
          ? "<p class='attribution'><small>Instructor notes in this chapter are by " + x(book.compiler || "the course instructor") +
            (book.notesLicense && book.notesLicense.label ? ", licensed under " + x(book.notesLicense.label) : "") + ".</small></p>"
          : "";
        post({
          id: nextId++, title: it.title, type: "chapter", parent: partId, order: ++chOrder, slug: pressbooksChapterSlug(m.moduleNumber, it.title),
          content: noteBox(notesBefore) + it.lead + text + noteBox(notesAfter) + (it.glossaryHtml || "") + it.attributionHtml + notesCredit,
          meta: [["pb_section_license", OerRemixCore.pressbooksLicenseSlug(it.license)], ["pb_section_author", it.author], ["pb_show_title", "on"]]
        });
      }
    }

    const attributions = book.pages.find((p) => p.slug === "attributions");
    if (attributions) {
      post({ id: nextId++, title: "Attributions", type: "back-matter", content: attributions.bodyHtml.replace(/^<h1>[\s\S]*?<\/h1>/, ""), order: 1,
        meta: [["pb_section_license", notesSlug], ["pb_show_title", "on"]] });
    }
    let gOrder = 0;
    for (const [term, def] of glossary.values()) {
      post({ id: nextId++, title: term, type: "glossary", content: "<p>" + x(def) + "</p>", order: ++gOrder });
    }

    const xml =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<rss version="2.0" xmlns:excerpt="http://wordpress.org/export/1.2/excerpt/" xmlns:content="http://purl.org/rss/1.0/modules/content/" ' +
      'xmlns:wfw="http://wellformedweb.org/CommentAPI/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:wp="http://wordpress.org/export/1.2/">\n' +
      "<channel>\n" +
      "  <title>" + x(book.title) + "</title>\n" +
      "  <link>https://oer-course-studio.invalid/</link>\n" +
      "  <description>" + x("Course reader for " + (book.courseCode ? book.courseCode + ": " : "") + (book.courseTitle || "")) + "</description>\n" +
      "  <language>en</language>\n" +
      "  <wp:wxr_version>1.2</wp:wxr_version>\n" +
      "  <wp:base_site_url>https://oer-course-studio.invalid/</wp:base_site_url>\n" +
      "  <wp:base_blog_url>https://oer-course-studio.invalid/</wp:base_blog_url>\n" +
      "  <generator>OER Course Studio</generator>\n" +
      items.join("\n") + "\n" +
      "</channel>\n</rss>\n";
    return { blob: new Blob([xml], { type: "application/xml" }), chapterCount: chOrder, glossaryCount: glossary.size, partCount: partsPlan.useParts ? partOrder : 0, partsPlan, interactive };
  }

  // Imported chapters usually open with their own title, which would repeat the reading heading.
  function stripRepeatedTitle(html, titles) {
    const norm = (t) => String(t || "").replace(/\s+/g, " ").trim().toLowerCase();
    const wanted = titles.map(norm).filter(Boolean);
    const doc = new DOMParser().parseFromString("<!DOCTYPE html><html><body><div id='x'>" + html + "</div></body></html>", "text/html");
    const first = doc.getElementById("x").firstElementChild;
    if (first && /^H[1-6]$/.test(first.tagName) && wanted.includes(norm(first.textContent))) first.remove();
    return doc.getElementById("x").innerHTML;
  }

  const linkPages = (html, toHref) => html.replace(/href='page:([a-z0-9-]+)(#[^']*)?'/g, (m, slug, hash) => "href='" + toHref(slug) + (hash || "") + "'");

  // HTML → well-formed XHTML (EPUB content documents must be XML).
  function toXhtmlFragment(html) {
    const doc = new DOMParser().parseFromString("<!DOCTYPE html><html><body>" + html + "</body></html>", "text/html");
    const ser = new XMLSerializer();
    return [...doc.body.childNodes].map((n) => ser.serializeToString(n)).join("\n");
  }

  const READER_CSS = [
    "body{font-family:Georgia,'Times New Roman',serif;line-height:1.6;color:#1f2937;margin:0 auto;max-width:46em;padding:0 1em}",
    "h1,h2,h3,h4{font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#1e1b4b;line-height:1.25}",
    "h1{font-size:1.8em;border-bottom:2px solid #4f46e5;padding-bottom:.3em}",
    "h2{font-size:1.35em;margin-top:2em}",
    "img{max-width:100%;height:auto}",
    "figure{margin:1.5em 0}figcaption{font-size:.9em;color:#4b5563}",
    "table{border-collapse:collapse;max-width:100%}td,th{border:1px solid #d1d5db;padding:.3em .5em}",
    ".pacing{color:#4b5563;font-style:italic}",
    ".instructor-note{border-left:4px solid #4f46e5;background:#eef2ff;padding:.6em 1em;margin:1.5em 0}",
    ".instructor-note p{margin:.3em 0}",
    ".reading{margin:2em 0;padding-top:.5em;border-top:1px solid #e5e7eb}",
    ".reading-source{color:#4b5563;margin-top:-.5em}",
    ".instructions{background:#fffbeb;border:1px solid #fcd34d;padding:.5em .8em}",
    ".attribution{color:#4b5563;border-top:1px dashed #d1d5db;padding-top:.5em;margin-top:1.5em}",
    "a{color:#3730a3}"
  ].join("\n");

  function makeUuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  // An EPUB can't show images from a website, so those become links that say what the image is.
  function webImagesAsLinks(html) {
    if (!/<img\b[^>]*\bsrc=["']https?:/i.test(html)) return html;
    const doc = new DOMParser().parseFromString("<!DOCTYPE html><html><body><div id='x'>" + html + "</div></body></html>", "text/html");
    const root = doc.getElementById("x");
    root.querySelectorAll("img").forEach((img) => {
      const src = img.getAttribute("src") || "";
      if (!/^https?:/i.test(src)) return;
      const label = (img.getAttribute("alt") || "").trim();
      const inLink = img.closest("a");
      const el = doc.createElement(inLink ? "span" : "a");
      if (!inLink) el.setAttribute("href", src);
      el.textContent = label ? "View image online: " + label : "View image online";
      img.replaceWith(el);
    });
    return root.innerHTML;
  }

  // EPUB 3, with an EPUB 2 table of contents (toc.ncx) for older readers. The layout keeps to what Pressbooks'
  // EPUB importer reads: META-INF/container.xml → OEBPS/content.opf, a <title> in every page, and JPG/PNG/GIF
  // images referenced relative to the page. The metadata tells libraries and reading apps what accessibility
  // features the book has; it claims only what the app can see, and no conformance level.
  async function buildEpub(book) {
    await global.needLib("jszip");
    const zip = new JSZip();
    const x = (v) => OerRemixCore.escapeHtml(v);
    zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
    zip.file("META-INF/container.xml",
      "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<container version=\"1.0\" xmlns=\"urn:oasis:names:tc:opendocument:xmlns:container\">\n" +
      "  <rootfiles><rootfile full-path=\"OEBPS/content.opf\" media-type=\"application/oebps-package+xml\"/></rootfiles>\n</container>\n");
    zip.file("OEBPS/styles.css", READER_CSS);

    const page = (title, body, type) =>
      "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!DOCTYPE html>\n" +
      "<html xmlns=\"http://www.w3.org/1999/xhtml\" xmlns:epub=\"http://www.idpf.org/2007/ops\" lang=\"en\" xml:lang=\"en\">\n<head>\n<title>" + x(title) + "</title>\n" +
      "<link rel=\"stylesheet\" type=\"text/css\" href=\"styles.css\"/>\n</head>\n<body" + (type ? " epub:type=\"" + type + "\"" : "") + ">\n<main>\n" + body + "\n</main>\n</body>\n</html>\n";
    const matter = { front: "frontmatter", chapter: "bodymatter", back: "backmatter" };
    const props = {};
    book.pages.forEach((pg) => {
      const body = toXhtmlFragment(webImagesAsLinks(linkPages(pg.bodyHtml, (slug) => slug + ".xhtml")));
      const has = [/<math[\s>]/.test(body) && "mathml", /<svg[\s>]/.test(body) && "svg"].filter(Boolean);
      if (has.length) props[pg.slug] = has.join(" ");
      zip.file("OEBPS/" + pg.slug + ".xhtml", page(pg.title, body, matter[pg.kind]));
    });
    zip.file("OEBPS/nav.xhtml", page("Contents",
      "<nav epub:type=\"toc\" id=\"toc\" role=\"doc-toc\"><h1>Contents</h1>\n<ol>\n" +
      book.pages.map((pg) => "<li><a href=\"" + pg.slug + ".xhtml\">" + x(pg.title) + "</a></li>").join("\n") + "\n</ol></nav>"));
    book.images.forEach((im) => zip.file("OEBPS/" + im.path, im.blob));

    const uid = "urn:uuid:" + makeUuid();
    const mediaType = (p) => ({ png: "image/png", jpg: "image/jpeg", gif: "image/gif" })[p.split(".").pop()];
    const manifest = [
      "<item id=\"nav\" href=\"nav.xhtml\" media-type=\"application/xhtml+xml\" properties=\"nav\"/>",
      "<item id=\"ncx\" href=\"toc.ncx\" media-type=\"application/x-dtbncx+xml\"/>",
      "<item id=\"css\" href=\"styles.css\" media-type=\"text/css\"/>"
    ]
      .concat(book.pages.map((pg, i) => "<item id=\"p" + (i + 1) + "\" href=\"" + pg.slug + ".xhtml\" media-type=\"application/xhtml+xml\"" + (props[pg.slug] ? " properties=\"" + props[pg.slug] + "\"" : "") + "/>"))
      .concat(book.images.map((im, i) => "<item id=\"img" + (i + 1) + "\" href=\"" + im.path + "\" media-type=\"" + mediaType(im.path) + "\"/>"));
    const spine = book.pages.map((pg, i) => "<itemref idref=\"p" + (i + 1) + "\"/>");
    const hasImages = book.images.length > 0;
    const missing = ((book.a11y && book.a11y.images) || []).length;
    const hasMath = Object.values(props).some((v) => /mathml/.test(v));
    const meta = (name, value) => "    <meta property=\"" + name + "\">" + x(value) + "</meta>\n";
    const a11yMeta =
      meta("schema:accessMode", "textual") + (hasImages ? meta("schema:accessMode", "visual") : "") +
      (missing ? "" : meta("schema:accessModeSufficient", "textual")) + (hasImages ? meta("schema:accessModeSufficient", "textual,visual") : "") +
      ["structuralNavigation", "tableOfContents", "readingOrder", hasImages && !missing && "alternativeText", hasMath && "MathML"].filter(Boolean).map((f) => meta("schema:accessibilityFeature", f)).join("") +
      meta("schema:accessibilityHazard", "unknown") +
      meta("schema:accessibilitySummary", "The text has headings and a table of contents" + (hasMath ? ", and math is MathML" : "") + ". " +
        (!hasImages ? "There are no images." : missing ? missing + " image" + (missing === 1 ? " has" : "s have") + " no description." : "Images have text descriptions or are marked decorative.") +
        " The book has not been evaluated against an accessibility standard.");
    zip.file("OEBPS/content.opf",
      "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n" +
      "<package xmlns=\"http://www.idpf.org/2007/opf\" version=\"3.0\" unique-identifier=\"bookid\" xml:lang=\"en\">\n" +
      "  <metadata xmlns:dc=\"http://purl.org/dc/elements/1.1/\">\n" +
      "    <dc:identifier id=\"bookid\">" + uid + "</dc:identifier>\n" +
      "    <dc:title>" + x(book.title) + "</dc:title>\n" +
      (book.compiler ? "    <dc:creator id=\"compiler\">" + x(book.compiler) + "</dc:creator>\n    <meta refines=\"#compiler\" property=\"role\" scheme=\"marc:relators\">edt</meta>\n" : "") +
      "    <dc:language>en</dc:language>\n" +
      "    <dc:date>" + new Date().toISOString().slice(0, 10) + "</dc:date>\n" +
      "    <dc:rights>A collection of openly licensed readings; each keeps its own license (see Attributions).</dc:rights>\n" +
      meta("dcterms:modified", new Date().toISOString().slice(0, 19) + "Z") + a11yMeta +
      "  </metadata>\n  <manifest>\n    " + manifest.join("\n    ") + "\n  </manifest>\n" +
      "  <spine toc=\"ncx\">\n    " + spine.join("\n    ") + "\n  </spine>\n</package>\n");
    zip.file("OEBPS/toc.ncx",
      "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n" +
      "<ncx xmlns=\"http://www.daisy.org/z3986/2005/ncx/\" version=\"2005-1\">\n" +
      "  <head><meta name=\"dtb:uid\" content=\"" + uid + "\"/><meta name=\"dtb:depth\" content=\"1\"/>" +
      "<meta name=\"dtb:totalPageCount\" content=\"0\"/><meta name=\"dtb:maxPageNumber\" content=\"0\"/></head>\n" +
      "  <docTitle><text>" + x(book.title) + "</text></docTitle>\n  <navMap>\n" +
      book.pages.map((pg, i) =>
        "    <navPoint id=\"np" + (i + 1) + "\" playOrder=\"" + (i + 1) + "\"><navLabel><text>" + x(pg.title) + "</text></navLabel>" +
        "<content src=\"" + pg.slug + ".xhtml\"/></navPoint>").join("\n") +
      "\n  </navMap>\n</ncx>\n");
    return zip.generateAsync({ type: "blob", mimeType: "application/epub+zip" });
  }

  const WEB_EXTRA_CSS = [
    ".skip{position:absolute;left:-999px}.skip:focus{left:1em;top:1em;background:#fff;padding:.5em;z-index:9}",
    "header.site{display:flex;flex-wrap:wrap;gap:.5em 1.5em;align-items:center;justify-content:space-between;border-bottom:1px solid #e5e7eb;padding:1em 0;font-family:system-ui,-apple-system,'Segoe UI',sans-serif}",
    "header.site .book{font-weight:700;text-decoration:none;color:#1e1b4b}",
    "header.site nav a{margin-left:1em;font-size:.9em}",
    "nav.pager{display:flex;justify-content:space-between;gap:1em;margin:3em 0 1em;font-family:system-ui,sans-serif}",
    "footer{border-top:1px solid #e5e7eb;color:#6b7280;font-size:.85em;padding:1em 0 3em}",
    "@media print{header.site,nav.pager,.skip{display:none}a{color:inherit}}"
  ].join("\n");

  // A static site for GitHub Pages (or any web host). Returns { blob, fileCount }.
  async function buildWebsiteZip(book, epubBlob, settings) {
    await global.needLib("jszip");
    const zip = new JSZip();
    const x = (v) => OerRemixCore.escapeHtml(v);
    const fileFor = (slug) => (slug === "about" ? "index.html" : slug + ".html");
    const epubName = "course-reader.epub";
    book.pages.forEach((pg, i) => {
      const prev = book.pages[i - 1];
      const next = book.pages[i + 1];
      const html =
        "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\"/>\n" +
        "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"/>\n" +
        "<title>" + x(pg.slug === "about" ? book.title : pg.title + " — " + book.title) + "</title>\n" +
        "<link rel=\"stylesheet\" href=\"styles.css\"/>\n" +
        (settings.hypothesis ? "<script src=\"https://hypothes.is/embed.js\" async></" + "script>\n" : "") +
        "</head>\n<body>\n<a class=\"skip\" href=\"#main\">Skip to content</a>\n" +
        "<header class=\"site\"><a class=\"book\" href=\"index.html\">" + x(book.title) + "</a>" +
        "<nav aria-label=\"Reader\"><a href=\"index.html\">Contents</a><a href=\"attributions.html\">Attributions</a>" +
        "<a href=\"" + epubName + "\" download>Download EPUB</a></nav></header>\n" +
        "<main id=\"main\">\n" + linkPages(pg.bodyHtml, fileFor) + "\n</main>\n" +
        "<nav class=\"pager\" aria-label=\"Previous and next\">" +
        (prev ? "<a href=\"" + fileFor(prev.slug) + "\">← " + x(prev.title) + "</a>" : "<span></span>") +
        (next ? "<a href=\"" + fileFor(next.slug) + "\">" + x(next.title) + " →</a>" : "<span></span>") +
        "</nav>\n<footer>" + book.notesStatement + " Each reading keeps its own license; see <a href=\"attributions.html\">Attributions</a>.</footer>\n" +
        "</body>\n</html>\n";
      zip.file(fileFor(pg.slug), html);
    });
    zip.file("styles.css", READER_CSS + "\n" + WEB_EXTRA_CSS);
    book.images.forEach((im) => zip.file(im.path, im.blob));
    if (epubBlob) zip.file(epubName, epubBlob);
    const fileCount = book.pages.length + book.images.length + 2 + (epubBlob ? 1 : 0);
    zip.file("README.md", [
      "# " + book.title,
      "",
      "This folder is a complete website for your course reader. To publish it free on GitHub Pages:",
      "",
      "1. Sign in at https://github.com (or create a free account).",
      "2. Click **+ → New repository**. Give it a short name (e.g. `course-reader`), choose **Public**, and click **Create repository**.",
      "3. On the new repository page, click **uploading an existing file** (or **Add file → Upload files**).",
      "4. Unzip this download, open the folder, select **everything inside it** (including the `images` folder), and drag it into the upload area.",
      "   GitHub accepts up to 100 files per upload. This reader has " + fileCount + " files" + (fileCount > 100 ? ", so upload the `images` folder in a second batch." : ", so one upload is enough."),
      "5. Click **Commit changes**.",
      "6. Go to **Settings → Pages**. Under **Build and deployment**, set **Source** to *Deploy from a branch*, choose branch **main** and folder **/ (root)**, and click **Save**.",
      "7. After a minute or two, the page shows your site's address, like `https://YOUR-NAME.github.io/course-reader/`.",
      "",
      "To update the reader later, export it again and upload the new files over the old ones.",
      "",
      "Tip: publish from your library's or college's GitHub organization rather than a personal account, so the reader stays available if people change roles.",
      "",
      "Licensing: each reading keeps its original license (see attributions.html). Keep the attribution lines when you edit pages.",
      ""
    ].join("\n"));
    return { blob: await zip.generateAsync({ type: "blob" }), fileCount };
  }

  // ---------- Editing support ----------
  // Edited text is stored per course + reading ("edit:<courseId>:<itemId>"). A duplicated course
  // first reads the original's edit (item.edited.storeKey) and writes its own on the next save.
  const editKey = (courseId, itemId) => "edit:" + courseId + ":" + itemId;

  const htmlToText = (html) => {
    const doc = new DOMParser().parseFromString("<!DOCTYPE html><html><body>" + html + "</body></html>", "text/html");
    return doc.body.textContent.replace(/\s+/g, " ").trim();
  };
  const paragraphsOf = (html) => {
    const doc = new DOMParser().parseFromString("<!DOCTYPE html><html><body>" + html + "</body></html>", "text/html");
    return [...doc.body.querySelectorAll("p,li,h1,h2,h3,h4,h5,h6,figcaption,td,th")]
      .map((el) => el.textContent.replace(/\s+/g, " ").trim())
      .filter(Boolean);
  };
  const imageKeysOf = (html) => [...String(html).matchAll(/data-oer-img="([^"]+)"/g)].map((m) => m[1]);

  // Rough, honest change measures for the attribution: word-level multiset difference plus
  // paragraph-level added/removed lists for "Show what changed".
  function compareVersions(originalHtml, editedHtml) {
    const words = (h) => htmlToText(h).toLowerCase().match(/[\p{L}\p{N}']+/gu) || [];
    const a = words(originalHtml);
    const b = words(editedHtml);
    const counts = new Map();
    a.forEach((w) => counts.set(w, (counts.get(w) || 0) + 1));
    let kept = 0;
    b.forEach((w) => {
      const n = counts.get(w) || 0;
      if (n > 0) { counts.set(w, n - 1); kept += 1; }
    });
    const wordsRemoved = a.length - kept;
    const wordsAdded = b.length - kept;
    const pctChanged = a.length ? Math.min(100, Math.round(((wordsRemoved + wordsAdded) / (2 * a.length)) * 100)) : (b.length ? 100 : 0);
    const imgA = imageKeysOf(originalHtml);
    const imgB = new Set(imageKeysOf(editedHtml));
    const paraA = paragraphsOf(originalHtml);
    const paraB = paragraphsOf(editedHtml);
    const setA = new Set(paraA);
    const setB = new Set(paraB);
    return {
      pctChanged, wordsAdded, wordsRemoved,
      imagesRemoved: imgA.filter((k) => !imgB.has(k)).length,
      removedParas: paraA.filter((p) => !setB.has(p)),
      addedParas: paraB.filter((p) => !setA.has(p))
    };
  }

  function suggestChangesText(stats) {
    const parts = [];
    if (stats.pctChanged > 0) parts.push("about " + Math.max(1, stats.pctChanged) + "% of the text revised");
    if (stats.wordsAdded > 20) parts.push("about " + stats.wordsAdded + " words of new material added");
    if (stats.imagesRemoved) parts.push(stats.imagesRemoved + " figure" + (stats.imagesRemoved === 1 ? "" : "s") + " removed");
    return parts.length ? "Adapted: " + parts.join("; ") + "." : "Adapted: minor formatting changes.";
  }

  // ---------- Reader backup (move a reader, its imported books and edits to another browser) ----------
  const blobToBase64 = (blob) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] || "");
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
  const base64ToBlob = (b64, type) => new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: type || "application/octet-stream" });

  async function exportReaderBackup({ courseId, courseLabel, remix }) {
    const contents = {};
    // Imported books, plus text brought in on the reader page (e.g. OpenStax sections).
    const contentIds = [
      ...(remix.sources || []).map((src) => src.contentId),
      ...Object.values(remix.contentAttachments || {}).map((a) => a && a.contentId)
    ].filter(Boolean);
    for (const contentId of contentIds) {
      if (contents[contentId]) continue;
      const rec = await OerContentStore.get(contentId);
      if (!rec) continue;
      const images = {};
      for (const [key, im] of Object.entries(rec.images || {})) {
        if (im.blob || im.url) images[key] = { name: im.name, type: im.type, url: im.url, ...(im.blob ? { b64: await blobToBase64(im.blob) } : {}) };
      }
      contents[contentId] = { chapters: rec.chapters, images, fileName: rec.fileName, format: rec.format };
    }
    const edits = {};
    for (const items of Object.values(remix.remixPlan || {})) {
      for (const item of items) {
        if (!item.edited) continue;
        const rec = await OerContentStore.get(editKey(courseId, item.id)) || (item.edited.storeKey ? await OerContentStore.get(item.edited.storeKey) : null);
        if (rec) edits[item.id] = rec;
      }
    }
    const payload = { kind: "oer-course-reader-backup", version: 1, exportedAt: new Date().toISOString(), courseLabel, remix, contents, edits };
    return new Blob([JSON.stringify(payload)], { type: "application/json" });
  }

  // Restores into the given course. Imported books outside the course library come back with
  // their text and images; readings that pointed at course-library sources need that course.
  async function importReaderBackup(file, courseId) {
    const data = JSON.parse(await file.text());
    if (data.kind !== "oer-course-reader-backup" || !data.remix) throw new Error("This isn't a course reader backup file.");
    for (const [id, rec] of Object.entries(data.contents || {})) {
      const images = {};
      for (const [key, im] of Object.entries(rec.images || {})) images[key] = { name: im.name, type: im.type, ...(im.url ? { url: im.url } : {}), ...(im.b64 ? { blob: base64ToBlob(im.b64, im.type) } : {}) };
      await OerContentStore.put(id, { chapters: rec.chapters, images, fileName: rec.fileName, format: rec.format });
    }
    const remix = JSON.parse(JSON.stringify(data.remix));
    for (const items of Object.values(remix.remixPlan || {})) {
      for (const item of items) {
        if (!item.edited || !data.edits || !data.edits[item.id]) continue;
        const key = editKey(courseId, item.id);
        await OerContentStore.put(key, data.edits[item.id]);
        item.edited = { ...item.edited, storeKey: key };
      }
    }
    return { remix, courseLabel: data.courseLabel || "", bookCount: Object.keys(data.contents || {}).length, editCount: Object.keys(data.edits || {}).length };
  }

  // ---------- Where students read: links and pages for the Canvas export ----------
  const slugify = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  // Chapter web address in Pressbooks: /chapter/m04-intro-to-modeling/ (set on export so Canvas links can find it).
  function pressbooksChapterSlug(moduleNumber, title) {
    return ("m" + pad2(moduleNumber) + "-" + slugify(title)).slice(0, 80).replace(/-$/, "");
  }
  const normTitle = (t) => String(t || "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#8217;|&rsquo;/g, "'").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  function bookBaseUrl(url) {
    try {
      const u = new URL(String(url || "").trim());
      const path = u.pathname.replace(/\/(chapter|part|front-matter|back-matter|wp-json|table-of-contents)\/.*$/, "").replace(/\/+$/, "");
      return u.origin + path;
    } catch (e) { return ""; }
  }
  // Reads the book's chapter list (Pressbooks REST API) and matches each reading's chapter.
  // modules: [{ moduleNumber, items: [resolved reader items] }]
  async function pressbooksChapterLinks(bookUrl, modules) {
    const base = bookBaseUrl(bookUrl);
    if (!base) throw new Error("That doesn't look like a web address.");
    const chapters = [];
    for (let page = 1; page <= 20; page++) {
      const res = await fetch(base + "/wp-json/pressbooks/v2/chapters?per_page=100&page=" + page + "&_fields=id,slug,title,link", { credentials: "omit" });
      if (!res.ok) { if (page === 1) throw new Error("the book's chapter list didn't load (HTTP " + res.status + "); is the book public?"); break; }
      const list = await res.json();
      chapters.push(...list);
      if (list.length < 100) break;
    }
    const links = {};
    const unmatched = [];
    modules.forEach((m) => (m.items || []).forEach((i) => {
      if (i.type !== "oer") return;
      const full = i.section || i.title;
      const label = OerRemixCore.stripSectionNumber(full);
      // Current slugs, and the numbered ones books imported before numbers were dropped have.
      const slugs = [pressbooksChapterSlug(m.moduleNumber, label), pressbooksChapterSlug(m.moduleNumber, full)];
      const bySlug = chapters.find((c) => slugs.includes(c.slug)) || chapters.find((c) => slugs.some((sl) => String(c.slug || "").startsWith(sl + "-")));
      const bare = (t) => normTitle(OerRemixCore.stripSectionNumber(String(t || "").replace(/<[^>]+>/g, "")));
      const sameTitle = chapters.filter((c) => bare(c.title && c.title.rendered) === bare(label));
      const hit = bySlug || (sameTitle.length === 1 ? sameTitle[0] : null);
      if (hit && hit.link) links[i.id] = hit.link; else unmatched.push("Module " + m.moduleNumber + ": " + label);
    }));
    return { base, links, unmatched, chapterCount: chapters.length };
  }
  function websiteReadingLink(siteUrl, moduleNumber, itemId) {
    const base = String(siteUrl || "").trim().replace(/\/(index\.html)?$/, "").replace(/\/module-\d+\.html.*$/, "");
    return base + "/module-" + pad2(moduleNumber) + ".html#r-" + itemId;
  }
  // Text of an instructor's adapted version of a reading, if any.
  async function loadEditHtml(courseId, item) {
    const own = await OerContentStore.get(editKey(courseId, item.id));
    if (own) return own.html;
    const inherited = item.edited && item.edited.storeKey ? await OerContentStore.get(item.edited.storeKey) : null;
    return inherited ? inherited.html : null;
  }
  // ---------- Images that live on a book's own website (Pressbooks) ----------
  const IMAGE_NOTE = /^\[Image: ([\s\S]*)\]$/;
  const sameAlt = (a, b) => String(a || "").replace(/\s+/g, " ").trim() === String(b || "").replace(/\s+/g, " ").trim();
  // Older imports left "[Image: description]" where a picture was. Puts the pictures back, matching them in order.
  // known: [{ key, alt (null when it had none) }]
  function putImagesBack(html, known) {
    if (!known.length || !/<span\b/i.test(html)) return html;
    const doc = new DOMParser().parseFromString("<!DOCTYPE html><html><body><div id='x'>" + html + "</div></body></html>", "text/html");
    const root = doc.getElementById("x");
    let next = 0, changed = false;
    root.querySelectorAll("span").forEach((span) => {
      if (span.children.length) return;
      const t = span.textContent.trim();
      const m = t.match(IMAGE_NOTE);
      if (t && !m) return;
      const at = known.findIndex((im, i) => i >= next && sameAlt(im.alt, m ? m[1] : ""));
      if (at < 0) return;
      const img = doc.createElement("img");
      img.setAttribute("data-oer-img", known[at].key);
      if (known[at].alt !== null) img.setAttribute("alt", known[at].alt);
      span.replaceWith(img);
      next = at + 1;
      changed = true;
    });
    return changed ? root.innerHTML : html;
  }
  function imagesIn(html) {
    const doc = new DOMParser().parseFromString("<body>" + html + "</body>", "text/html");
    return [...doc.querySelectorAll("img[data-oer-img]")].map((im) => ({ key: im.getAttribute("data-oer-img"), alt: im.getAttribute("alt") }));
  }
  const EXT_BY_TYPE = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/svg+xml": "svg", "image/webp": "webp" };
  // Before an export: finds the images of the assigned Pressbooks chapters and saves copies in this browser. Where the
  // site doesn't allow copying, the image keeps its web address and exports show it from there.
  // modules: as for assembleCourseReader; an edited reading's text (editedHtml) gets its images back too.
  // Returns { notes, linked }: linked is how many images are shown from the book's website.
  async function bringInWebImages({ modules, sources, onProgress }) {
    const byContent = new Map(); // contentId → { title, ids, items }
    (modules || []).forEach((m) => (m.items || []).forEach((item) => {
      const src = item && item.type === "oer" && item.contentChapterId && (sources || []).find((x) => x.id === item.sourceId);
      if (!src || !src.contentId) return;
      if (!byContent.has(src.contentId)) byContent.set(src.contentId, { title: src.title, ids: new Set(), items: [] });
      byContent.get(src.contentId).ids.add(item.contentChapterId);
      byContent.get(src.contentId).items.push(item);
    }));
    const notes = [];
    let linked = 0;
    for (const [contentId, use] of byContent) {
      const record = await OerContentStore.get(contentId);
      if (!record || record.format !== "Pressbooks") continue;
      const images = { ...(record.images || {}) };
      let changed = false;
      const chapters = [];
      const lost = [];
      for (const c of record.chapters || []) {
        if (!use.ids.has(c.id) || c.imagesKept) { chapters.push(c); continue; }
        if (!/\[Image: |<span><\/span>/.test(c.html)) { chapters.push({ ...c, imagesKept: true }); changed = true; continue; }
        if (onProgress) onProgress("Finding the images in “" + c.title + "”…");
        const fresh = global.OerIngest ? await global.OerIngest.pressbooksChapterImages(c, images).catch(() => null) : null;
        if (fresh === null) { lost.push(c.title); chapters.push(c); continue; }
        chapters.push({ ...c, html: putImagesBack(c.html, imagesIn(fresh)), imagesKept: true });
        changed = true;
      }
      if (lost.length) notes.push("Couldn't reach " + use.title + " for the images in " + lost.map((t) => "“" + t + "”").join(", ") + "; their descriptions are there instead. Try the export again.");
      use.items.forEach((item) => {
        const c = typeof item.editedHtml === "string" && chapters.find((x) => x.id === item.contentChapterId);
        if (c) item.editedHtml = putImagesBack(item.editedHtml, imagesIn(c.html));
      });

      const wanted = [...new Set(chapters.filter((c) => use.ids.has(c.id)).flatMap((c) => imagesIn(c.html).map((x) => x.key)))].filter((k) => images[k] && images[k].url);
      const queue = wanted.filter((k) => !images[k].blob);
      const tries = {}; // by site: after two refusals with nothing copied, the rest are linked without asking
      let done = 0;
      const copyOne = async (key) => {
        const im = images[key];
        const site = new URL(im.url).host;
        const t = (tries[site] = tries[site] || { ok: 0, no: 0 });
        if (t.ok || t.no < 2) {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 20000);
          try {
            const res = await fetch(im.url, { credentials: "omit", signal: ctrl.signal });
            const blob = res.ok ? await res.blob() : null;
            const type = blob ? String(blob.type || "").split(";")[0] : "";
            if (!blob || !EXT_BY_TYPE[type]) throw new Error("not an image");
            images[key] = { ...im, type, name: im.name.replace(/\.[a-z0-9]{2,5}$/i, "") + "." + EXT_BY_TYPE[type], blob };
            t.ok += 1;
            changed = true;
          } catch (e) { t.no += 1; }
          finally { clearTimeout(timer); }
        }
        done += 1;
        if (onProgress) onProgress("Getting images from " + use.title + ": " + done + " of " + queue.length + "…");
      };
      const lanes = queue.slice();
      await Promise.all([0, 1, 2, 3].map(async () => { while (lanes.length) await copyOne(lanes.shift()); }));
      linked += wanted.filter((k) => !images[k].blob).length;
      if (changed) await OerContentStore.put(contentId, { ...record, chapters, images });
    }
    return { notes, linked };
  }

  // One Canvas page per module with the readings' text, from an assembled reader.
  // Returns { pages: { moduleNumber: html }, images: [{ path, blob }] }; image paths are relative to the page.
  function canvasReadingPages(book) {
    const pages = {};
    (book.pages || []).forEach((pg) => {
      const m = /^module-(\d+)$/.exec(pg.slug || "");
      if (!m) return;
      // Canvas shows the page title as the top heading, so the text starts at h2.
      pages[Number(m[1])] = String(pg.bodyHtml || "").replace(/^\s*<h1>[\s\S]*?<\/h1>/, "")
        .replace(/href='page:module-(\d+)(#[^']*)?'/g, (x, n, hash) => "href='module_" + Number(n) + "_readings.html" + (hash || "") + "'");
    });
    return { pages, images: book.images || [] };
  }

  // ---------- OpenStax: bring in the text of assigned sections ----------
  // Finds the book section a reading points at: by number ("2.1") first, then by title.
  function openStaxSectionForLabel(book, label) {
    const raw = String(label || "");
    const num = (raw.match(/(\d+\.\d+)/) || [])[1];
    if (num) {
      const hit = book.sections.find((x) => x.number === num);
      if (hit) return hit;
    }
    const norm = (t) => String(t || "").toLowerCase().replace(/^module\s*\d+\s*[:.\-–]\s*/, "").replace(/^\d+(\.\d+)*\s*/, "").replace(/[^a-z0-9]+/g, " ").trim();
    const n = norm(raw);
    if (!n) return null;
    return book.sections.find((x) => norm(x.title) === n) ||
      (n.length >= 8 ? book.sections.find((x) => { const t = norm(x.title); return t.length >= 8 && (t.includes(n) || n.includes(t)); }) : null) ||
      null;
  }
  // Downloads any assigned sections of one OpenStax source not yet in this browser and links the
  // readings to them. Works on a reader record and returns the new one (or null when the source
  // carries its own imported text). ownSources: the sources as stored, before attachments.
  async function pullOpenStaxText({ src, remix, ownSources, slug, onProgress }) {
    const own = (ownSources || []).find((x) => x.id === src.id);
    if (own && own.contentId) return null;
    if (!slug || !global.OpenStaxContent || !global.OerCoverage) return null;
    const C = OerRemixCore;
    const book = await global.OerCoverage.loadOpenStaxBook(slug);
    const items = Object.values(remix.remixPlan || {}).flat().filter((i) => i && i.type === "oer" && i.sourceId === src.id);
    const unmatched = [];
    const wanted = [];
    items.forEach((i) => {
      const sec = openStaxSectionForLabel(book, i.section);
      if (sec) { if (!wanted.some((w) => w.id === sec.id)) wanted.push(sec); }
      else if (String(i.section || "").trim()) unmatched.push(i.section);
    });
    if (!wanted.length) return { remix, book, added: 0, wanted: 0, already: 0, failed: [], unmatched };
    const existingId = remix.contentAttachments && remix.contentAttachments[src.id] && remix.contentAttachments[src.id].contentId;
    const existing = existingId ? await OerContentStore.get(existingId) : null;
    const have = new Set(((existing && existing.chapters) || []).map((c) => c.id));
    const missing = wanted.filter((x) => !have.has(x.id));
    const { record, failed } = missing.length
      ? await global.OpenStaxContent.importSections(book, missing, onProgress)
      : { record: { chapters: [], images: {} }, failed: [] };
    const chapters = [...((existing && existing.chapters) || []), ...record.chapters];
    const contentId = existingId || "osx_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    if (record.chapters.length || (existingId && !existing)) {
      await OerContentStore.put(contentId, { chapters, images: { ...((existing && existing.images) || {}), ...record.images }, format: "OpenStax", fileName: book.title });
    }
    if (!chapters.length) return { remix, book, added: 0, wanted: wanted.length, already: 0, failed, unmatched };
    const ids = new Set(chapters.map((c) => c.id));
    const plan = {};
    Object.keys(remix.remixPlan || {}).forEach((k) => {
      plan[k] = (remix.remixPlan[k] || []).map((i) => {
        if (!i || i.type !== "oer" || i.sourceId !== src.id) return i;
        if (i.contentChapterId && ids.has(i.contentChapterId)) return i;
        const sec = openStaxSectionForLabel(book, i.section);
        if (!sec || !ids.has(sec.id)) return i;
        return { ...i, contentChapterId: sec.id, changes: !i.changes || i.changes === C.DEFAULT_CHANGES ? C.INCLUDED_CHANGES : i.changes };
      });
    });
    const contentChapters = chapters.map((c) => ({ id: c.id, title: c.title, link: c.link, license: c.license }));
    return {
      remix: { ...remix, remixPlan: plan, contentAttachments: { ...(remix.contentAttachments || {}), [src.id]: { contentId, contentChapters } } },
      book, added: record.chapters.length, wanted: wanted.length, already: wanted.length - missing.length, failed, unmatched
    };
  }
  function openStaxSummary(res) {
    if (!res) return "";
    const bits = [];
    if (res.failed.length) bits.push("Couldn't load " + res.failed.join(", ") + " from " + res.book.title + "; linked instead.");
    if (res.unmatched.length) bits.push("No section of " + res.book.title + " matches " + res.unmatched.map((u) => "“" + u + "”").join(", ") + "; use a section number like “2.1” to include its text.");
    return bits.join(" ");
  }
  // Sources as a reader page sees them: course library + reader-only, with text brought in on the reader page attached.
  function readerSources(courseSources, remix) {
    return [...(courseSources || []).map((s) => ({ ...s, origin: "course" })), ...((remix && remix.sources) || []).map((s) => ({ ...s, origin: "reader" }))]
      .map((s) => (!s.contentId && remix && remix.contentAttachments && remix.contentAttachments[s.id] ? { ...s, ...remix.contentAttachments[s.id] } : s));
  }

  global.OerRemixPublish = {
    interactiveKinds, interactiveCallouts, pressbooksPartsPlan,
    pressbooksChapterSlug, pressbooksChapterLinks, bookBaseUrl, websiteReadingLink, loadEditHtml, canvasReadingPages, bringInWebImages,
    openStaxSectionForLabel, pullOpenStaxText, openStaxSummary, readerSources,
    OerContentStore, parseEpubFile, parseDocxFile, detectLicenseInText, sanitizeImportedChapter,
    assembleCourseReader, buildEpub, buildPressbooksWxr, buildWebsiteZip, defaultBookTitle,
    editKey, compareVersions, suggestChangesText, exportReaderBackup, importReaderBackup, htmlToText
  };
})(window);
