/*
 * OER Remix core — shared by the Course Studio (index.html) and Remix & Publish (remix.html).
 * Plain JavaScript (no JSX). Exposes window.OerRemixCore.
 *
 * Data ownership:
 *  - Course data lives in the project snapshot "iai_project_data_<id>", written ONLY by index.html.
 *  - Reader data lives in "iai_remix_v1_<id>", written ONLY by remix.html (index.html just reads it,
 *    and copies/deletes it alongside its project). Neither page overwrites the other's record, so
 *    both can be open in separate tabs.
 */
(function (global) {
  "use strict";

  const PROJECTS_INDEX_KEY = "iai_projects_index_v1";
  const ACTIVE_PROJECT_KEY = "iai_active_project_id_v1";
  const PROJECT_DATA_PREFIX = "iai_project_data_";
  const REMIX_PREFIX = "iai_remix_v1_";

  const SETTINGS_DEFAULTS = { bookTitle: "", compiler: "", notesLicense: "CC BY 4.0", hypothesis: false, pbParts: "auto" };
  const DEFAULT_CHANGES = "Used unchanged; linked from the original source.";
  const INCLUDED_CHANGES = "Text reproduced without changes; formatting adapted for this collection.";

  function escapeHtml(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  // ---------- Licenses ----------
  // Parses free-text labels ("CC BY-NC-SA 4.0", "Creative Commons Attribution 4.0", "CC0") into terms.
  function parseOerLicense(raw) {
    const text = String(raw || "").trim();
    const t = text.toLowerCase();
    if (!t) return { code: "Unknown", kind: "unknown", label: "License not listed" };
    if (/\bcc0\b|cc zero|public domain/.test(t)) {
      return { code: "CC0", kind: "pd", by: false, nc: false, sa: false, nd: false, version: "1.0", label: "CC0 / Public Domain" };
    }
    const isCc = /\bcc\b|creative commons/.test(t) || /\bby(-|\s)?(nc|sa|nd)?\b/.test(t);
    if (!isCc || /all rights reserved|copyright ©|proprietary|verify/.test(t)) {
      return { code: text, kind: "unknown", label: text };
    }
    const nc = /\bnc\b|non-?commercial/.test(t);
    const sa = /\bsa\b|share-?alike/.test(t);
    const nd = /\bnd\b|no-?deriv/.test(t);
    const version = (t.match(/\b([1-4]\.[05])\b/) || [])[1] || "4.0";
    const parts = ["BY"].concat(nc ? ["NC"] : [], sa ? ["SA"] : [], nd ? ["ND"] : []);
    const code = "CC " + parts.join("-") + " " + version;
    return { code, kind: "cc", by: true, nc, sa, nd, version, label: code };
  }

  function licenseUrl(lic) {
    if (typeof lic === "string") lic = parseOerLicense(lic);
    if (lic.kind === "pd") return "https://creativecommons.org/publicdomain/zero/1.0/";
    if (lic.kind !== "cc") return "";
    const slug = ["by"].concat(lic.nc ? ["nc"] : [], lic.sa ? ["sa"] : [], lic.nd ? ["nd"] : []).join("-");
    return "https://creativecommons.org/licenses/" + slug + "/" + lic.version + "/";
  }

  // Answers two questions: (1) can these be assigned as linked/collected readings (each keeps its
  // own license)? (2) if adapted and merged into one text, what license must it carry, or what blocks it?
  function analyzeRemixLicenses(licenseStrings) {
    const lics = licenseStrings.map(parseOerLicense);
    const cc = lics.filter((l) => l.kind === "cc");
    const adaptable = cc.filter((l) => !l.nd);
    const hasBySa = adaptable.some((l) => l.sa && !l.nc);
    const hasNcSa = adaptable.some((l) => l.sa && l.nc);
    const hasNc = adaptable.some((l) => l.nc);
    const conflicts = [];
    if (hasBySa && hasNcSa) {
      conflicts.push("CC BY-SA and CC BY-NC-SA material can't be merged into one adapted work: each ShareAlike license requires the result to carry its own terms.");
    } else if (hasBySa && hasNc) {
      conflicts.push("CC BY-SA material can't be merged with NonCommercial (NC) material: the result would have to be BY-SA, which doesn't allow adding an NC restriction.");
    }
    let resultCode = "CC BY 4.0";
    if (hasNcSa) resultCode = "CC BY-NC-SA 4.0";
    else if (hasBySa) resultCode = "CC BY-SA 4.0";
    else if (hasNc) resultCode = "CC BY-NC 4.0";
    return {
      total: lics.length,
      counts: lics.reduce((acc, l) => { acc[l.code] = (acc[l.code] || 0) + 1; return acc; }, {}),
      unknownCount: lics.filter((l) => l.kind === "unknown").length,
      ndCount: cc.filter((l) => l.nd).length,
      conflicts,
      adaptResultLicense: conflicts.length ? "" : resultCode
    };
  }

  // TASL attribution: Title, Author, Source, License (+ changes made).
  function buildTaslAttribution(item) {
    const lic = parseOerLicense(item.license);
    const work = item.section ? "“" + item.section + "” from " + (item.title || "OER resource") : (item.title || "OER resource");
    const by = item.author ? " by " + item.author : "";
    const licText = lic.kind === "unknown" ? "license not verified" : "licensed under " + lic.label;
    const changes = item.changes ? " " + item.changes.replace(/\s*$/, "").replace(/([^.])$/, "$1.") : "";
    const lead = item.adapted ? "Adapted from " : "";
    return { text: lead + work + by + ", " + licText + "." + changes, url: item.url || "", licenseUrl: licenseUrl(lic) };
  }

  // TASL attribution as HTML: the title links to the source, the license name links to its deed.
  // No bare URLs, so screen readers announce meaningful link text.
  function buildTaslAttributionHtml(item) {
    const lic = parseOerLicense(item.license);
    const deed = licenseUrl(lic);
    const link = (href, text) => (href ? "<a href='" + escapeHtml(href) + "'>" + text + "</a>" : text);
    const sourceUrl = item.sourceUrl || item.url || "";
    const work = item.section
      ? "“" + link(sourceUrl, escapeHtml(item.section)) + "” from " + (item.bookUrl && item.bookUrl !== sourceUrl ? link(item.bookUrl, "<cite>" + escapeHtml(item.title || "OER resource") + "</cite>") : "<cite>" + escapeHtml(item.title || "OER resource") + "</cite>")
      : link(sourceUrl, "<cite>" + escapeHtml(item.title || "OER resource") + "</cite>");
    const by = item.author ? " by " + escapeHtml(item.author) : "";
    const licHtml = lic.kind === "unknown" ? "license not verified" : "licensed under " + link(deed, escapeHtml(lic.label));
    const changes = item.changes ? " " + escapeHtml(item.changes.replace(/\s*$/, "").replace(/([^.])$/, "$1.")) : "";
    return (item.adapted ? "Adapted from " : "") + work + by + ", " + licHtml + "." + changes;
  }

  // Pressbooks section-license slugs (pb_section_license) ↔ license labels.
  const PB_LICENSE_LABELS = {
    "cc-by": "CC BY 4.0", "cc-by-sa": "CC BY-SA 4.0", "cc-by-nd": "CC BY-ND 4.0", "cc-by-nc": "CC BY-NC 4.0",
    "cc-by-nc-sa": "CC BY-NC-SA 4.0", "cc-by-nc-nd": "CC BY-NC-ND 4.0", "cc-zero": "CC0 1.0", "public-domain": "Public Domain",
    "all-rights-reserved": "All Rights Reserved"
  };
  function licenseFromPressbooksSlug(slug) { return PB_LICENSE_LABELS[String(slug || "").toLowerCase()] || ""; }
  function pressbooksLicenseSlug(raw) {
    const lic = parseOerLicense(raw);
    if (lic.kind === "pd") return /public domain/i.test(String(raw)) && !/cc0/i.test(String(raw)) ? "public-domain" : "cc-zero";
    if (lic.kind !== "cc") return "all-rights-reserved";
    return ["cc", "by"].concat(lic.nc ? ["nc"] : [], lic.sa ? ["sa"] : [], lic.nd ? ["nd"] : []).join("-");
  }

  // Whether a reading's text may be edited (adapted), and what license the adapted version carries.
  function adaptationRule(license) {
    const lic = parseOerLicense(license);
    if (lic.kind === "unknown") {
      return { allowed: false, reason: "Set a recognized open license for this source first. Without one, editing (adapting) isn't clearly permitted." };
    }
    if (lic.nd) {
      return { allowed: false, reason: "This reading is NoDerivatives (ND): it can be shared unchanged but not edited." };
    }
    if (lic.kind === "pd") {
      return { allowed: true, resultLicense: "", required: false, note: "Public domain: you can edit freely and license your version however you like." };
    }
    return {
      allowed: true,
      resultLicense: lic.label,
      required: lic.sa,
      note: lic.sa
        ? "ShareAlike: your edited version must stay " + lic.label + ", including any paragraphs you add to it."
        : "Keep " + lic.label + " on your edited version (recommended)" + (lic.nc ? "; the NonCommercial terms continue to apply." : ".")
    };
  }

  function csvCell(v) {
    const s = String(v == null ? "" : v);
    return /[",\n]/.test(s) ? "\"" + s.replace(/"/g, "\"\"") + "\"" : s;
  }

  // ---------- Storage ----------
  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }

  function getProjectIndex() { return readJson(PROJECTS_INDEX_KEY, []); }
  function getActiveProjectId() { try { return localStorage.getItem(ACTIVE_PROJECT_KEY) || ""; } catch (e) { return ""; } }
  function readProjectSnapshot(id) { return id ? readJson(PROJECT_DATA_PREFIX + id, null) : null; }

  function emptyRemix() { return { remixPlan: {}, remixSettings: { ...SETTINGS_DEFAULTS }, sources: [], contentAttachments: {}, synced: {} }; }

  function loadRemix(projectId) {
    if (!projectId) return emptyRemix();
    const rec = readJson(REMIX_PREFIX + projectId, null);
    if (!rec) return emptyRemix();
    return {
      remixPlan: rec.remixPlan || {},
      remixSettings: { ...SETTINGS_DEFAULTS, ...(rec.remixSettings || {}) },
      sources: Array.isArray(rec.sources) ? rec.sources : [],
      contentAttachments: rec.contentAttachments && typeof rec.contentAttachments === "object" ? rec.contentAttachments : {},
      synced: rec.synced && typeof rec.synced === "object" ? rec.synced : {}
    };
  }

  // ---------- One list of readings per module ----------
  // The Course Studio keeps each module's readings as "Book title — section" (module.oerReadings); the
  // course reader keeps them as items with notes, instructions and edits (remixPlan). They describe the
  // same thing, so they're kept equal. `synced[n]` remembers the Studio list at the last sync, which
  // tells which side changed since.
  function readingLabel(item, sources) {
    if (!item || item.type !== "oer") return null;
    const src = (sources || []).find((x) => x.id === item.sourceId);
    const title = (src && src.title) || item.title;
    if (!title) return null;
    const section = String(item.section || "").trim();
    return section ? title + " — " + section : title;
  }
  function parseReading(text, sources) {
    const r = String(text || "");
    const src = (sources || []).filter((x) => x.title && (r === x.title || r.startsWith(x.title + " — ")))
      .sort((a, b) => b.title.length - a.title.length)[0];
    return src ? { src, section: r.slice(src.title.length).replace(/^ — /, "").trim() } : null;
  }
  // A new reader item for a source and section, linked to the imported chapter when there is one.
  function newReaderItem(src, section, extra = {}) {
    const norm = (t) => stripSectionNumber(String(t || "")).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const s = String(section || "").trim();
    const ch = s ? (src.contentChapters || []).find((c) => norm(c.title) === norm(s)) : null;
    return {
      id: "rx_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), type: "oer", sourceId: src.id, section: s, url: "", instructions: "",
      contentChapterId: ch ? ch.id : "", changes: ch ? INCLUDED_CHANGES : DEFAULT_CHANGES,
      title: src.title, author: src.author || "", license: src.license || "", ...extra
    };
  }
  // side: "studio" (can change module readings) or "reader" (can only change the reader).
  // Returns { remix (or null when unchanged), moduleReadings: { n: [labels] } for the Studio to save }.
  function reconcileReadings(modules, remix, sources, { side = "studio", makeItem = newReaderItem } = {}) {
    const plan = { ...(remix.remixPlan || {}) };
    const synced = { ...(remix.synced || {}) };
    const moduleReadings = {};
    let changed = false;
    const labelsOf = (items) => (items || []).map((i) => readingLabel(i, sources)).filter(Boolean);
    (modules || []).forEach((m) => {
      const n = m.moduleNumber;
      const items = plan[n] || [];
      const fromItems = labelsOf(items);
      const studio = (m.oerReadings || []).slice();
      const key = JSON.stringify(studio);
      const same = fromItems.length === studio.length && fromItems.every((r, k) => r === studio[k]);
      if (same) {
        if (side === "studio" && synced[n] !== key) { synced[n] = key; changed = true; }
        return;
      }
      const hasSync = Object.prototype.hasOwnProperty.call(synced, n);
      // Which side moved: with a sync record, the Studio moved if its list differs from it. Without one
      // (older courses), a reader that has readings is taken as the curated list.
      const studioMoved = hasSync ? synced[n] !== key : !fromItems.length;
      if (studioMoved) {
        const pool = items.filter((i) => i && i.type === "oer");
        const wanted = [];
        studio.forEach((r) => {
          const k = pool.findIndex((i) => readingLabel(i, sources) === r);
          if (k >= 0) wanted.push(pool.splice(k, 1)[0]);
          else { const p = parseReading(r, sources); if (p) wanted.push(makeItem(p.src, p.section)); }
        });
        // Notes stay where they were; readings take the Studio's order.
        const merged = [];
        items.forEach((i) => { if (!i || i.type !== "oer") merged.push(i); else if (wanted.length) merged.push(wanted.shift()); });
        merged.push(...wanted);
        plan[n] = merged;
        changed = true;
        const after = labelsOf(merged);
        if (side === "studio") {
          synced[n] = JSON.stringify(after);
          // Readings that don't name a known source (placeholders) can't be reader items; drop them so both match.
          if (JSON.stringify(after) !== key) moduleReadings[n] = after;
        }
      } else if (side === "studio") {
        moduleReadings[n] = fromItems;
        synced[n] = JSON.stringify(fromItems);
        changed = true;
      }
    });
    return { remix: changed ? { ...remix, remixPlan: plan, synced } : null, moduleReadings };
  }

  function saveRemix(projectId, data) {
    if (!projectId) return false;
    try {
      localStorage.setItem(REMIX_PREFIX + projectId, JSON.stringify({ ...data, updatedAt: new Date().toISOString() }));
      return true;
    } catch (e) { return false; }
  }

  function hasRemix(projectId) { try { return localStorage.getItem(REMIX_PREFIX + projectId) != null; } catch (e) { return false; } }
  function deleteRemix(projectId) { try { localStorage.removeItem(REMIX_PREFIX + projectId); } catch (e) {} }
  function copyRemix(fromId, toId) {
    try {
      const raw = localStorage.getItem(REMIX_PREFIX + fromId);
      if (raw) localStorage.setItem(REMIX_PREFIX + toId, raw);
    } catch (e) {}
  }

  // Earlier versions kept remixPlan inside the course snapshot. Move it to its own record once.
  function migrateFromSnapshot(projectId, snapshot) {
    if (!projectId || hasRemix(projectId)) return;
    const plan = snapshot && snapshot.remixPlan;
    if (plan && Object.keys(plan).length) saveRemix(projectId, { ...emptyRemix(), remixPlan: plan });
  }

  // ---------- Items ----------
  // Source details come live from the library (so a corrected license flows through); the copy
  // stored on the item is a fallback if that source was later removed.
  // Drops a source's own numbering from a chapter or section title ("2.3 The Limit Laws" → "The Limit Laws",
  // "Chapter 4: Probability" → "Probability"), since a remixed reader has its own order. A bare leading
  // number without punctuation ("1984 and Orwell") is kept.
  function stripSectionNumber(title) {
    const s = String(title || "").trim();
    const out = s.replace(/^(?:(?:chapter|section|unit|lesson|topic)\s+\d+(?:\.\d+)*[a-z]?\s*[:.)\-–—]?\s*|\d+(?:\.\d+)+[a-z]?\s*[:.)\-–—]?\s+|\d+\s*[:.)\-–—]\s+)/i, "").trim();
    return out.length >= 3 ? out : s;
  }

  function resolveRemixItem(item, sources) {
    if (!item || item.type !== "oer") return item;
    const src = (sources || []).find((s) => s.id === item.sourceId);
    // A chapter can carry its own web address and license (Pressbooks section licenses, OpenStax pages).
    const ch = src && item.contentChapterId ? (src.contentChapters || []).find((c) => c.id === item.contentChapterId) : null;
    // A reading added before its book's chapters were known: find the chapter by title for its link.
    const norm = (t) => stripSectionNumber(String(t || "").replace(/<[^>]+>/g, "")).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const byTitle = !ch && src && item.section ? (src.contentChapters || []).find((c) => c.link && norm(c.title) === norm(item.section)) : null;
    const chapterLink = (ch && ch.link) || (byTitle && byTitle.link) || item.sectionUrl || "";
    return {
      ...item,
      title: (src && src.title) || item.title || "OER resource",
      author: (src && src.author) || item.author || "",
      license: (ch && ch.license) || (src && src.license) || item.license || "",
      // The reading's own page when it's known (a chapter or section), else the book.
      url: item.url || chapterLink || (src && src.url) || "",
      sourceUrl: item.url || chapterLink || (src && src.url) || "",
      bookUrl: (src && src.url) || "",
      hasContent: Boolean(src && src.contentId && item.contentChapterId),
      adapted: Boolean(item.edited && item.contentChapterId),
      sourceMissing: !src
    };
  }

  // Curated readings block for LMS module pages (Canvas cartridge, HTML reader).
  function curatedReadingsHtml(items, headingTag) {
    const tag = headingTag || "h2";
    const list = (items || []).filter((i) => i && (i.type === "oer" || String(i.text || "").trim()));
    if (!list.some((i) => i.type === "oer")) return "";
    const out = ["<div class='oer-card'><" + tag + ">Required Readings (Curated OER)</" + tag + "><ol>"];
    list.forEach((i) => {
      if (i.type === "note") {
        out.push("<li style='list-style:none;margin:8px 0;padding:8px 12px;background:#fff;border-left:3px solid #4f46e5'><strong>Instructor note:</strong> " + escapeHtml(i.text) + "</li>");
        return;
      }
      const att = buildTaslAttribution(i);
      const label = escapeHtml(i.section || i.title);
      const linked = i.url
        ? "<a href='" + escapeHtml(i.url) + "' target='_blank' rel='noopener noreferrer'>" + label + "</a>"
        : label + (i.hasContent ? " <em>(included in the course reader)</em>" : "");
      out.push(
        "<li style='margin:8px 0'>" + linked +
        (i.section ? " — <em>" + escapeHtml(i.title) + "</em>" : "") +
        (i.instructions ? "<br/>" + escapeHtml(i.instructions) : "") +
        "<br/><small style='color:#475569'>" + buildTaslAttributionHtml(i) + "</small></li>"
      );
    });
    out.push("</ol></div>");
    return out.join("\n");
  }

  // Attribution lists for every module: [{ moduleNumber, title, items: [resolved items] }].
  function attributionListHtml(moduleGroups, headingTag) {
    const tag = headingTag || "h2";
    const out = [];
    moduleGroups.forEach((g) => {
      const items = (g.items || []).filter((i) => i.type === "oer");
      if (!items.length) return;
      out.push("<" + tag + ">Module " + g.moduleNumber + ": " + escapeHtml(stripModulePrefix(g.title)) + "</" + tag + "><ul>");
      items.forEach((i) => {
        out.push("<li>" + buildTaslAttributionHtml(i) + "</li>");
      });
      out.push("</ul>");
    });
    return out.join("\n");
  }

  // "Module 3: Measures of Spread" → "Measures of Spread", so callers can add their own "Module 3:".
  function stripModulePrefix(title) {
    return String(title || "").replace(/^\s*(module|unit|week|chapter|lesson)\s*\d+[a-z]?\s*[:.\-–—]\s*/i, "").trim() || String(title || "");
  }

  global.OerRemixCore = {
    PROJECTS_INDEX_KEY, ACTIVE_PROJECT_KEY, PROJECT_DATA_PREFIX, REMIX_PREFIX,
    SETTINGS_DEFAULTS, DEFAULT_CHANGES, INCLUDED_CHANGES,
    escapeHtml, parseOerLicense, licenseUrl, analyzeRemixLicenses, buildTaslAttribution, adaptationRule, csvCell,
    getProjectIndex, getActiveProjectId, readProjectSnapshot,
    emptyRemix, loadRemix, saveRemix, hasRemix, deleteRemix, copyRemix, migrateFromSnapshot,
    resolveRemixItem, curatedReadingsHtml, attributionListHtml,
    buildTaslAttributionHtml, licenseFromPressbooksSlug, pressbooksLicenseSlug, stripModulePrefix, stripSectionNumber,
    readingLabel, parseReading, newReaderItem, reconcileReadings
  };
})(window);
