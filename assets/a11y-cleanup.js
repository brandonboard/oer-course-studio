// Basic accessibility cleanup for reading text before it's exported.
// Fixes what can be fixed safely and reports what needs a person:
//  - bold-only lines that act as headings become real headings
//  - heading levels start at the right level for the destination and never skip
//  - empty headings and paragraphs are removed
//  - lists with stray content between their items are repaired
//  - lines typed as bullets or numbers ("• ", "1. ") become real lists
//  - underlined text that isn't a link becomes emphasis
//  - table header rows get <th scope="col">; first-column headers get scope="row"
//  - header cells with nothing in them become ordinary cells
//  - links that can't work once the text leaves its book are completed, repaired or made plain text
//  - leftover font tags and inline font/color styles are removed
// Reported only: images without alt text, links with vague text ("click here"),
// tables without a header row.
(function (global) {
  const HEADING = /^H[1-6]$/;
  const VAGUE_LINK = /^(click here|here|this link|link|read more|more|this)$/i;

  const textOf = (el) => (el.textContent || "").replace(/ /g, " ").replace(/\s+/g, " ").trim();
  const isPlaceholderAlt = (alt) => /\.(png|jpe?g|gif|svg|webp)$/i.test(alt.trim()) || /^(image|picture|photo|graphic)\s*\d*$/i.test(alt.trim());
  const isBold = (el) => el && el.nodeType === 1 && (/^(STRONG|B)$/.test(el.tagName) || /font-weight:\s*(bold|[6-9]00)/i.test(el.getAttribute("style") || ""));

  // A paragraph whose whole text sits in bold (allowing nested italics), short, and not a full sentence.
  function boldHeadingText(p) {
    if (!p || p.closest("li, td, th, figcaption, caption, blockquote, header")) return "";
    const nodes = Array.from(p.childNodes).filter((n) => !(n.nodeType === 3 && !n.nodeValue.trim()) && !(n.nodeType === 1 && n.tagName === "BR"));
    if (nodes.length !== 1 || !isBold(nodes[0])) return "";
    if (nodes[0].querySelector("img, math, a")) return "";
    const t = textOf(p);
    if (!t || t.length > 120 || t.split(" ").length > 16) return "";
    if (/[.!?]["”’)]?$/.test(t) && t.split(" ").length > 4) return ""; // reads like a bold sentence, not a title
    // Must introduce something.
    if (!p.nextElementSibling) return "";
    return t.replace(/:\s*$/, "");
  }

  // Links in a reading that's leaving its book. pageUrl: the reading's own web address, when it has one.
  //  - relative links ("../glossary") get the book's full address; links to this same page become in-page links
  //  - "www.example.org" and doubled "http://https://" are repaired
  //  - links to nowhere (no address, a missing footnote, a file on someone's computer) become plain text
  // Whether another website still has the page can't be checked from a browser; Canvas's link validator does that.
  function fixLinks(root, pageUrl, fixes) {
    const doc = root.ownerDocument;
    const base = /^https?:/i.test(pageUrl) ? pageUrl.split("#")[0] : "";
    const hasTarget = (id) => { if (!id) return false; let d = id; try { d = decodeURIComponent(id); } catch (e) { /* as typed */ } return Array.from(root.querySelectorAll("[id], a[name]")).some((el) => el.id === d || el.id === id || el.getAttribute("name") === d); };
    const unlink = (a) => {
      fixes.deadLinks++;
      if (a.id || a.getAttribute("name")) { a.removeAttribute("href"); a.removeAttribute("target"); return; } // still a target for other links
      a.replaceWith(...Array.from(a.childNodes));
    };
    root.querySelectorAll("a[href]").forEach((a) => {
      const was = a.getAttribute("href");
      let href = was.trim();
      if (/^(mailto|tel):./i.test(href)) return;
      if (/^page:/.test(href)) return; // the reader's own links
      href = href.replace(/^https?:\/*(?=https?:\/\/)/i, "").replace(/^(https?):\/(?=[^/])/i, "$1://");
      if (/^www\.[^\s/]+\.[a-z]{2,}/i.test(href)) href = "https://" + href;
      if (href[0] !== "#" && !/^[a-z][a-z0-9+.-]*:/i.test(href)) {
        if (!href || !base) { unlink(a); return; }
        try { href = new URL(href, base).href; } catch (e) { unlink(a); return; }
      }
      const at = href.indexOf("#");
      if (base && at > 0 && href.slice(0, at).replace(/\/$/, "") === base.replace(/\/$/, "") && hasTarget(href.slice(at + 1))) href = href.slice(at);
      if (href[0] === "#") {
        if (!hasTarget(href.slice(1))) { if (base && href.length > 1) href = base + href; else { unlink(a); return; } }
      } else {
        let host = "";
        try { const u = new URL(href); host = /^https?:$/.test(u.protocol) ? u.hostname : ""; } catch (e) { /* not an address */ }
        if (!host || !(host.includes(".") || host.includes(":")) || host === "127.0.0.1") { unlink(a); return; }
      }
      if (href !== was) { a.setAttribute("href", href); fixes.links++; }
    });
  }

  function clean(html, opts = {}) {
    const base = Math.max(1, Math.min(6, opts.base || 2));
    const fixes = { headings: 0, levels: 0, empty: 0, lists: 0, underline: 0, tables: 0, styles: 0, links: 0, deadLinks: 0 };
    const issues = [];
    if (!html || !String(html).trim()) return { html: html || "", fixes, issues };
    const doc = new DOMParser().parseFromString("<!DOCTYPE html><html><body><div id='root'>" + html + "</div></body></html>", "text/html");
    const root = doc.getElementById("root");

    // Fonts and inline font/colour styling (common in Word and some EPUB imports).
    root.querySelectorAll("font").forEach((f) => { f.replaceWith(...Array.from(f.childNodes)); fixes.styles++; });
    root.querySelectorAll("[style]").forEach((el) => {
      const style = el.getAttribute("style") || "";
      const kept = style.split(";").map((x) => x.trim()).filter((x) => x && !/^(font|color|background|line-height|letter-spacing|mso-)/i.test(x) && !(/^font-weight/i.test(x)));
      if (kept.length !== style.split(";").filter((x) => x.trim()).length) {
        // A span styled bold keeps its meaning as <strong>.
        if (/font-weight:\s*(bold|[6-9]00)/i.test(style) && el.tagName === "SPAN") {
          const s = doc.createElement("strong");
          s.append(...Array.from(el.childNodes));
          el.replaceWith(s);
          fixes.styles++;
          return;
        }
        if (kept.length) el.setAttribute("style", kept.join("; ")); else el.removeAttribute("style");
        fixes.styles++;
      }
    });

    // Underline that isn't a link reads as a link; use emphasis.
    root.querySelectorAll("u").forEach((u) => {
      if (u.closest("a")) { u.replaceWith(...Array.from(u.childNodes)); return; }
      const em = doc.createElement("em");
      em.append(...Array.from(u.childNodes));
      u.replaceWith(em);
      fixes.underline++;
    });

    // Bold-only lines → headings, one level below the heading they follow.
    let lastLevel = base - 1;
    const walker = doc.createTreeWalker(root, 1);
    const toHeading = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (HEADING.test(n.tagName)) lastLevel = Number(n.tagName[1]);
      else if (n.tagName === "P" || (n.tagName === "DIV" && !n.querySelector("p, div, table, ul, ol"))) {
        const t = boldHeadingText(n);
        if (t) toHeading.push([n, t, Math.min(6, Math.max(base, lastLevel + 1))]);
      }
    }
    toHeading.forEach(([p, t, lvl]) => {
      const h = doc.createElement("h" + lvl);
      const cls = p.getAttribute("class");
      if (cls) h.setAttribute("class", cls);
      // Keep italics etc. inside, drop the bold wrapper.
      const strong = Array.from(p.childNodes).find((x) => x.nodeType === 1);
      h.append(...Array.from(strong.childNodes));
      const last = h.lastChild;
      if (last && last.nodeType === 3) last.nodeValue = last.nodeValue.replace(/:\s*$/, "");
      p.replaceWith(h);
      fixes.headings++;
    });

    // Empty headings and paragraphs.
    root.querySelectorAll("h1, h2, h3, h4, h5, h6, p").forEach((el) => {
      if (!textOf(el) && !el.querySelector("img, math, svg, iframe, video, audio, object, input")) { el.remove(); fixes.empty++; }
    });

    // Heading levels: the top of the text starts at `base`; a heading is never more than one level below the one before.
    const stack = []; // [originalLevel, newLevel]
    root.querySelectorAll("h1, h2, h3, h4, h5, h6").forEach((h) => {
      const orig = Number(h.tagName[1]);
      while (stack.length && stack[stack.length - 1][0] >= orig) stack.pop();
      const lvl = Math.min(6, stack.length ? stack[stack.length - 1][1] + 1 : base);
      stack.push([orig, lvl]);
      if (lvl !== orig) {
        const nh = doc.createElement("h" + lvl);
        Array.from(h.attributes).forEach((a) => nh.setAttribute(a.name, a.value));
        nh.append(...Array.from(h.childNodes));
        h.replaceWith(nh);
        fixes.levels++;
      }
    });

    // Lists hold only list items: wrappers go, a nested list joins the item before it, anything else becomes an item.
    root.querySelectorAll("li").forEach((li) => {
      if (/^(UL|OL|MENU)$/.test(li.parentElement.tagName)) return;
      const box = li.parentElement;
      if (/^(UL|OL)$/.test((box.parentElement || {}).tagName || "") && Array.from(box.children).every((c) => c.tagName === "LI")) { box.replaceWith(...Array.from(box.childNodes)); fixes.lists++; return; }
      const ul = doc.createElement("ul");
      li.before(ul);
      let n = li;
      while (n && ((n.nodeType === 1 && n.tagName === "LI") || (n.nodeType === 3 && !n.nodeValue.trim()))) { const after = n.nextSibling; ul.appendChild(n); n = after; }
      fixes.lists++;
    });
    root.querySelectorAll("ul, ol").forEach((list) => {
      let fixed = false;
      Array.from(list.childNodes).forEach((c) => {
        if (c.nodeType === 8 || (c.nodeType === 3 && !c.nodeValue.trim()) || (c.nodeType === 1 && c.tagName === "LI")) return;
        fixed = true;
        if (c.nodeType === 1 && c.tagName === "BR") { c.remove(); return; }
        const prev = c.previousElementSibling;
        if (c.nodeType === 1 && /^(UL|OL)$/.test(c.tagName) && prev && prev.tagName === "LI") { prev.appendChild(c); return; }
        const li = doc.createElement("li");
        c.before(li);
        li.appendChild(c);
      });
      if (fixed) fixes.lists++;
    });

    // Typed bullets and numbers → real lists.
    const BULLET = /^\s*[•●▪◦■□–\-*]\s+/;
    const NUMBER = /^\s*\(?(\d{1,2})[.)]\s+(?=\S)/;
    const paras = Array.from(root.querySelectorAll("p"));
    const done = new Set();
    paras.forEach((p) => {
      if (done.has(p) || p.closest("li, td, th")) return;
      const kind = BULLET.test(p.textContent) ? "ul" : NUMBER.test(p.textContent) && Number(p.textContent.match(NUMBER)[1]) === 1 ? "ol" : "";
      if (!kind) return;
      const run = [p];
      let next = p.nextElementSibling;
      while (next && next.tagName === "P") {
        const m = next.textContent.match(NUMBER);
        if (kind === "ul" ? BULLET.test(next.textContent) : m && Number(m[1]) === run.length + 1) { run.push(next); next = next.nextElementSibling; }
        else break;
      }
      if (run.length < 2) return;
      const list = doc.createElement(kind);
      run.forEach((x) => {
        done.add(x);
        const li = doc.createElement("li");
        li.append(...Array.from(x.childNodes));
        // Remove the typed marker from the first text node.
        const tw = doc.createTreeWalker(li, 4);
        const first = tw.nextNode();
        if (first) first.nodeValue = first.nodeValue.replace(kind === "ul" ? BULLET : NUMBER, "");
        list.appendChild(li);
      });
      run[0].replaceWith(list);
      run.slice(1).forEach((x) => x.remove());
      fixes.lists++;
    });

    // Tables: header cells and scope.
    root.querySelectorAll("table").forEach((table) => {
      const rows = Array.from(table.rows || []);
      if (!rows.length) return;
      let changed = false;
      if (!table.querySelector("th")) {
        const first = rows[0];
        const cells = Array.from(first.cells);
        const allBold = cells.length > 1 && cells.every((c) => {
          const kids = Array.from(c.childNodes).filter((n) => !(n.nodeType === 3 && !n.nodeValue.trim()));
          const inner = kids.length === 1 && kids[0].nodeType === 1 && kids[0].tagName === "P" ? Array.from(kids[0].childNodes).filter((n) => !(n.nodeType === 3 && !n.nodeValue.trim())) : kids;
          return !textOf(c) || (inner.length === 1 && isBold(inner[0]));
        });
        if (allBold || first.parentElement.tagName === "THEAD") {
          cells.forEach((c) => {
            const th = doc.createElement("th");
            th.setAttribute("scope", "col");
            th.append(...Array.from(c.childNodes));
            c.replaceWith(th);
          });
          changed = true;
        } else if (rows.length > 1) {
          issues.push({ kind: "table", text: "a table has no header row" });
        }
      }
      table.querySelectorAll("th").forEach((th) => {
        if (th.hasAttribute("scope")) return;
        const inHead = th.closest("thead") || th.parentElement === rows[0];
        th.setAttribute("scope", inHead ? "col" : "row");
        changed = true;
      });
      // A header cell with nothing in it is announced as a blank heading (often the empty top-left corner).
      const blank = Array.from(table.querySelectorAll("th")).filter((th) => !textOf(th) && !th.querySelector("img[alt]:not([alt='']), math, svg"));
      const unnamed = blank.filter((th) => th.cellIndex > 0 && th.getAttribute("scope") !== "row" && rows.some((row) => row !== th.parentElement && row.cells[th.cellIndex] && textOf(row.cells[th.cellIndex]))).length;
      blank.forEach((th) => {
        const td = doc.createElement("td");
        Array.from(th.attributes).forEach((a) => { if (a.name !== "scope") td.setAttribute(a.name, a.value); });
        td.append(...Array.from(th.childNodes));
        th.replaceWith(td);
        changed = true;
      });
      if (unnamed) issues.push({ kind: "table", text: "a table has " + (unnamed === 1 ? "a column" : unnamed + " columns") + " with no heading" });
      if (changed) fixes.tables++;
    });

    fixLinks(root, opts.pageUrl || "", fixes);

    // Report what needs a person.
    root.querySelectorAll("img").forEach((img) => {
      const alt = img.getAttribute("alt");
      // Left without alt text: an empty one would call the image decorative and hide the problem from checkers.
      if (alt === null) issues.push({ kind: "alt", text: "an image has no alt text" });
      else if (img.getAttribute("role") === "presentation") return; // an instructor said it's decorative
      else if (!alt.trim()) issues.push({ kind: "alt", text: "an image has empty alt text" });
      else if (isPlaceholderAlt(alt)) issues.push({ kind: "alt", text: "an image's alt text is a file name or placeholder (“" + alt.trim().slice(0, 40) + "”)" });
    });
    root.querySelectorAll("a").forEach((a) => {
      if (VAGUE_LINK.test(textOf(a))) issues.push({ kind: "link", text: "a link's text is “" + textOf(a) + "”, which doesn't say where it goes" });
    });

    return { html: root.innerHTML, fixes, issues };
  }

  // Puts in the descriptions an instructor wrote for images that had none ({ key: { alt } | { decorative } },
  // keyed by the image's data-oer-img key or its address) and lists the ones that still need one.
  function describe(html, alts = {}) {
    if (!/<img\b/i.test(html)) return { html, todo: [] };
    const doc = new DOMParser().parseFromString("<!DOCTYPE html><html><body><div id='root'>" + html + "</div></body></html>", "text/html");
    const root = doc.getElementById("root");
    const todo = [];
    root.querySelectorAll("img").forEach((img) => {
      const alt = img.getAttribute("alt");
      const status = alt === null ? "missing" : !alt.trim() ? "empty" : isPlaceholderAlt(alt) ? "placeholder" : "";
      if (!status) return;
      const key = img.getAttribute("data-oer-img") || img.getAttribute("src") || "";
      const own = key && Object.prototype.hasOwnProperty.call(alts, key) ? alts[key] : null;
      if (own && own.decorative) { img.setAttribute("alt", ""); img.setAttribute("role", "presentation"); return; }
      if (own && String(own.alt || "").trim()) { img.setAttribute("alt", String(own.alt).trim()); return; }
      const fig = img.closest("figure");
      const cap = fig && fig.querySelector("figcaption");
      const p = img.closest("p, li, td") || (fig || img).previousElementSibling;
      todo.push({ key, alt: alt || "", status, src: /^https?:/i.test(img.getAttribute("src") || "") ? img.getAttribute("src") : "",
        caption: cap ? textOf(cap).slice(0, 200) : "", near: p ? textOf(p).slice(0, 160) : "" });
    });
    return { html: root.innerHTML, todo };
  }

  const FIX_LABELS = {
    headings: ["bold line made a heading", "bold lines made headings"],
    levels: ["heading level corrected", "heading levels corrected"],
    lists: ["list repaired", "lists repaired"],
    tables: ["table's header cells corrected", "tables' header cells corrected"],
    links: ["link repaired", "links repaired"],
    deadLinks: ["link that led nowhere made plain text", "links that led nowhere made plain text"],
    underline: ["underline changed to emphasis", "underlines changed to emphasis"],
    empty: ["empty paragraph or heading removed", "empty paragraphs or headings removed"],
    styles: ["font or color style removed", "font or color styles removed"]
  };
  function summarize(fixes) {
    return Object.keys(FIX_LABELS).filter((k) => fixes[k]).map((k) => fixes[k] + " " + FIX_LABELS[k][fixes[k] === 1 ? 0 : 1]).join(", ");
  }
  function addFixes(total, fixes) {
    Object.keys(fixes).forEach((k) => { total[k] = (total[k] || 0) + fixes[k]; });
    return total;
  }

  global.OerA11y = { clean, describe, summarize, addFixes };
})(window);
