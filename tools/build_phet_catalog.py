#!/usr/bin/env python3
"""Build assets/simulations/phet.json: published PhET HTML5 simulations with the
words in their interfaces, used to suggest real simulations for a module.

PhET's sim repositories (github.com/phetsims/<sim>) were frozen in 2025 when PhET
moved to a private monorepo; the last full version is the commit before the
"Sunset polyrepo" commit. For each sim in perennial/data/active-sims, save
<sim>.strings.json (from <sim>-strings_en.json) and <sim>.package.json from that
commit into one folder, then run:

  python3 tools/build_phet_catalog.py <folder> assets/simulations/phet.json
"""
import json, os, re, sys

def main(folder, out_path):
    live_path = os.path.join(os.path.dirname(__file__), "phet_live_sims.txt")
    live = set(w for line in open(live_path) if not line.startswith("#") for w in line.split())
    sims = []
    for name in sorted(os.listdir(folder)):
        if not name.endswith(".package.json"):
            continue
        slug = name[: -len(".package.json")]
        try:
            pkg = json.load(open(os.path.join(folder, name)))
            strings = json.load(open(os.path.join(folder, slug + ".strings.json")))
        except Exception:
            continue
        def flatten(d, prefix=""):
            out = {}
            for k, v in d.items():
                if isinstance(v, dict) and "value" in v and isinstance(v["value"], str):
                    out[prefix + k] = v
                elif isinstance(v, dict):
                    out.update(flatten(v, prefix + k + "."))
            return out
        strings = flatten(strings)
        phet = pkg.get("phet", {})
        if not phet.get("published") or not phet.get("simulation") or slug not in live:
            continue
        def val(k):
            v = strings.get(k)
            return v.get("value") if isinstance(v, dict) else None
        title = val(slug + ".title") or slug.replace("-", " ").title()
        screens = [val(k) for k in strings if k.startswith("screen.") and "." not in k[len("screen."):]]
        words = []
        for k, v in strings.items():
            if not isinstance(v, dict) or not isinstance(v.get("value"), str):
                continue
            if k.startswith(("a11y", "description", "keyboardHelp", "pdom", "voicing")) or "Pattern" in k:
                continue
            t = re.sub(r"\{\{?[^}]*\}?\}|<[^>]+>", " ", v["value"]).strip()
            if 2 < len(t) <= 40 and not re.search(r"\d", t):
                words.append(t)
        sims.append({
            "slug": slug,
            "title": title,
            "screens": [s for s in screens if s],
            "words": sorted(set(words), key=str.lower)[:120],
            "page": "https://phet.colorado.edu/en/simulations/" + slug,
            "embed": "https://phet.colorado.edu/sims/html/" + slug + "/latest/" + slug + "_all.html",
        })
    out = {
        "source": "PhET Interactive Simulations, University of Colorado Boulder (https://phet.colorado.edu). Simulations are CC BY 4.0.",
        "sims": sims,
    }
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    json.dump(out, open(out_path, "w"), ensure_ascii=False, separators=(",", ":"))
    print(len(sims), "published sims,", os.path.getsize(out_path) // 1024, "KB")

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
