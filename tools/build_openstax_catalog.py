#!/usr/bin/env python3
"""Build compact section data for OpenStax books, used by the OER coverage check.

Reads an OpenStax book repository (github.com/openstax/osbooks-*) and writes
assets/openstax/<slug>.json with, for every numbered section: its number,
title, web address on openstax.org, learning objectives, key terms, headings,
a short opening excerpt and stemmed word counts of its teaching text
(exercises and solutions left out).

Usage:
  git clone --depth 1 --filter=blob:none --sparse https://github.com/openstax/osbooks-calculus-bundle
  (cd osbooks-calculus-bundle && git sparse-checkout set --no-cone 'collections/*' '/modules/*/index.cnxml')
  python3 tools/build_openstax_catalog.py osbooks-calculus-bundle calculus-volume-1 assets/openstax
  python3 tools/build_openstax_catalog.py --index assets/openstax     # after adding books

The stemmer and stop words here must match assets/oer-coverage.js.
"""
import json, re, sys, os, html
import xml.etree.ElementTree as ET
from collections import Counter

NS = {"col": "http://cnx.rice.edu/collxml", "md": "http://cnx.rice.edu/mdml", "c": "http://cnx.rice.edu/cnxml"}
STOP = set("""a about above after again against all also am an and any are as at be because been before being below between both
but by can could did do does doing down during each few for from further had has have having he her here hers him his how i if in
into is it its itself just me more most my no nor not now of off on once only or other our out over own same she should so some such
than that the their them then there these they this those through to too under until up very was we were what when where which while
who whom why will with you your use used using uses one two three may must many much well like also within without however thus
therefore example examples figure table section chapter following given find show shown note see called way ways can able will
learn learning understand describe explain identify define discuss compare evaluate apply analyze create recognize determine
calculate compute solve state list summarize interpret demonstrate construct develop design""".split())

SUFFIXES = ["ational", "ization", "fulness", "iveness", "ations", "ation", "itions", "ition", "ments", "ment", "ness",
            "ities", "ity", "ings", "ing", "ions", "ion", "ives", "ive", "ous", "ies", "ied", "ers", "er", "ed", "es", "ly", "al", "s"]

def stem(w):
    for suf in SUFFIXES:
        if w.endswith(suf) and len(w) - len(suf) >= 4:
            w = w[: -len(suf)]
            break
    if w.endswith("e") and len(w) > 4:
        w = w[:-1]
    return w

def tokens(text):
    out = []
    for w in re.split(r"[^a-z0-9]+", text.lower()):
        if len(w) >= 3 and w not in STOP and not w.isdigit():
            out.append(stem(w))
    return out

def slugify(title):
    t = re.sub(r"['’]", "", title.lower())
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")

MML = "{http://www.w3.org/1998/Math/MathML}"

def math_text(el):
    """Linear text for simple MathML: f(x), x^2, (a)/(b), √(x), lim(x→a)."""
    tag = el.tag.replace(MML, "")
    kids = [c for c in el]
    t = lambda c: math_text(c)
    wrap = lambda s: s if len(s) <= 1 else "(" + s + ")"
    if tag in ("mi", "mn", "mtext", "ms"):
        return (el.text or "").strip()
    if tag == "mo":
        op = (el.text or "").strip()
        return " " + op + " " if op in ("=", "+", "−", "-", "<", ">", "≤", "≥", "≠", "≈", "→", "±", "×", "·") else op
    if tag == "mspace":
        return " "
    if tag == "msup" and len(kids) == 2:
        return t(kids[0]) + "^" + wrap(t(kids[1]).strip())
    if tag == "msub" and len(kids) == 2:
        return t(kids[0]) + "_" + wrap(t(kids[1]).strip())
    if tag == "msubsup" and len(kids) == 3:
        return t(kids[0]) + "_" + wrap(t(kids[1]).strip()) + "^" + wrap(t(kids[2]).strip())
    if tag == "mfrac" and len(kids) == 2:
        return wrap(t(kids[0]).strip()) + "/" + wrap(t(kids[1]).strip())
    if tag == "msqrt":
        return "√" + wrap("".join(t(c) for c in kids).strip())
    if tag == "mroot" and len(kids) == 2:
        return t(kids[1]) + "√" + wrap(t(kids[0]).strip())
    if tag in ("munder", "mover", "munderover") and kids:
        base = t(kids[0]).strip()
        extra = [t(c).strip() for c in kids[1:] if t(c).strip() not in ("¯", "‾", "^", "→", "˙")]
        return base + ("(" + ", ".join(extra) + ")" if extra else "")
    if tag == "mfenced":
        return "(" + ", ".join(t(c).strip() for c in kids) + ")"
    if tag in ("mtable", "mtr", "mtd"):
        return "; ".join(t(c).strip() for c in kids)
    return "".join(t(c) for c in kids)

def text_with_math(el):
    """Like text_of, but math becomes linear text instead of disappearing."""
    out = [el.text or ""]
    for c in el:
        if c.tag.startswith(MML):
            out.append(math_text(c))
        else:
            out.append(text_with_math(c))
        out.append(c.tail or "")
    return re.sub(r"\s+", " ", "".join(out)).strip()

def text_of(el):
    return re.sub(r"\s+", " ", "".join(el.itertext())).strip()

SKIP_CLASSES = re.compile(r"exercise|review-questions|critical-thinking|personal-application|section-exercises|"
                          r"coreq|practice|homework|solution|key-equations|summary|link-to-learning|try|checkpoint|"
                          r"bring-together|chapter-review|references", re.I)

def module_data(path):
    root = ET.parse(path).getroot()
    title = text_of(root.find("c:title", NS))
    abstract = root.find(".//md:abstract", NS)
    objectives = [text_of(i) for i in abstract.iter() if i.tag.endswith("}item")] if abstract is not None else []
    objectives = [o for o in objectives if o]
    content = root.find("c:content", NS)
    terms, headings, paras = [], [], []
    math = [0]

    def walk(el, skip=False):
        cls = el.get("class", "")
        tag = el.tag.split("}")[1]
        if tag in ("exercise", "solution", "problem", "example", "glossary") and tag != "example":
            skip = True
        if cls and SKIP_CLASSES.search(cls):
            skip = True
        if skip:
            return
        if tag == "math":
            math[0] += 1
            return
        if tag == "term":
            t = text_of(el)
            if 2 < len(t) < 60:
                terms.append(t)
        if tag == "section":
            h = el.find("c:title", NS)
            if h is not None and text_of(h):
                headings.append(text_of(h))
        if tag == "para":
            t = text_of(el)
            if len(t) > 40:
                paras.append(t)
            for child in el:
                if child.tag.split("}")[1] in ("term", "math"):
                    walk(child, skip)
                else:
                    math[0] += sum(1 for x in child.iter() if x.tag.endswith("}math"))
            return
        for child in el:
            walk(child, skip)

    if content is not None:
        walk(content)
    glossary = []
    for d in root.iter("{http://cnx.rice.edu/cnxml}definition"):
        t = d.find("c:term", NS)
        m = d.find("c:meaning", NS)
        if t is None or m is None:
            continue
        # Math becomes linear text (f(x), x^2, lim(x → a)); very complex math is skipped.
        if sum(1 for x in m.iter() if x.tag.startswith(MML)) > 60:
            continue
        term, meaning = text_with_math(t), text_with_math(m)
        if 2 < len(term) < 60 and 20 < len(meaning) < 320:
            glossary.append([term, meaning])
    body = " ".join(paras)
    counts = Counter(tokens(body))
    return {
        "title": title,
        "objectives": objectives,
        "terms": sorted(set(terms), key=str.lower)[:60],
        "headings": [h for h in headings if not re.match(r"(learning objectives|summary|review|critical|key)", h, re.I)][:25],
        
        "paras": paras,
        "counts": dict(counts.most_common(120)),
        "words": len(body.split()),
        "equations": math[0],
        "glossary": glossary[:40],
    }

def build(repo, slug, outdir):
    col_path = os.path.join(repo, "collections", slug + ".collection.xml")
    root = ET.parse(col_path).getroot()
    meta = root.find("col:metadata", NS) if root.find("col:metadata", NS) is not None else root.find("{http://cnx.rice.edu/collxml}metadata")
    if meta is None:
        meta = root.find("metadata")
    book_title = text_of(root.find(".//md:title", NS))
    lic = root.find(".//md:license", NS)
    license_url = lic.get("url") if lic is not None else ""
    license_name = {"by-nc-sa": "CC BY-NC-SA 4.0", "by": "CC BY 4.0", "by-sa": "CC BY-SA 4.0", "by-nc": "CC BY-NC 4.0"}.get(
        (re.search(r"licenses/([a-z-]+)/", license_url) or [None, ""])[1], license_url)
    base = "https://openstax.org/books/" + slug + "/pages/"
    sections = []
    chapter_no = 0

    def is_chapter(sub):
        content = sub.find("col:content", NS)
        return content is not None and content.find("col:subcollection", NS) is None

    def visit(sub):
        nonlocal chapter_no
        content = sub.find("col:content", NS)
        if is_chapter(sub):
            chapter_no += 1
            ch_title = text_of(sub.find("md:title", NS))
            sec_no = 0
            for m in content.findall("col:module", NS):
                doc = m.get("document")
                path = os.path.join(repo, "modules", doc, "index.cnxml")
                if not os.path.exists(path):
                    continue
                d = module_data(path)
                if d["title"].lower() == "introduction":
                    continue
                sec_no += 1
                num = "%d.%d" % (chapter_no, sec_no)
                sections.append({
                    "id": doc,
                    "number": num,
                    "title": d["title"],
                    "chapter": "%d %s" % (chapter_no, ch_title),
                    "url": base + "%d-%d-%s" % (chapter_no, sec_no, slugify(d["title"])),
                    "objectives": d["objectives"],
                    "terms": d["terms"],
                    "headings": d["headings"],
                    "paras": d["paras"],
                    "counts": d["counts"],
                    "words": d["words"],
                    "equations": d["equations"],
                    "glossary": d["glossary"],
                })
        else:
            for child in content.findall("col:subcollection", NS):
                visit(child)

    for sub in root.find("col:content", NS).findall("col:subcollection", NS):
        visit(sub)

    # Keep the paragraphs that carry the most distinctive words, so evidence
    # snippets come from real text while the file stays small.
    for s in sections:
        keep = []
        for p in s.pop("paras"):
            if len(" ".join(keep)) > 1600:
                break
            keep.append(p[:500])
        s["text"] = keep

    out = {
        "slug": slug,
        "title": book_title,
        "publisher": "OpenStax",
        "license": license_name,
        "licenseUrl": license_url,
        "bookUrl": "https://openstax.org/details/books/" + slug,
        "attribution": "Section titles, objectives, key terms and excerpts from " + book_title +
                       " by OpenStax, " + license_name + " (" + license_url + "). Access for free at https://openstax.org/books/" + slug + ".",
        "stemmer": 2,
        # GitHub repository the section text comes from (the reader fetches it from raw.githubusercontent.com)
        "repo": os.path.basename(os.path.normpath(repo)),
        "sections": sections,
    }
    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, slug + ".json"), "w") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    return out

def build_index(outdir):
    """Write <outdir>/index.json (slug, title, license, section count) so the app can
    recognize any bundled book from a pasted link."""
    books = []
    for name in sorted(os.listdir(outdir)):
        if name.endswith(".json") and name != "index.json":
            d = json.load(open(os.path.join(outdir, name)))
            books.append({"slug": d["slug"], "title": d["title"], "license": d["license"], "sections": len(d["sections"]), "repo": d.get("repo", "")})
    with open(os.path.join(outdir, "index.json"), "w") as f:
        json.dump({"books": books}, f, separators=(",", ":"))
    print(len(books), "books in index")

if __name__ == "__main__":
    if sys.argv[1] == "--index":
        build_index(sys.argv[2])
        sys.exit(0)
    repo, slug, outdir = sys.argv[1:4]
    o = build(repo, slug, outdir)
    print(slug, o["license"], len(o["sections"]), "sections", os.path.getsize(os.path.join(outdir, slug + ".json")) // 1024, "KB")

