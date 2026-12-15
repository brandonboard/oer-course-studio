/*
 * OER Remix & Publish — import and publishing engine for remix.html. Plain JavaScript (no JSX).
 * Depends on JSZip, mammoth and assets/oer-remix-core.js. Exposes window.OerRemixPublish.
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
    bodyEl.querySelectorAll("script,style,link,meta,object,embed,form,input,button,select,textarea,noscript,nav[epub\\:type='toc']").forEach((el) => el.remove());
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
      const alt = img.getAttribute("alt") || "";
      [...img.attributes].forEach((a) => img.removeAttribute(a.name));
      if (key) {
        img.setAttribute("data-oer-img", key);
        img.setAttribute("alt", alt);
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

  const IMAGE_MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", svg: "image/svg+xml", webp: "image/webp" };

  async function parseEpubFile(file) {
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
          if (!portable) {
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
    const usedModules = modules.filter((m) => (m.items || []).some((i) => i.type === "oer"));

    for (const m of usedModules) {
      const slug = "module-" + pad2(m.moduleNumber);
      const parts = ["<h1>Module " + m.moduleNumber + ": " + esc(m.title) + "</h1>"];
      if (m.pacing) parts.push("<p class='pacing'>" + esc(m.pacing) + "</p>");
      for (const item of m.items) {
        if (item.type === "note") {
          if (!String(item.text || "").trim()) continue;
          parts.push("<aside class='instructor-note'><p class='note-label'><strong>Instructor note</strong></p><p>" + esc(item.text.trim()).replace(/\n/g, "<br/>") + "</p></aside>");
          continue;
        }
        const label = item.section || item.title;
        const att = OerRemixCore.buildTaslAttribution(item);
        let body = "";
        const src = (sources || []).find((s) => s.id === item.sourceId);
        if (item.contentChapterId && src && src.contentId) {
          const record = await loadRecord(src.contentId);
          const chapter = record && (record.chapters || []).find((c) => c.id === item.contentChapterId);
          if (chapter) {
            const sourceHtml = typeof item.editedHtml === "string" ? item.editedHtml : chapter.html;
            const text = stripRepeatedTitle(await packageImages(sourceHtml, record, label), [label, chapter.title]);
            body = "<div class='reading-text'>" + demoteHeadings(text, 2) + "</div>";
          } else {
            warnings.push("The text of “" + label + "” isn't available in this browser (it was imported on another device or the browser data was cleared). It's linked instead. Re-import the file to include it.");
          }
        }
        if (!body) {
          body = item.url
            ? "<p class='read-online'><strong>Read online:</strong> <a href='" + esc(item.url) + "'>" + esc(item.url) + "</a></p>"
            : "<p class='read-online'><em>See the original source for this reading.</em></p>";
        }
        parts.push(
          "<section class='reading'><h2>" + esc(label) + "</h2>" +
          "<p class='reading-source'>From <cite>" + esc(item.title) + "</cite>" + (item.author ? " by " + esc(item.author) : "") + "</p>" +
          (item.instructions ? "<p class='instructions'><strong>Reading instructions:</strong> " + esc(item.instructions) + "</p>" : "") +
          body +
          "<p class='attribution'><small>" + esc(att.text) +
          (att.licenseUrl ? " <a href='" + esc(att.licenseUrl) + "'>License terms</a>." : "") +
          (item.adapted && typeof item.editedHtml === "string"
            ? (OerRemixCore.adaptationRule(item.license).resultLicense
              ? " This adapted version is licensed under " + esc(OerRemixCore.adaptationRule(item.license).resultLicense) + "."
              : "")
            : "") +
          "</small></p></section>"
        );
      }
      pages.push({ slug, kind: "chapter", title: "Module " + m.moduleNumber + ": " + m.title, bodyHtml: parts.join("\n") });
      contentsItems.push("<li><a href='page:" + slug + "'>Module " + m.moduleNumber + ": " + esc(m.title) + "</a></li>");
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
      OerRemixCore.attributionListHtml(usedModules.map((m) => ({ moduleNumber: m.moduleNumber, title: m.title, items: m.items })), "h2") +
      "\n<p>" + notesStatement + "</p>";
    pages.push({ slug: "attributions", kind: "back", title: "Attributions", bodyHtml: attributionHtml });

    return { title, pages, images: imageFiles, warnings: [...new Set(warnings)], compiler: settings.compiler || "", notesStatement };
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

  const linkPages = (html, toHref) => html.replace(/href='page:([a-z0-9-]+)'/g, (m, slug) => "href='" + toHref(slug) + "'");

  // HTML → well-formed XHTML (EPUB 2 content documents must be XML).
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

  // EPUB 2.0.1 (also opens in EPUB 3 readers). Layout matches what Pressbooks' EPUB importer
  // reads: META-INF/container.xml → OEBPS/content.opf, a <title> in every page, and JPG/PNG/GIF
  // images referenced relative to the page.
  async function buildEpub(book) {
    const zip = new JSZip();
    const x = (v) => OerRemixCore.escapeHtml(v);
    zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
    zip.file("META-INF/container.xml",
      "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<container version=\"1.0\" xmlns=\"urn:oasis:names:tc:opendocument:xmlns:container\">\n" +
      "  <rootfiles><rootfile full-path=\"OEBPS/content.opf\" media-type=\"application/oebps-package+xml\"/></rootfiles>\n</container>\n");
    zip.file("OEBPS/styles.css", READER_CSS);

    book.pages.forEach((pg) => {
      const body = toXhtmlFragment(linkPages(pg.bodyHtml, (slug) => slug + ".xhtml"));
      zip.file("OEBPS/" + pg.slug + ".xhtml",
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n" +
        "<!DOCTYPE html PUBLIC \"-//W3C//DTD XHTML 1.1//EN\" \"http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd\">\n" +
        "<html xmlns=\"http://www.w3.org/1999/xhtml\" xml:lang=\"en\">\n<head>\n<title>" + x(pg.title) + "</title>\n" +
        "<link rel=\"stylesheet\" type=\"text/css\" href=\"styles.css\"/>\n</head>\n<body>\n" + body + "\n</body>\n</html>\n");
    });
    book.images.forEach((im) => zip.file("OEBPS/" + im.path, im.blob));

    const uid = "urn:uuid:" + makeUuid();
    const mediaType = (p) => ({ png: "image/png", jpg: "image/jpeg", gif: "image/gif" })[p.split(".").pop()];
    const manifest = [
      "<item id=\"ncx\" href=\"toc.ncx\" media-type=\"application/x-dtbncx+xml\"/>",
      "<item id=\"css\" href=\"styles.css\" media-type=\"text/css\"/>"
    ]
      .concat(book.pages.map((pg, i) => "<item id=\"p" + (i + 1) + "\" href=\"" + pg.slug + ".xhtml\" media-type=\"application/xhtml+xml\"/>"))
      .concat(book.images.map((im, i) => "<item id=\"img" + (i + 1) + "\" href=\"" + im.path + "\" media-type=\"" + mediaType(im.path) + "\"/>"));
    const spine = book.pages.map((pg, i) => "<itemref idref=\"p" + (i + 1) + "\"/>");
    zip.file("OEBPS/content.opf",
      "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n" +
      "<package xmlns=\"http://www.idpf.org/2007/opf\" version=\"2.0\" unique-identifier=\"bookid\">\n" +
      "  <metadata xmlns:dc=\"http://purl.org/dc/elements/1.1/\" xmlns:opf=\"http://www.idpf.org/2007/opf\">\n" +
      "    <dc:title>" + x(book.title) + "</dc:title>\n" +
      (book.compiler ? "    <dc:creator opf:role=\"edt\">" + x(book.compiler) + "</dc:creator>\n" : "") +
      "    <dc:language>en</dc:language>\n" +
      "    <dc:identifier id=\"bookid\">" + uid + "</dc:identifier>\n" +
      "    <dc:date>" + new Date().toISOString().slice(0, 10) + "</dc:date>\n" +
      "    <dc:rights>A collection of openly licensed readings; each keeps its own license (see Attributions).</dc:rights>\n" +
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
    for (const src of remix.sources || []) {
      if (!src.contentId || contents[src.contentId]) continue;
      const rec = await OerContentStore.get(src.contentId);
      if (!rec) continue;
      const images = {};
      for (const [key, im] of Object.entries(rec.images || {})) {
        if (im.blob) images[key] = { name: im.name, type: im.type, b64: await blobToBase64(im.blob) };
      }
      contents[src.contentId] = { chapters: rec.chapters, images, fileName: rec.fileName, format: rec.format };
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
      for (const [key, im] of Object.entries(rec.images || {})) images[key] = { name: im.name, type: im.type, blob: base64ToBlob(im.b64, im.type) };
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

  global.OerRemixPublish = {
    OerContentStore, parseEpubFile, parseDocxFile, detectLicenseInText, sanitizeImportedChapter,
    assembleCourseReader, buildEpub, buildWebsiteZip, defaultBookTitle,
    editKey, compareVersions, suggestChangesText, exportReaderBackup, importReaderBackup, htmlToText
  };
})(window);
