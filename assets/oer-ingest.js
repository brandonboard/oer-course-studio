// Getting the text of an open textbook into the app so its coverage can be checked.
//
// Browsers only let a web page read another site when that site allows it, so:
//  - OpenStax links: recognized; section data ships with the app (assets/openstax/).
//  - Pressbooks links: read live through Pressbooks' public REST API (WordPress allows
//    reads from any site by default). Some hosts switch that off; then we say so.
//  - Anything else (LibreTexts, publisher sites, Canvas, Google Drive…): the app can't
//    read it, and asks for the book as a PDF, EPUB or Word file instead.
// Imported text is stored in IndexedDB in the same format Remix & Publish uses, so a
// book added here can also be used to build the course reader.
// Depends on lazy-libs.js (loads pdf.js on first use), oer-remix-publish.js and oer-coverage.js.
(function (global) {
  "use strict";
  const P = () => global.OerRemixPublish;

  const newId = () => "oer_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  async function fetchJson(url, timeoutMs = 15000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal, credentials: "omit" });
      if (!res.ok) return { ok: false, status: res.status };
      return { ok: true, data: await res.json(), headers: res.headers };
    } catch (err) {
      return { ok: false, error: err };
    } finally {
      clearTimeout(timer);
    }
  }

  const HINTS = [
    { re: /libretexts\.org/i, text: "LibreTexts pages can't be read from another site. On the book's page, use Downloads → Full PDF (or the print PDF), then upload that file here." },
    { re: /open\.umn\.edu\/opentextbooks/i, text: "The Open Textbook Library lists download formats on each book's page. Download the PDF or EPUB and upload it here." },
    { re: /oercommons\.org/i, text: "OER Commons pages point to the resource elsewhere. Open the resource itself; if it's a Pressbooks book, paste that link, otherwise download a PDF, EPUB or Word copy and upload it." },
    { re: /docs\.google\.com|drive\.google\.com|instructure\.com|canvas|d2l|blackboard|moodle/i, text: "Files inside Google Drive or an LMS need a sign-in the app can't use. Download the file and upload it here." }
  ];

  function hintFor(url) {
    const h = HINTS.find((x) => x.re.test(url));
    return h ? h.text : "This site doesn't allow other sites to read its pages, which is the browser's rule, not something the app can get around. Download the book as a PDF, EPUB or Word file and upload it here to check coverage.";
  }

  // Candidate Pressbooks book roots for a URL: https://host/book/chapter/x → https://host/book, https://host
  function pressbooksBases(url) {
    let u;
    try { u = new URL(url); } catch (_) { return []; }
    if (!/^https?:$/.test(u.protocol)) return [];
    const segs = u.pathname.split("/").filter(Boolean);
    const out = [];
    const reserved = new Set(["chapter", "part", "front-matter", "back-matter", "wp-json", "glossary", "open"]);
    if (segs[0] && !reserved.has(segs[0])) out.push(u.origin + "/" + segs[0]);
    out.push(u.origin);
    return out;
  }

  // Looks at a pasted link and says what the app can do with it.
  async function analyzeLink(rawUrl) {
    const url = String(rawUrl || "").trim();
    if (!/^https?:\/\//i.test(url)) return { kind: "invalid", message: "Paste a full link starting with https://" };

    const cov = global.OerCoverage;
    if (cov) {
      await cov.openStaxIndexReady;
      const slug = cov.openStaxSlugFromUrl(url);
      if (slug) {
        const book = cov.BUNDLED_OPENSTAX[slug];
        if (book) return { kind: "openstax", slug, title: "OpenStax " + book.title, license: book.license, sections: book.sections, url: "https://openstax.org/details/books/" + slug };
        return { kind: "unreadable", message: "This OpenStax book isn't in the app's book data yet. " + hintFor("") };
      }
    }

    if (/\.(pdf|epub|docx)(\?|#|$)/i.test(url)) {
      return { kind: "file-link", message: "This is a link to a file. Download it, then upload it here so the app can read it." };
    }

    for (const base of pressbooksBases(url)) {
      const toc = await fetchJson(base + "/wp-json/pressbooks/v2/toc", 12000);
      if (toc.ok && toc.data && Array.isArray(toc.data.parts)) {
        const meta = await fetchJson(base + "/wp-json/pressbooks/v2/metadata", 12000);
        const m = meta.ok ? meta.data : {};
        const chapters = toc.data.parts.flatMap((p) => p.chapters || []).filter((c) => c.has_post_content !== false);
        const licenseText = [m.license && (m.license.url || m.license["@id"]), m.license && m.license.name, typeof m.license === "string" ? m.license : ""].filter(Boolean).join(" ");
        const authors = Array.isArray(m.author) ? m.author.map((a) => a.name).filter(Boolean).join(", ") : (m.author && m.author.name) || "";
        return {
          kind: "pressbooks",
          base,
          url: base + "/",
          title: m.name || chapters[0]?.title || "Pressbooks book",
          author: authors,
          license: (P() && P().detectLicenseInText(licenseText)) || "",
          chapterCount: chapters.length,
          toc: toc.data
        };
      }
      if (toc.ok === false && toc.status === 404) continue;
    }
    return { kind: "unreadable", message: hintFor(url) };
  }

  // Pulls learning objectives, headings and key terms out of chapter HTML. Works on raw
  // Pressbooks HTML (class names present) and on already-sanitized EPUB/Word HTML.
  function enrichFromHtml(html) {
    const doc = new DOMParser().parseFromString("<body>" + (html || "") + "</body>", "text/html");
    const clean = (t) => String(t || "").replace(/\s+/g, " ").trim();
    const objectives = [];
    doc.querySelectorAll("[class*='learning-objectives'] li, [class*='learning-outcomes'] li").forEach((li) => objectives.push(clean(li.textContent)));
    if (!objectives.length) {
      doc.querySelectorAll("h1,h2,h3,h4,h5,h6,p,strong,header").forEach((el) => {
        if (objectives.length || !/learning (objectives|outcomes)|by the end of this (chapter|section)|you will be able to/i.test(el.textContent)) return;
        let n = (el.tagName === "STRONG" ? el.closest("p") || el : el).nextElementSibling;
        for (let k = 0; n && k < 3; k++, n = n.nextElementSibling) {
          if (/^(UL|OL)$/.test(n.tagName)) { n.querySelectorAll("li").forEach((li) => objectives.push(clean(li.textContent))); break; }
        }
      });
    }
    const headings = [...doc.querySelectorAll("h2,h3,h4")].map((h) => clean(h.textContent)).filter((t) => t && t.length < 120 && !/learning (objectives|outcomes)|key (terms|takeaways)|exercises|review questions/i.test(t));
    const terms = new Set();
    doc.querySelectorAll(".glossary-term, a.glossary-term, dfn, [class*='key-term']").forEach((el) => { const t = clean(el.textContent); if (t.length > 2 && t.length < 60) terms.add(t); });
    if (terms.size < 3) {
      doc.querySelectorAll("strong, b").forEach((el) => {
        const t = clean(el.textContent);
        if (terms.size < 30 && t.length > 2 && t.length < 40 && t.split(" ").length <= 4 && !/[:.]$/.test(t)) terms.add(t);
      });
    }
    return { objectives: objectives.filter(Boolean).slice(0, 20), headings: headings.slice(0, 30), terms: [...terms].slice(0, 60) };
  }

  // ---------- Images in Pressbooks chapters ----------
  // The chapter keeps a placeholder for each image, and the record keeps its web address:
  // images = { key: { name, type, url } }. The pictures themselves are fetched only for readings that are
  // exported (oer-remix-publish.js, bringInWebImages): a book can have thousands.
  function webImageKeeper(images, base) {
    return (src) => {
      let url = "";
      try { url = new URL(src, base).href.replace(/^http:/, "https:"); } catch (e) { return null; }
      if (!/^https:/.test(url)) return null;
      let h = 5381;
      for (let i = 0; i < url.length; i++) h = ((h * 33) ^ url.charCodeAt(i)) >>> 0;
      const key = "pbimg_" + h.toString(36) + "_" + url.length;
      images[key] = { name: decodeURIComponentSafe(url.split(/[?#]/)[0].split("/").pop()) || "image", type: "", url };
      return key;
    };
  }
  function decodeURIComponentSafe(t) { try { return decodeURIComponent(t); } catch (e) { return t; } }
  function chapterBody(raw) {
    const body = new DOMParser().parseFromString("<body>" + raw + "</body>", "text/html").body;
    // Images a site loads as you scroll keep their address in data-src.
    body.querySelectorAll("img[data-src]").forEach((img) => { if (!/^https?:/i.test(img.getAttribute("src") || "")) img.setAttribute("src", img.getAttribute("data-src")); });
    return body;
  }
  // For chapters imported before images were kept: reads the chapter again and returns its cleaned HTML, used only
  // to learn which images go where (the saved text isn't replaced). Adds the addresses to `images`.
  async function pressbooksChapterImages(chapter, images) {
    const link = String(chapter.link || "");
    const at = link.search(/\/(chapter|front-matter|back-matter)\//);
    const id = String(chapter.id || "").replace(/^pb/, "");
    if (at < 0 || !/^\d+$/.test(id)) return null;
    const r = await fetchJson(link.slice(0, at) + "/wp-json/pressbooks/v2/chapters/" + id + "?_fields=id,content", 20000);
    const raw = r.ok && r.data && r.data.content && r.data.content.rendered;
    if (typeof raw !== "string") return null;
    return P().sanitizeImportedChapter(chapterBody(raw), webImageKeeper(images, link));
  }

  async function importPressbooks(info, onProgress) {
    const images = {};
    // Each chapter with its part's title, so repeated chapter titles ("Introduction" in every part) can be told apart.
    const order = info.toc.parts.flatMap((p) => (p.chapters || []).map((c) => ({ ...c, partTitle: P().htmlToText(p.title || "").trim() }))).filter((c) => c.has_post_content !== false);
    const titleOf = (t, c) => P().htmlToText((c && c.title && c.title.rendered) || t.title || "").trim();
    const titleCount = new Map();
    order.forEach((t) => { const k = titleOf(t, null).toLowerCase(); titleCount.set(k, (titleCount.get(k) || 0) + 1); });
    const byId = new Map();
    for (let page = 1; page <= 20; page++) {
      if (onProgress) onProgress("Reading chapters " + ((page - 1) * 100 + 1) + "+ from Pressbooks…", Math.min(90, page * 15));
      const r = await fetchJson(info.base + "/wp-json/pressbooks/v2/chapters?per_page=100&page=" + page + "&_fields=id,title,content,link,meta", 30000);
      if (!r.ok || !Array.isArray(r.data) || !r.data.length) break;
      r.data.forEach((c) => byId.set(c.id, c));
      if (r.data.length < 100) break;
    }
    if (!byId.size) throw new Error("Pressbooks listed the chapters but didn't return their text (the book may limit access).");

    // The book's glossary, matched to the chapters that use each term.
    const glossary = [];
    for (let page = 1; page <= 10; page++) {
      const g = await fetchJson(info.base + "/wp-json/pressbooks/v2/glossary?per_page=100&page=" + page + "&_fields=title,content", 15000);
      if (!g.ok || !Array.isArray(g.data) || !g.data.length) break;
      g.data.forEach((x) => {
        const term = P().htmlToText(x.title?.rendered || "").trim();
        const meaning = P().htmlToText(x.content?.rendered || "").trim();
        if (term && meaning && meaning.length < 320) glossary.push([term, meaning]);
      });
      if (g.data.length < 100) break;
    }

    const chapters = [];
    order.forEach((t, i) => {
      const c = byId.get(t.id);
      if (!c) return;
      const raw = c.content?.rendered || "";
      const enrich = enrichFromHtml(raw);
      const body = chapterBody(raw);
      const html = P().sanitizeImportedChapter(body, webImageKeeper(images, c.link || info.base + "/"));
      const text = body.textContent.replace(/\s+/g, " ").trim();
      const lower = text.toLowerCase();
      chapters.push({
        id: "pb" + c.id,
        title: (() => {
          const own = titleOf(t, c) || "Chapter " + (i + 1);
          // "Introduction" → "Water and Electrolytes: Introduction" when the book has several.
          return (titleCount.get(titleOf(t, null).toLowerCase()) || 0) > 1 && t.partTitle ? t.partTitle + ": " + own : own;
        })(),
        link: c.link || t.link || "",
        part: t.partTitle || "", // the Pressbooks part it belongs to, so a whole part can be assigned
        // Pressbooks chapters can carry their own license (pb_section_license).
        license: (window.OerRemixCore && OerRemixCore.licenseFromPressbooksSlug(c.meta && c.meta.pb_section_license)) || "",
        html,
        imagesKept: true,
        text,
        ...enrich,
        glossary: glossary.filter(([term]) => lower.includes(term.toLowerCase())).slice(0, 40)
      });
    });
    return { format: "Pressbooks", title: info.title, author: info.author, license: info.license, chapters, images };
  }

  // PDF: sections come from the PDF's bookmarks (outline). Without bookmarks the book is
  // split into 5-page chunks, and the app says the check is less precise.
  async function parsePdfFile(file, onProgress) {
    await global.needLib("pdfjs");
    const pdfjs = global.pdfjsLib;
    if (!pdfjs) throw new Error("The PDF reader didn't load.");
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const n = Math.min(pdf.numPages, 1500);
    const pages = [];
    for (let i = 1; i <= n; i++) {
      if (onProgress && (i % 10 === 1 || i === n)) onProgress("Reading page " + i + " of " + n + "…", Math.round((i / n) * 80));
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();
      let line = "", lines = [];
      tc.items.forEach((it) => { line += it.str; if (it.hasEOL) { lines.push(line); line = ""; } else line += " "; });
      if (line.trim()) lines.push(line);
      pages.push(lines.map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean));
    }

    const flat = [];
    const outline = await pdf.getOutline().catch(() => null);
    const walk = async (items, depth) => {
      for (const it of items || []) {
        if (depth <= 2) {
          try {
            let dest = it.dest;
            if (typeof dest === "string") dest = await pdf.getDestination(dest);
            if (Array.isArray(dest) && dest[0]) {
              const idx = typeof dest[0] === "number" ? dest[0] : await pdf.getPageIndex(dest[0]);
              if (idx >= 0 && idx < n) flat.push({ title: String(it.title || "").trim(), page: idx, depth });
            }
          } catch (_) { /* skip bookmarks that don't point at a page */ }
          await walk(it.items, depth + 1);
        }
      }
    };
    if (outline && outline.length) await walk(outline, 1);
    flat.sort((a, b) => a.page - b.page || a.depth - b.depth);

    const toHtml = (lines) => lines.map((l) => "<p>" + l.replace(/&/g, "&amp;").replace(/</g, "&lt;") + "</p>").join("");
    const chapters = [];
    const hasOutline = flat.length >= 3;
    if (hasOutline) {
      flat.forEach((b, i) => {
        const end = i + 1 < flat.length ? Math.max(b.page + 1, flat[i + 1].page) : n;
        const lines = pages.slice(b.page, end).flat();
        if (!lines.length) return;
        chapters.push({ id: "pdf" + (i + 1), title: b.title || "Section " + (i + 1), html: toHtml(lines), text: lines.join(" "), headings: [], objectives: [], terms: [], pages: [b.page + 1, end] });
      });
    } else {
      for (let start = 0; start < n; start += 5) {
        const lines = pages.slice(start, start + 5).flat();
        if (!lines.length) continue;
        const end = Math.min(n, start + 5);
        chapters.push({ id: "pdf" + (start + 1), title: "Pages " + (start + 1) + "–" + end, html: toHtml(lines), text: lines.join(" "), headings: [], objectives: [], terms: [], pages: [start + 1, end] });
      }
    }
    // Learning objectives that follow a "Learning Objectives" line in the text.
    chapters.forEach((c) => {
      const m = c.text.match(/(?:learning objectives|by the end of this section,? you will be able to:?)(.{20,900}?)(?=\s[A-Z][a-z]+\s[A-Z]|$)/i);
      if (m) c.objectives = m[1].split(/\s*[•▪●]\s*|\s\d\.\s/).map((x) => x.trim()).filter((x) => x.length > 15 && x.length < 200).slice(0, 10);
    });
    const info = await pdf.getMetadata().catch(() => ({}));
    const firstText = pages.slice(0, 12).flat().join(" ") + " " + pages.slice(-6).flat().join(" ");
    return {
      format: "PDF",
      hasOutline,
      title: (info?.info?.Title || "").trim() || file.name.replace(/\.pdf$/i, ""),
      author: (info?.info?.Author || "").trim(),
      license: P().detectLicenseInText(firstText),
      chapters,
      images: {}
    };
  }

  async function parseFile(file, onProgress) {
    const name = file.name.toLowerCase();
    let parsed;
    if (name.endsWith(".pdf")) parsed = await parsePdfFile(file, onProgress);
    else if (name.endsWith(".epub")) { if (onProgress) onProgress("Reading the EPUB…", 40); parsed = await P().parseEpubFile(file); }
    else if (name.endsWith(".docx")) { if (onProgress) onProgress("Reading the Word file…", 40); parsed = await P().parseDocxFile(file); }
    else throw new Error("Upload a PDF, EPUB or Word (.docx) file.");
    if (parsed.format !== "PDF") parsed.chapters = parsed.chapters.map((c) => ({ ...enrichFromHtml(c.html), ...c }));
    return parsed;
  }

  // Saves imported text and returns a source record for the course's OER Library.
  async function saveAsSource(parsed, { url = "", fileName = "" } = {}) {
    if (!parsed.chapters.length) throw new Error("No readable text was found.");
    const id = newId();
    await P().OerContentStore.put(id, {
      chapters: parsed.chapters,
      images: parsed.images || {},
      fileName,
      format: parsed.format,
      hasOutline: parsed.hasOutline !== false
    });
    return {
      id,
      title: parsed.title,
      author: parsed.author || "",
      url: url || "",
      license: parsed.license || "",
      chapters: parsed.chapters.map((c) => c.title).join("; "),
      contentChapters: parsed.chapters.map((c) => ({ id: c.id, title: c.title, ...(c.link ? { link: c.link } : {}), ...(c.license ? { license: c.license } : {}), ...(c.part ? { part: c.part } : {}) })),
      contentId: id,
      importedFrom: parsed.format === "Pressbooks" ? "Pressbooks: " + url : parsed.format + " file: " + fileName,
      textSource: parsed.format === "Pressbooks" ? "pressbooks" : parsed.format === "PDF" && !parsed.hasOutline ? "pdf-pages" : "file"
    };
  }

  global.OerIngest = { analyzeLink, importPressbooks, parseFile, saveAsSource, enrichFromHtml, pressbooksChapterImages };
})(window);
