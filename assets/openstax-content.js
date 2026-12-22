// Brings OpenStax section text into the course reader.
// OpenStax publishes each book's source (CNXML) in public GitHub repositories
// (github.com/openstax/osbooks-*), which browsers can fetch from
// raw.githubusercontent.com. This converts CNXML to the same clean HTML the
// reader uses for imported EPUB/DOCX/Pressbooks chapters, so editing, adapting
// and every export work the same way. OpenStax books are openly licensed
// (most CC BY 4.0); attribution is added by the reader's TASL statements.
(function (global) {
  const RAW = "https://raw.githubusercontent.com/openstax/";
  const MATHML_NS = "http://www.w3.org/1998/Math/MathML";

  // End-of-section practice and summaries: left out of the reading text.
  const SKIP_SECTION = /section-exercises|review-questions|critical-thinking|free-response|multiple-choice|chapter-review|key-concepts|key-equations|section-summary|summary|references|bring-together|homework|practice-test|formula-review/i;
  const SKIP_NOTE = /os-teacher/i;

  const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const escAttr = (t) => esc(t).replace(/"/g, "&quot;");

  function rawUrl(repo, path) {
    return RAW + repo + "/main/" + path.replace(/^\/+/, "");
  }

  // Converts one CNXML document. Returns { html, text, images: [{ key, url, alt }] }.
  function cnxmlToHtml(xmlText, { repo, moduleId }) {
    const doc = new DOMParser().parseFromString(xmlText, "application/xml");
    if (doc.getElementsByTagName("parsererror").length) throw new Error("Couldn't read the OpenStax source for " + moduleId + ".");
    const content = doc.getElementsByTagName("content")[0];
    if (!content) return { html: "", text: "", images: [] };
    const images = [];
    const imageKeyFor = (src) => {
      const path = "modules/" + moduleId + "/" + src;
      const norm = path.split("/").reduce((acc, part) => {
        if (part === "..") acc.pop();
        else if (part !== "." && part) acc.push(part);
        return acc;
      }, []).join("/");
      const key = "osx:" + repo + "/" + norm;
      if (!images.some((i) => i.key === key)) images.push({ key, url: rawUrl(repo, norm), alt: "" });
      return key;
    };

    const name = (el) => el.localName;
    const cls = (el) => el.getAttribute && (el.getAttribute("class") || "");
    const kids = (el, level) => Array.from(el.childNodes).map((n) => conv(n, level)).join("");
    const titleOf = (el) => {
      const t = Array.from(el.children).find((c) => name(c) === "title");
      return t ? kids(t, 0) : "";
    };
    const withoutTitle = (el, level) =>
      Array.from(el.childNodes).filter((c) => !(c.nodeType === 1 && (name(c) === "title" || name(c) === "label"))).map((c) => conv(c, level)).join("");

    function mathml(el) {
      const s = new XMLSerializer().serializeToString(el);
      return s
        .replace(/<(\/?)m:/g, "<$1")
        .replace(/\sxmlns:m="[^"]*"/g, "")
        .replace(/^<math\b(?![^>]*\sxmlns=)/, '<math xmlns="' + MATHML_NS + '"');
    }

    function conv(node, level) {
      if (node.nodeType === 3) return esc(node.nodeValue);
      if (node.nodeType !== 1) return "";
      const el = node;
      if (el.namespaceURI === MATHML_NS) return name(el) === "math" ? mathml(el) : "";
      const c = cls(el);
      switch (name(el)) {
        case "metadata":
        case "glossary": // key terms come from the catalog's glossary instead
        case "solution":
        case "commentary":
        case "label":
          return "";
        case "title":
          return ""; // rendered by its parent
        case "section": {
          if (SKIP_SECTION.test(c)) return "";
          const lvl = Math.min(6, level + 1);
          const t = titleOf(el);
          return "<section>" + (t ? "<h" + lvl + ">" + t + "</h" + lvl + ">" : "") + withoutTitle(el, lvl) + "</section>";
        }
        case "para": {
          const t = titleOf(el);
          return (t ? "<h" + Math.min(6, level + 1) + ">" + t + "</h" + Math.min(6, level + 1) + ">" : "") + "<p>" + withoutTitle(el, level) + "</p>";
        }
        case "emphasis": {
          const effect = el.getAttribute("effect") || "bold";
          const tag = effect === "italics" ? "em" : effect === "underline" ? "u" : effect === "bold" ? "strong" : "span";
          return "<" + tag + ">" + kids(el, level) + "</" + tag + ">";
        }
        case "term":
          return "<strong class=\"term\">" + kids(el, level) + "</strong>";
        case "list": {
          const ordered = el.getAttribute("list-type") === "enumerated";
          const style = el.getAttribute("number-style") || "";
          const type = /lower-alpha/.test(style) ? ' type="a"' : /upper-alpha/.test(style) ? ' type="A"' : /lower-roman/.test(style) ? ' type="i"' : "";
          const t = titleOf(el);
          return (t ? "<h" + Math.min(6, level + 1) + ">" + t + "</h" + Math.min(6, level + 1) + ">" : "") + (ordered ? "<ol" + type + ">" : "<ul>") + withoutTitle(el, level) + (ordered ? "</ol>" : "</ul>");
        }
        case "item":
          return "<li>" + kids(el, level) + "</li>";
        case "figure": {
          const caption = Array.from(el.children).find((x) => name(x) === "caption");
          const t = titleOf(el);
          const inner = Array.from(el.childNodes).filter((x) => !(x.nodeType === 1 && ["caption", "title", "label"].includes(name(x)))).map((x) => conv(x, level)).join("");
          const cap = [t ? "<strong>" + t + "</strong>" : "", caption ? kids(caption, level) : ""].filter(Boolean).join(" ");
          return "<figure>" + inner + (cap ? "<figcaption>" + cap + "</figcaption>" : "") + "</figure>";
        }
        case "subfigure":
          return kids(el, level);
        case "media": {
          const alt = el.getAttribute("alt") || "";
          const img = Array.from(el.children).find((x) => name(x) === "image" && /^(web|default)?$/.test((x.getAttribute("for") || "").replace("online", "web"))) ||
            Array.from(el.children).find((x) => name(x) === "image");
          if (img && img.getAttribute("src")) {
            const key = imageKeyFor(img.getAttribute("src"));
            const entry = images.find((i) => i.key === key);
            if (entry && !entry.alt) entry.alt = alt;
            return '<img data-oer-img="' + escAttr(key) + '"' + (el.hasAttribute("alt") ? ' alt="' + escAttr(alt) + '"' : "") + "/>";
          }
          const frame = Array.from(el.children).find((x) => name(x) === "iframe");
          if (frame && frame.getAttribute("src")) {
            return '<p class="interactive"><a href="' + escAttr(frame.getAttribute("src")) + '">Open the interactive: ' + esc(alt || "online activity") + "</a></p>";
          }
          return alt ? "<p>[" + esc(alt) + "]</p>" : "";
        }
        case "image":
          return "";
        case "table": {
          if (/unnumbered/.test(c) && !el.getElementsByTagName("tgroup").length) return "";
          const t = titleOf(el);
          const summary = el.getAttribute("summary") || "";
          const caption = Array.from(el.children).find((x) => name(x) === "caption");
          const capText = [t, caption ? kids(caption, level) : ""].filter(Boolean).join(" ");
          let out = "<table>" + (capText ? "<caption>" + capText + "</caption>" : summary ? '<caption class="visually-hidden">' + esc(summary) + "</caption>" : "");
          Array.from(el.getElementsByTagName("tgroup")).forEach((tg) => {
            Array.from(tg.children).forEach((part) => {
              const pn = name(part);
              if (pn !== "thead" && pn !== "tbody" && pn !== "tfoot") return;
              const cellTag = pn === "thead" ? "th" : "td";
              out += "<" + pn + ">" + Array.from(part.children).filter((r) => name(r) === "row").map((r) =>
                "<tr>" + Array.from(r.children).filter((e) => name(e) === "entry").map((e) => "<" + cellTag + ">" + kids(e, level) + "</" + cellTag + ">").join("") + "</tr>"
              ).join("") + "</" + pn + ">";
            });
          });
          return out + "</table>";
        }
        case "note": {
          if (SKIP_NOTE.test(c)) return "";
          const t = titleOf(el);
          return '<aside class="note">' + (t ? "<h" + Math.min(6, level + 1) + ">" + t + "</h" + Math.min(6, level + 1) + ">" : "") + withoutTitle(el, level) + "</aside>";
        }
        case "example": {
          const t = titleOf(el);
          // Worked examples keep their solutions.
          const inner = Array.from(el.childNodes).filter((x) => !(x.nodeType === 1 && ["title", "label"].includes(name(x)))).map((x) => {
            if (x.nodeType === 1 && name(x) === "exercise") {
              return Array.from(x.children).map((p) => (["problem", "solution"].includes(name(p)) ? "<div class=\"" + name(p) + "\">" + (name(p) === "solution" ? "<h" + Math.min(6, level + 2) + ">Solution</h" + Math.min(6, level + 2) + ">" : "") + kids(p, level) + "</div>" : "")).join("");
            }
            return conv(x, level);
          }).join("");
          return '<div class="example">' + "<h" + Math.min(6, level + 1) + ">" + (t || "Example") + "</h" + Math.min(6, level + 1) + ">" + inner + "</div>";
        }
        case "exercise": {
          if (SKIP_SECTION.test(c)) return "";
          const t = titleOf(el);
          return '<div class="exercise">' + (t ? "<h" + Math.min(6, level + 1) + ">" + t + "</h" + Math.min(6, level + 1) + ">" : "") + withoutTitle(el, level) + "</div>";
        }
        case "problem":
          return '<div class="problem">' + kids(el, level) + "</div>";
        case "equation":
          return '<div class="equation">' + withoutTitle(el, level) + "</div>";
        case "newline": {
          const n = Math.max(1, parseInt(el.getAttribute("count") || "1", 10) || 1);
          return "<br/>".repeat(n);
        }
        case "space":
          return " ";
        case "sub":
        case "sup":
        case "cite":
          return "<" + name(el) + ">" + kids(el, level) + "</" + name(el) + ">";
        case "code":
          return el.getAttribute("display") === "block" ? "<pre><code>" + kids(el, level) + "</code></pre>" : "<code>" + kids(el, level) + "</code>";
        case "preformat":
          return "<pre>" + kids(el, level) + "</pre>";
        case "quote":
          return el.getAttribute("display") === "block" ? "<blockquote>" + kids(el, level) + "</blockquote>" : "<q>" + kids(el, level) + "</q>";
        case "footnote":
          return ' <span class="footnote">(' + kids(el, level) + ")</span>";
        case "link": {
          const url = el.getAttribute("url");
          const text = kids(el, level);
          if (url && /^https?:/i.test(url)) return '<a href="' + escAttr(url) + '">' + (text.trim() ? text : esc(url)) + "</a>";
          return text; // links to other parts of the book stay as plain text
        }
        default:
          return kids(el, level);
      }
    }

    const html = kids(content, 1).replace(/<p>\s*<\/p>/g, "");
    const text = (content.textContent || "").replace(/\s+/g, " ").trim();
    return { html, text, images };
  }

  async function fetchText(url, ms = 20000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      const res = await fetch(url, { signal: ctrl.signal, credentials: "omit" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.text();
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchImage(url) {
    try {
      const res = await fetch(url, { credentials: "omit" });
      if (!res.ok) return null;
      const blob = await res.blob();
      return { name: url.split("/").pop(), blob };
    } catch (e) {
      return null;
    }
  }

  // Fetches the given catalog sections of a book and returns a content-store
  // record { chapters, images, format } plus any sections that failed.
  async function importSections(book, sections, onProgress) {
    if (!book || !book.repo) throw new Error("This OpenStax book's source location isn't known.");
    const chapters = [];
    const images = {};
    const failed = [];
    let done = 0;
    for (const s of sections) {
      onProgress && onProgress({ done, total: sections.length, label: s.number + " " + s.title });
      try {
        const xml = await fetchText(rawUrl(book.repo, "modules/" + s.id + "/index.cnxml"));
        const conv = cnxmlToHtml(xml, { repo: book.repo, moduleId: s.id });
        for (const im of conv.images) {
          if (images[im.key]) continue;
          const got = await fetchImage(im.url);
          if (got) images[im.key] = { ...got, url: im.url };
        }
        chapters.push({
          id: s.id,
          title: (s.number ? s.number + " " : "") + s.title,
          html: conv.html,
          text: conv.text,
          link: s.url || "",
          license: book.license || "",
          glossary: Array.isArray(s.glossary) ? s.glossary : []
        });
      } catch (e) {
        failed.push(s.number + " " + s.title);
      }
      done += 1;
    }
    onProgress && onProgress({ done, total: sections.length, label: "" });
    return { record: { chapters, images, format: "OpenStax", fileName: book.title }, failed };
  }

  global.OpenStaxContent = { cnxmlToHtml, importSections, rawUrl };
})(window);
