"""Builds assets/openstax/keywords.json: each bundled OpenStax book's most distinctive word stems,
used to suggest books that fit a course (OER Library tab). Run after build_openstax_catalog.py.

Weights are tf-idf over the books' section word counts (the same stems the coverage check uses),
plus a boost for words in section titles, which name a book's topics.
"""
import json
import math
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "assets", "openstax")
TOP = 120


def main():
    books = json.load(open(os.path.join(ROOT, "index.json")))["books"]
    counts = {}
    titles = {}
    for b in books:
        data = json.load(open(os.path.join(ROOT, b["slug"] + ".json")))
        c = {}
        for s in data["sections"]:
            for k, v in (s.get("counts") or {}).items():
                c[k] = c.get(k, 0) + v
        counts[b["slug"]] = c
        titles[b["slug"]] = data.get("title") or b.get("title")
    n = len(counts)
    df = {}
    for c in counts.values():
        for k in c:
            df[k] = df.get(k, 0) + 1
    out = []
    for slug, c in counts.items():
        total = float(sum(c.values())) or 1.0
        scored = []
        for k, v in c.items():
            if len(k) < 3 or re.search(r"\d", k):
                continue
            idf = math.log((n + 1.0) / (df[k] + 0.5))
            scored.append((k, (v / total) * 1000 * idf))
        scored.sort(key=lambda x: -x[1])
        top = scored[:TOP]
        peak = top[0][1] if top else 1.0
        out.append({
            "slug": slug,
            "title": titles[slug],
            "terms": {k: round(w / peak, 3) for k, w in top},
        })
    json.dump({"books": out}, open(os.path.join(ROOT, "keywords.json"), "w"), separators=(",", ":"))
    print("wrote", len(out), "books")


if __name__ == "__main__":
    main()
