/*
 * Builds the published site into dist/. Run with `npm ci && npm run build`.
 *
 * The pages in the repository root run as they are, compiling their code and styles in the browser on every visit.
 * This does that work once instead:
 *  - each page's <script type="text/babel"> becomes a compiled, minified file, and the Babel script is dropped;
 *  - the Tailwind script and theme become one stylesheet with only the classes the pages use;
 *  - every local script and stylesheet gets a ?v= tag from its contents, so browsers fetch a file again
 *    exactly when it changes.
 * It stops with an error if a page isn't laid out as expected, so a half-built site is never published.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const PAGES = ["index.html", "remix.html"];
const hash = (file) => createHash("sha256").update(readFileSync(path.join(dist, file))).digest("hex").slice(0, 10);
const must = (ok, what) => { if (!ok) { console.error("Build stopped: " + what); process.exit(1); } };
// Replaces exactly one match, or stops the build.
const swap = (html, re, to, what) => {
  const found = html.match(new RegExp(re.source, re.flags.replace("g", "") + "g")) || [];
  must(found.length === 1, what + " (found " + found.length + ", expected 1)");
  return html.replace(re, () => to);
};

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(path.join(root, "assets"), path.join(dist, "assets"), { recursive: true });

for (const f of readdirSync(path.join(dist, "assets")).filter((x) => x.endsWith(".js"))) {
  const p = path.join(dist, "assets", f);
  writeFileSync(p, transformSync(readFileSync(p, "utf8"), { minify: true, charset: "utf8", target: "es2020", sourcefile: f }).code);
}

const css = path.join(dist, "assets", "app.css");
const input = path.join(dist, "in.css");
writeFileSync(input, "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n");
execFileSync(process.execPath, [createRequire(import.meta.url).resolve("tailwindcss/lib/cli.js"), "-c", path.join(root, "tools/tailwind.config.js"), "-i", input, "-o", css, "--minify"], { cwd: root, stdio: ["ignore", "ignore", "inherit"] });
rmSync(input);
must(readFileSync(css, "utf8").includes(".bg-indigo-600"), "the stylesheet is missing classes the pages use");

for (const page of PAGES) {
  let html = readFileSync(path.join(root, page), "utf8");
  const open = '<script type="text/babel" data-presets="react">';
  const from = html.indexOf(open), to = html.lastIndexOf("</script>");
  must(from > 0 && html.indexOf(open, from + 1) < 0 && html.slice(to).replace(/\s+/g, "") === "</script></body></html>", page + ": the page's code should be its last script");
  const name = "assets/" + page.replace(".html", "") + "-page.js";
  const { code } = transformSync(html.slice(from + open.length, to), { loader: "jsx", jsx: "transform", minify: true, format: "iife", charset: "utf8", target: "es2020", sourcefile: page });
  writeFileSync(path.join(dist, name), code);
  html = html.slice(0, from) + html.slice(to + "</script>".length);
  html = swap(html, /[ \t]*<script defer src="https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/babel-standalone\/[^"]+"><\/script>\n/, "", page + ": the Babel script");
  html = swap(html, /[ \t]*<script defer src="https:\/\/cdn\.tailwindcss\.com"><\/script>\n/, "", page + ": the Tailwind script");
  html = swap(html, /[ \t]*<script defer src="assets\/theme\.js\?v=[^"]+"><\/script>\n/, "", page + ": the theme script");
  // Last in <head>, where the Tailwind script puts its styles, so the same rules win.
  html = swap(html, /<\/head>/, '  <link rel="stylesheet" href="assets/app.css?v=0" />\n  <script defer src="' + name + '?v=0"></script>\n</head>', page + ": the end of <head>");
  html = html.replace(/((?:src|href)=")(assets\/[^"?]+)\?v=[^"]*"/g, (_, a, file) => a + file + "?v=" + hash(file) + '"');
  must(!/text\/babel|cdn\.tailwindcss/.test(html.slice(0, html.indexOf("</head>"))), page + ": still compiles in the browser");
  writeFileSync(path.join(dist, page), html);
  console.log(page + ": " + Math.round(html.length / 1024) + " KB page, " + Math.round(code.length / 1024) + " KB code");
}
// The Lab Builder (labs/) stands alone: plain files that share nothing with the pages above. They're minified and tagged.
cpSync(path.join(root, "labs"), path.join(dist, "labs"), { recursive: true });
for (const f of readdirSync(path.join(dist, "labs/assets"))) {
  const p = path.join(dist, "labs/assets", f);
  writeFileSync(p, transformSync(readFileSync(p, "utf8"), { minify: true, charset: "utf8", target: "es2020", loader: f.endsWith(".css") ? "css" : "js", sourcefile: f }).code);
}
for (const page of ["index.html", "lab.html"]) {
  const p = path.join(dist, "labs", page);
  writeFileSync(p, readFileSync(p, "utf8").replace(/((?:src|href)=")(assets\/[^"?]+)"/g, (_, a, file) => a + file + "?v=" + hash("labs/" + file) + '"'));
}
writeFileSync(path.join(dist, ".nojekyll"), "");
console.log("Styles: " + Math.round(readFileSync(css).length / 1024) + " KB. Built into dist/.");
