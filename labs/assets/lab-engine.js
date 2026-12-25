/*
 * Lab engine: everything a lab calculates, with no display code, so it runs the same in the student page, the
 * builder and the tests.
 *
 * A lab is data (a "spec"), never code. Its formulas are read by the small parser below, which knows only numbers,
 * names and the functions listed in FN: a lab, whoever or whatever wrote it, can't run anything else.
 *
 * Kinds of lab:
 *   experiment  set the inputs, take a reading (with realistic scatter), look for the relationship
 *   overtime    quantities that change over time (dQ/dt), run as a simulation
 *   sampling    random outcomes: counts in categories, or numbers from a distribution
 *   unknowns    identify an unknown by running tests and comparing with a reference table
 *   scenario    a case with decisions; each choice leads somewhere
 *   embed       someone else's simulation, with this lab's instructions, data table, questions and report around it
 */
(function (global) {
  "use strict";

  // ---------- Formulas ----------
  const rad = Math.PI / 180;
  // pH during a titration of a monoprotic acid with a strong base, from the charge balance.
  // pKa <= 0 means a strong acid. Concentrations in mol/L, volumes in the same unit as each other.
  function titrationPH(ca, va, cb, vb, pKa) {
    const kw = 1e-14, total = va + vb;
    if (!(total > 0)) return NaN;
    const A = (ca * va) / total, B = (cb * vb) / total, ka = pKa <= 0 ? 1e6 : Math.pow(10, -pKa);
    let lo = -1, hi = 15;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2, h = Math.pow(10, -mid);
      const charge = h + B - kw / h - (A * ka) / (ka + h);
      if (charge > 0) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }
  const FN = {
    sqrt: [1, Math.sqrt], abs: [1, Math.abs], exp: [1, Math.exp], ln: [1, Math.log], log10: [1, Math.log10],
    sin: [1, Math.sin], cos: [1, Math.cos], tan: [1, Math.tan], atan: [1, Math.atan],
    sind: [1, (a) => Math.sin(a * rad)], cosd: [1, (a) => Math.cos(a * rad)], tand: [1, (a) => Math.tan(a * rad)],
    floor: [1, Math.floor], ceil: [1, Math.ceil], round: [1, Math.round], sign: [1, Math.sign],
    min: [-2, Math.min], max: [-2, Math.max], pow: [2, Math.pow],
    clamp: [3, (v, a, b) => Math.max(a, Math.min(b, v))],
    if: [3, (c, a, b) => (c ? a : b)], and: [-2, (...a) => (a.every(Boolean) ? 1 : 0)], or: [-2, (...a) => (a.some(Boolean) ? 1 : 0)],
    // 1 from `start` on, else 0.
    step: [2, (t, start) => (t >= start ? 1 : 0)],
    // 1 during each pulse of `width`, repeating every `every` (0 = once), beginning at `start`.
    pulse: [4, (t, start, width, every) => { if (t < start) return 0; const s = every > 0 ? (t - start) % every : t - start; return s < width ? 1 : 0; }],
    bell: [3, (v, mid, spread) => Math.exp(-((v - mid) * (v - mid)) / (2 * spread * spread))],
    titration: [5, titrationPH]
  };
  const CONST = { pi: Math.PI, e: Math.E };

  const compiled = new Map();
  // Returns f(vars) with f.names (the names it uses). Throws an Error a person can read.
  function compile(src) {
    const text = String(src == null ? "" : src).trim();
    if (compiled.has(text)) return compiled.get(text);
    if (!text) throw new Error("This formula is empty.");
    if (text.length > 600) throw new Error("This formula is too long.");
    const toks = [];
    const re = /\s*(?:(\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?)|([A-Za-z_][A-Za-z0-9_]*)|(<=|>=|==|!=|[-+*/^(),<>]))/y;
    while (re.lastIndex < text.length) {
      const at = re.lastIndex, m = re.exec(text);
      if (!m) { if (!text.slice(at).trim()) break; throw new Error('Unexpected "' + text.slice(at).trim()[0] + '" in the formula.'); }
      toks.push(m[1] != null ? { n: Number(m[1]) } : m[2] ? { id: m[2] } : { op: m[3] });
    }
    let i = 0, depth = 0;
    const names = new Set();
    const isOp = (...ops) => toks[i] && toks[i].op && ops.includes(toks[i].op);
    const need = (op) => { if (!isOp(op)) throw new Error('The formula is missing "' + op + '".'); i++; };
    const bin = (next, table) => function level() {
      let a = next();
      while (toks[i] && toks[i].op && table[toks[i].op]) { const f = table[toks[i++].op], l = a, r = next(); a = (v) => f(l(v), r(v)); }
      return a;
    };
    function atom() {
      if (++depth > 200) throw new Error("This formula is nested too deeply.");
      const t = toks[i++];
      if (!t) throw new Error("The formula stops before it's finished.");
      if (t.n != null) { const n = t.n; return () => n; }
      if (t.id) {
        if (isOp("(")) {
          if (!Object.prototype.hasOwnProperty.call(FN, t.id)) throw new Error('"' + t.id + '" isn\'t a function labs can use.');
          i++;
          const args = [];
          if (!isOp(")")) { args.push(compare()); while (isOp(",")) { i++; args.push(compare()); } }
          need(")");
          const [count, f] = FN[t.id];
          if (count > 0 ? args.length !== count : args.length < -count) throw new Error(t.id + "() needs " + Math.abs(count) + (count < 0 ? " or more" : "") + " value" + (Math.abs(count) === 1 ? "" : "s") + ".");
          return (v) => f(...args.map((a) => a(v)));
        }
        if (Object.prototype.hasOwnProperty.call(CONST, t.id)) { const c = CONST[t.id]; return () => c; }
        names.add(t.id);
        return (v) => (Object.prototype.hasOwnProperty.call(v, t.id) ? v[t.id] : NaN);
      }
      if (t.op === "(") { const a = compare(); need(")"); return a; }
      throw new Error('Unexpected "' + t.op + '" in the formula.');
    }
    function power() { const a = atom(); if (isOp("^")) { i++; const b = unary(); return (v) => Math.pow(a(v), b(v)); } return a; }
    function unary() { if (isOp("-")) { i++; const a = unary(); return (v) => -a(v); } if (isOp("+")) { i++; return unary(); } return power(); }
    const product = bin(unary, { "*": (a, b) => a * b, "/": (a, b) => a / b });
    const sum = bin(product, { "+": (a, b) => a + b, "-": (a, b) => a - b });
    const compare = bin(sum, { "<": (a, b) => +(a < b), ">": (a, b) => +(a > b), "<=": (a, b) => +(a <= b), ">=": (a, b) => +(a >= b), "==": (a, b) => +(a === b), "!=": (a, b) => +(a !== b) });
    const f = compare();
    if (i < toks.length) throw new Error("There's something extra at the end of the formula.");
    f.names = [...names];
    if (compiled.size > 2000) compiled.clear();
    compiled.set(text, f);
    return f;
  }
  const evaluate = (src, vars) => (typeof src === "number" ? src : Number(compile(src)(vars || {})));

  // ---------- Random numbers ----------
  // A repeatable generator (for tests); labs use Math.random, so no two students get the same scatter.
  function seeded(seed) {
    let s = 0;
    for (const c of String(seed)) s = (Math.imul(s ^ c.charCodeAt(0), 2654435761) + 1) | 0;
    return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function normal(rnd) { let u = 0; while (u === 0) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); }

  // ---------- Showing numbers ----------
  function fmt(v, digits) {
    if (typeof v !== "number") return v == null ? "" : String(v);
    if (!Number.isFinite(v)) return "—";
    const d = digits != null && digits !== "" ? Number(digits) : null;
    const out = d != null ? v.toFixed(d) : v === 0 ? "0" : Math.abs(v) >= 1e6 || Math.abs(v) < 1e-3 ? v.toExponential(2) : String(Number(v.toPrecision(4)));
    return out.replace(/^-0(\.0*)?$/, (m) => m.slice(1)).replace(/^-/, "−");
  }
  const withUnit = (label, unit) => label + (unit ? " (" + unit + ")" : "");

  // ---------- Samples ----------
  // A lab with hidden values has several numbered samples; Canvas questions name the sample to use, so students
  // get different answers and Canvas still knows each one.
  const sampleCount = (spec) => (spec.kind === "unknowns" ? (spec.specimens || []).length : (spec.samples || []).length);
  // Sample numbers don't follow the order in the lab file, so "sample 1" isn't always the first specimen listed.
  function sampleOrder(spec) {
    const n = sampleCount(spec), rnd = seeded("order|" + (spec.id || spec.title || "lab")), a = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  // The hidden values for sample number `n` (1, 2, …).
  function sampleValues(spec, n) {
    const c = sampleCount(spec);
    if (!c) return {};
    const at = sampleOrder(spec)[(((Number(n) || 1) - 1) % c + c) % c];
    return spec.kind === "unknowns" ? { specimen: spec.specimens[at] } : { ...spec.samples[at] };
  }

  // Everything a formula can see: constants, hidden values, the inputs, then the working values in order.
  function scope(spec, inputs, sample, extra) {
    const v = Object.assign({}, spec.consts || {}, spec.kind === "unknowns" ? {} : sampleValues(spec, sample));
    (spec.inputs || []).forEach((i) => { v[i.id] = inputs && inputs[i.id] != null ? Number(inputs[i.id]) : Number(i.value); });
    if (extra) Object.assign(v, extra);
    if (spec.kind !== "overtime") (spec.calc || []).forEach((c) => { v[c.id] = evaluate(c.expr, v); });
    return v;
  }
  const defaults = (spec) => Object.fromEntries((spec.inputs || []).map((i) => [i.id, Number(i.value)]));

  // ---------- Experiment ----------
  function scatter(value, noise, v, rnd) {
    if (noise == null || noise === "" || !Number.isFinite(value)) return value;
    const pct = /^\s*([\d.]+)\s*%\s*$/.exec(String(noise));
    const sd = pct ? Math.abs(value) * Number(pct[1]) / 100 : Math.abs(evaluate(noise, v));
    // Kept within 2.5 standard deviations: a wild reading would look like a broken lab.
    let z = normal(rnd); while (Math.abs(z) > 2.5) z = normal(rnd);
    return value + z * sd;
  }
  // One reading: { id: value }, rounded as the instrument would show it.
  function measure(spec, inputs, sample, rnd = Math.random, exact = false) {
    const v = scope(spec, inputs, sample), out = {};
    (spec.outputs || []).forEach((o) => {
      const real = evaluate(o.expr, v);
      let r = exact ? real : scatter(real, o.noise, v, rnd);
      if (o.min != null && o.min !== "" && r < Number(o.min)) r = Number(o.min);
      if (o.max != null && o.max !== "" && r > Number(o.max)) r = Number(o.max);
      out[o.id] = !exact && o.digits != null && o.digits !== "" && Number.isFinite(r) ? Number(r.toFixed(Number(o.digits))) : r;
      v[o.id] = real;
    });
    return out;
  }

  // ---------- Change over time ----------
  // Fourth-order Runge–Kutta. Returns { t: [...], stockId: [...], outputId: [...] }.
  function simulate(spec, inputs, sample, points = 240) {
    const base = scope(spec, inputs, sample), stocks = spec.stocks || [], end = Number(spec.time.end), dt = end / points;
    const rates = stocks.map((s) => compile(s.rate)), calc = (spec.calc || []).map((c) => [c.id, compile(c.expr)]), outs = (spec.outputs || []).map((o) => [o.id, compile(o.expr)]);
    const v = Object.assign({}, base);
    const floor = stocks.map((s) => (s.min != null && s.min !== "" ? Number(s.min) : -Infinity));
    const set = (y, t) => { v.t = t; stocks.forEach((s, i) => { v[s.id] = Math.max(y[i], floor[i]); }); calc.forEach(([id, f]) => { v[id] = f(v); }); };
    const deriv = (y, t) => { set(y, t); return rates.map((f, i) => { const d = Number(f(v)); return y[i] <= floor[i] && d < 0 ? 0 : d; }); };
    const inner = Math.max(1, Math.min(200, Number(spec.time.substeps) || 8)), h = dt / inner;
    v.t = 0;
    let y = [];
    stocks.forEach((s) => { const x0 = evaluate(s.init, v); v[s.id] = x0; y.push(x0); });
    const out = { t: [] };
    stocks.forEach((s) => { out[s.id] = []; }); outs.forEach(([id]) => { out[id] = []; });
    const keep = (t) => { set(y, t); out.t.push(t); stocks.forEach((s) => out[s.id].push(v[s.id])); outs.forEach(([id, f]) => { out[id].push(Number(f(v))); }); };
    keep(0);
    for (let k = 0; k < points; k++) {
      for (let j = 0; j < inner; j++) {
        const t = k * dt + j * h;
        const add = (a, m) => y.map((q, i) => q + a[i] * m);
        // The end of a step is read just inside it, so a pulse that starts there isn't counted twice.
        const k1 = deriv(y, t), k2 = deriv(add(k1, h / 2), t + h / 2), k3 = deriv(add(k2, h / 2), t + h / 2), k4 = deriv(add(k3, h), t + h * (1 - 1e-9));
        y = y.map((q, i) => Math.max(floor[i], q + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])));
      }
      keep((k + 1) * dt);
    }
    return out;
  }
  function readAt(run, id, t) {
    const ts = run.t, ys = run[id];
    if (t <= ts[0]) return ys[0];
    for (let i = 1; i < ts.length; i++) if (t <= ts[i]) { const f = (t - ts[i - 1]) / (ts[i] - ts[i - 1]); return ys[i - 1] + f * (ys[i] - ys[i - 1]); }
    return ys[ys.length - 1];
  }

  // ---------- Sampling ----------
  // draw: { type: "counts", n: expr, categories: [{ id, label, p: expr }] }
  //   or: { type: "numbers", n: expr, shape: "normal" | "uniform" | "skewed", mean: expr, sd: expr, label, unit, digits }
  function chances(spec, v) {
    const p = spec.draw.categories.map((c) => Math.max(0, evaluate(c.p, v))), t = p.reduce((a, b) => a + b, 0);
    return p.map((q) => (t > 0 ? q / t : 0));
  }
  function drawSample(spec, inputs, sample, rnd = Math.random) {
    const v = scope(spec, inputs, sample), d = spec.draw, n = Math.max(1, Math.min(20000, Math.round(evaluate(d.n, v))));
    if (d.type === "numbers") {
      const mean = evaluate(d.mean, v), sd = evaluate(d.sd, v), xs = [];
      for (let i = 0; i < n; i++) xs.push(d.shape === "uniform" ? mean + (rnd() - 0.5) * sd * Math.sqrt(12) : d.shape === "skewed" ? mean - sd - Math.log(1 - rnd()) * sd : mean + sd * normal(rnd));
      const m = xs.reduce((a, b) => a + b, 0) / n, s = n > 1 ? Math.sqrt(xs.reduce((a, b) => a + (b - m) * (b - m), 0) / (n - 1)) : 0;
      return { n, values: xs, mean: m, sd: s };
    }
    const p = chances(spec, v), counts = p.map(() => 0);
    for (let i = 0; i < n; i++) { let r = rnd(), k = 0; while (k < p.length - 1 && r >= p[k]) r -= p[k++]; counts[k]++; }
    return { n, counts };
  }
  // Chi-square for counts against a ratio such as 9:3:3:1, with its p-value.
  function chiSquare(counts, ratio) {
    const n = counts.reduce((a, b) => a + b, 0), t = ratio.reduce((a, b) => a + b, 0);
    if (!(n > 0) || !(t > 0) || ratio.length !== counts.length || ratio.some((r) => !(r > 0))) return null;
    const expected = ratio.map((r) => (n * r) / t), x2 = counts.reduce((a, c, i) => a + ((c - expected[i]) * (c - expected[i])) / expected[i], 0), df = counts.length - 1;
    return { expected, x2, df, p: 1 - gammaP(df / 2, x2 / 2) };
  }
  function lnGamma(z) { const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let y = z, t = z + 5.5; t -= (z + 0.5) * Math.log(t); let s = 1.000000000190015; g.forEach((c) => { s += c / ++y; }); return -t + Math.log(2.5066282746310005 * s / z); }
  function gammaP(a, q) {
    if (!(q > 0)) return 0;
    if (q < a + 1) { let s = 1 / a, d = s, n = a; for (let i = 0; i < 500; i++) { d *= q / ++n; s += d; if (Math.abs(d) < Math.abs(s) * 1e-12) break; } return s * Math.exp(-q + a * Math.log(q) - lnGamma(a)); }
    let b = q + 1 - a, c = 1e300, d = 1 / b, h = d;
    for (let i = 1; i < 500; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const m = d * c; h *= m; if (Math.abs(m - 1) < 1e-12) break; }
    return 1 - Math.exp(-q + a * Math.log(q) - lnGamma(a)) * h;
  }

  // ---------- Best-fit lines ----------
  // Least squares. kind: "line", "origin" (a line through zero) or "curve" (quadratic).
  function fit(points, kind) {
    const pts = points.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])), n = pts.length;
    const xs = new Set(pts.map((p) => p[0])).size;
    if (kind === "origin" ? xs < 1 || !pts.some((p) => p[0]) : kind === "curve" ? xs < 3 : xs < 2) return null;
    const S = (f) => pts.reduce((a, p) => a + f(p[0], p[1]), 0);
    let c;
    if (kind === "origin") c = [0, S((x, y) => x * y) / S((x) => x * x)];
    else {
      const deg = kind === "curve" ? 2 : 1, M = [];
      // Centered and scaled, so large x values don't lose precision.
      const mid = S((x) => x) / n, sc = Math.max(...pts.map((p) => Math.abs(p[0] - mid))) || 1;
      for (let r = 0; r <= deg; r++) { M.push([]); for (let k = 0; k <= deg; k++) M[r].push(S((x) => Math.pow((x - mid) / sc, r + k))); M[r].push(S((x, y) => y * Math.pow((x - mid) / sc, r))); }
      for (let r = 0; r <= deg; r++) {
        let p = r; for (let q = r + 1; q <= deg; q++) if (Math.abs(M[q][r]) > Math.abs(M[p][r])) p = q;
        [M[r], M[p]] = [M[p], M[r]];
        if (Math.abs(M[r][r]) < 1e-12) return null;
        for (let q = 0; q <= deg; q++) if (q !== r) { const f = M[q][r] / M[r][r]; for (let k = r; k <= deg + 1; k++) M[q][k] -= f * M[r][k]; }
      }
      const b = M.map((row, r) => row[deg + 1] / row[r]);
      const a2 = deg === 2 ? b[2] / (sc * sc) : 0, a1 = b[1] / sc - 2 * a2 * mid;
      c = [b[0] - (b[1] / sc) * mid + a2 * mid * mid, a1, a2].slice(0, deg + 1);
    }
    const at = (x) => c.reduce((a, k, i) => a + k * Math.pow(x, i), 0), my = S((x, y) => y) / n;
    const sst = S((x, y) => (y - my) * (y - my)), sse = S((x, y) => (y - at(x)) * (y - at(x)));
    return { c, at, r2: sst > 0 ? Math.max(0, 1 - sse / sst) : 1, n };
  }

  // ---------- Answers ----------
  // A number question's correct answer for a sample; an `answer` can be a number or a formula.
  function answerFor(spec, q, sample) {
    if (q.type === "number") return evaluate(q.answer, scope(spec, defaults(spec), sample));
    if (q.type === "specimen") return (sampleValues(spec, sample).specimen || {}).name;
    return q.answer;
  }
  // How far off a number may be: "5%" or an absolute amount.
  function marginFor(q, answer) {
    const t = String(q.tolerance == null || q.tolerance === "" ? "5%" : q.tolerance), pct = /^\s*([\d.]+)\s*%\s*$/.exec(t);
    return pct ? Math.abs(answer) * Number(pct[1]) / 100 : Math.abs(Number(t)) || 0;
  }
  function parseNumber(t) {
    const s = String(t == null ? "" : t).trim().replace(/−/g, "-").replace(/,/g, "").replace(/\s*[x×*]\s*10\s*\^?\s*([-+]?\d+)$/i, "e$1");
    return s === "" || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s) ? NaN : Number(s);
  }
  function isRight(spec, q, given, sample) {
    if (q.type === "number") { const a = answerFor(spec, q, sample), g = parseNumber(given); return Number.isFinite(g) && Math.abs(g - a) <= marginFor(q, a) + 1e-9; }
    if (q.type === "choice") return Number(given) === Number(q.answer);
    if (q.type === "specimen") return given === answerFor(spec, q, sample);
    return null;
  }
  // Does this answer change with the sample?
  const usesSample = (spec, q) => q.type === "specimen" || (q.type === "number" && sampleCount(spec) > 1 && [...Array(sampleCount(spec)).keys()].some((i) => answerFor(spec, q, i + 1) !== answerFor(spec, q, 1)));

  // ---------- Reading a spec ----------
  const KINDS = {
    experiment: { label: "Experiment", about: "Change something, take readings, find the relationship." },
    overtime: { label: "Change over time", about: "Run a model of something that grows, decays or cycles." },
    sampling: { label: "Chance and sampling", about: "Draw random samples and compare them with what's expected." },
    unknowns: { label: "Identify an unknown", about: "Run tests and match the results to a reference table." },
    scenario: { label: "Decision case", about: "Work through a situation where each choice has consequences." },
    embed: { label: "Existing simulation", about: "Add instructions, a data table, questions and a report around a simulation from another site." }
  };
  const arr = (v) => (Array.isArray(v) ? v : []);
  const str = (v, max = 4000) => String(v == null ? "" : v).slice(0, max);
  const idOf = (t, fallback) => { const s = str(t, 60).trim().replace(/[^A-Za-z0-9_]+/g, "_").replace(/^_+|_+$/g, ""); return /^[A-Za-z_]/.test(s) && s ? s : fallback; };
  const SCENES = ["none", "beaker", "reaction", "pendulum", "circuit", "piston", "cuvette"];

  // Any object → a well-formed spec with every list present. Wrong or missing parts are left for check() to report.
  function normalize(raw) {
    const s = raw && typeof raw === "object" ? raw : {};
    const kind = KINDS[s.kind] ? s.kind : "experiment";
    const q = (x, i, where) => {
      const type = ["choice", "number", "text", "specimen"].includes(x.type) ? x.type : arr(x.options).length ? "choice" : "text";
      const out = { type, prompt: str(x.prompt), why: str(x.why) };
      if (type === "choice") { out.options = arr(x.options).map((o) => str(o, 500)); out.answer = Number(x.answer) || 0; }
      if (type === "number") { out.answer = typeof x.answer === "number" ? x.answer : str(x.answer, 600); out.tolerance = x.tolerance == null ? "5%" : str(x.tolerance, 20); out.unit = str(x.unit, 40); }
      if (type === "text" && x.model) out.model = str(x.model);
      if (where === "analysis" && x.canvas) out.canvas = true;
      return out;
    };
    const out = {
      v: 1, id: str(s.id, 60), kind, title: str(s.title, 200), subject: str(s.subject, 80), minutes: Number(s.minutes) || 45,
      author: str(s.author, 200), license: str(s.license, 80) || "CC BY 4.0", source: str(s.source, 400),
      objectives: arr(s.objectives).map((t) => str(t, 400)).filter(Boolean), background: str(s.background, 12000),
      steps: arr(s.steps).map((t) => str(t, 1000)).filter(Boolean), limits: str(s.limits, 2000),
      prelab: arr(s.prelab).map((x, i) => q(x || {}, i, "prelab")), predict: str(s.predict, 600),
      analysis: arr(s.analysis).map((x, i) => q(x || {}, i, "analysis")), feedback: s.feedback === "all" ? "all" : "", minRows: s.minRows == null ? null : Math.max(0, Math.round(Number(s.minRows) || 0))
    };
    const inputs = () => arr(s.inputs).map((i, k) => ({ id: idOf(i.id, "in" + (k + 1)), label: str(i.label || i.id, 80), unit: str(i.unit, 30), min: Number(i.min), max: Number(i.max), step: Number(i.step), value: Number(i.value),
      ...(arr(i.options).length ? { options: arr(i.options).map((o) => ({ label: str(o.label, 80), value: Number(o.value) })) } : {}) }));
    const outputs = () => arr(s.outputs).map((o, k) => ({ id: idOf(o.id, "out" + (k + 1)), label: str(o.label || o.id, 80), unit: str(o.unit, 30), expr: str(o.expr, 600), noise: str(o.noise, 60), digits: o.digits == null || o.digits === "" ? null : Math.max(0, Math.min(8, Math.round(Number(o.digits)))),
      ...(o.min != null && o.min !== "" ? { min: Number(o.min) } : {}), ...(o.max != null && o.max !== "" ? { max: Number(o.max) } : {}) }));
    const calc = () => arr(s.calc).map((c, k) => ({ id: idOf(c.id, "calc" + (k + 1)), expr: str(c.expr, 600), ...(c.note ? { note: str(c.note, 200) } : {}) }));
    if (["experiment", "overtime", "sampling"].includes(kind)) {
      out.inputs = inputs(); out.calc = calc();
      out.consts = Object.fromEntries(Object.entries(s.consts || {}).filter(([k]) => /^[A-Za-z_]\w*$/.test(k)).map(([k, v]) => [k, Number(v)]));
      out.hidden = arr(s.hidden).map((h, k) => ({ id: idOf(h.id, "hidden" + (k + 1)), label: str(h.label || h.id, 80), unit: str(h.unit, 30) }));
      out.samples = arr(s.samples).map((o) => Object.fromEntries(out.hidden.map((h) => [h.id, Number((o || {})[h.id])])));
      if (!out.hidden.length) out.samples = [];
    }
    if (kind === "experiment") {
      out.outputs = outputs();
      out.graph = { x: str((s.graph || {}).x, 60), y: str((s.graph || {}).y, 60) };
      const sc = s.scene || {};
      out.scene = { type: SCENES.includes(sc.type) ? sc.type : "none", ...Object.fromEntries(Object.entries(sc).filter(([k, v]) => k !== "type" && (typeof v === "string" || typeof v === "number")).map(([k, v]) => [k, str(v, 300)])) };
      if (s.curves && arr(s.curves.lines).length) {
        const c = s.curves, ax = c.x || {};
        out.curves = { title: str(c.title, 120), x: { id: idOf(ax.id, "x"), label: str(ax.label, 80), unit: str(ax.unit, 30), min: Number(ax.min) || 0, max: Number(ax.max) }, y: { label: str((c.y || {}).label, 80), unit: str((c.y || {}).unit, 30), min: Number((c.y || {}).min) || 0, max: Number((c.y || {}).max) },
          lines: arr(c.lines).map((l) => ({ label: str(l.label, 80), expr: str(l.expr, 600), dashed: Boolean(l.dashed) })), ...(c.mark ? { mark: { x: str(c.mark.x, 300), y: str(c.mark.y, 300), label: str(c.mark.label, 80) } } : {}) };
      }
    }
    if (kind === "overtime") {
      const t = s.time || {};
      out.time = { label: str(t.label, 60) || "Time", unit: str(t.unit, 30), end: Number(t.end), substeps: Number(t.substeps) || 8 };
      out.stocks = arr(s.stocks).map((o, k) => ({ id: idOf(o.id, "s" + (k + 1)), label: str(o.label || o.id, 80), unit: str(o.unit, 30), init: str(o.init, 300), rate: str(o.rate, 600), digits: o.digits == null || o.digits === "" ? null : Number(o.digits), ...(o.min != null && o.min !== "" ? { min: Number(o.min) } : {}), ...(o.hide ? { hide: true } : {}) }));
      out.outputs = outputs();
    }
    if (kind === "sampling") {
      const d = s.draw || {};
      out.draw = d.type === "numbers"
        ? { type: "numbers", n: str(d.n, 300), shape: ["normal", "uniform", "skewed"].includes(d.shape) ? d.shape : "normal", mean: str(d.mean, 300), sd: str(d.sd, 300), label: str(d.label, 80), unit: str(d.unit, 30), digits: d.digits == null ? 1 : Number(d.digits) }
        : { type: "counts", n: str(d.n, 300), categories: arr(d.categories).map((c, k) => ({ id: idOf(c.id, "c" + (k + 1)), label: str(c.label, 80), p: str(c.p, 300) })) };
    }
    if (kind === "unknowns") {
      out.noun = str(s.noun, 60) || "sample";
      out.tests = arr(s.tests).map((t, k) => ({ id: idOf(t.id, "t" + (k + 1)), label: str(t.label, 100), how: str(t.how, 600) }));
      out.specimens = arr(s.specimens).map((p) => ({ name: str(p.name, 100), results: Object.fromEntries(out.tests.map((t) => [t.id, str((p.results || {})[t.id], 200)])), ...(p.note ? { note: str(p.note, 400) } : {}) }));
    }
    if (kind === "scenario") {
      out.meters = arr(s.meters).map((m, k) => ({ id: idOf(m.id, "m" + (k + 1)), label: str(m.label, 60), start: Number(m.start) || 0, min: m.min == null ? 0 : Number(m.min), max: m.max == null ? 100 : Number(m.max) }));
      out.nodes = arr(s.nodes).map((n, k) => ({ id: str(n.id || "n" + (k + 1), 40), title: str(n.title, 160), text: str(n.text), ...(n.end ? { end: str(n.end === true ? "end" : n.end, 40) } : {}),
        choices: arr(n.choices).map((c) => ({ text: str(c.text, 500), to: str(c.to, 40), feedback: str(c.feedback, 1200), effects: Object.fromEntries(Object.entries(c.effects || {}).map(([a, b]) => [a, Number(b) || 0])) })) }));
    }
    if (kind === "embed") {
      const e = s.embed || {};
      out.embed = { url: str(e.url, 600), title: str(e.title, 200), credit: str(e.credit, 300), license: str(e.license, 80), height: Math.max(300, Math.min(1000, Number(e.height) || 560)) };
      out.columns = arr(s.columns).map((c, k) => ({ id: idOf(c.id, "col" + (k + 1)), label: str(c.label, 80), unit: str(c.unit, 30), text: Boolean(c.text) }));
      out.graph = { x: str((s.graph || {}).x, 60), y: str((s.graph || {}).y, 60) };
    }
    return out;
  }

  // The ranges to try each input at: its ends, middle and default.
  function inputCases(spec) {
    const vals = (i) => (i.options ? i.options.map((o) => o.value) : [i.min, (i.min + i.max) / 2, i.max]);
    const base = defaults(spec), cases = [base];
    (spec.inputs || []).forEach((i) => vals(i).forEach((v) => cases.push({ ...base, [i.id]: v })));
    // Every corner when there are few inputs, since trouble (such as dividing by zero) hides in combinations.
    if ((spec.inputs || []).length <= 5) (spec.inputs || []).reduce((acc, i) => acc.flatMap((c) => { const v = vals(i); return [v[0], v[v.length - 1]].map((x) => ({ ...c, [i.id]: x })); }), [base]).forEach((c) => cases.push(c));
    return cases;
  }

  // Runs the lab and lists what's wrong. Errors stop an export; warnings don't.
  function check(raw) {
    const s = normalize(raw), errors = [], warnings = [];
    const err = (t) => { if (!errors.includes(t)) errors.push(t); }, warn = (t) => { if (!warnings.includes(t)) warnings.push(t); };
    if (!s.title.trim()) err("Give the lab a title.");
    if (!s.background.trim()) warn("There's no background for students to read first.");
    if (!s.objectives.length) warn("No learning objectives are listed.");
    if (!s.steps.length && s.kind !== "scenario") warn("There's no procedure telling students what to do.");
    const known = new Set([...Object.keys(CONST), ...Object.keys(s.consts || {}), ...(s.hidden || []).map((h) => h.id), ...(s.inputs || []).map((i) => i.id)]);
    const seen = new Set();
    [...(s.inputs || []), ...(s.hidden || []), ...(s.calc || []), ...(s.outputs || []), ...(s.stocks || [])].forEach((o) => {
      if (seen.has(o.id) || Object.prototype.hasOwnProperty.call(s.consts || {}, o.id)) err('Two things are both named "' + o.id + '" in the formulas. Rename one.');
      if (FN[o.id] || CONST[o.id] || (o.id === "t" && s.kind === "overtime")) err('"' + o.id + '" is already used by the lab itself. Rename it.');
      seen.add(o.id);
    });
    const formula = (src, what, names = known) => {
      try { const f = compile(src), bad = f.names.filter((n) => !names.has(n)); if (bad.length) { err(what + ': "' + bad.join('", "') + '" isn\'t defined.'); return false; } return true; }
      catch (e) { err(what + ": " + e.message); return false; }
    };
    (s.inputs || []).forEach((i) => {
      if (i.options) { if (i.options.length < 2 || i.options.some((o) => !Number.isFinite(o.value))) err(i.label + ": give at least two choices, each with a number behind it."); else if (!i.options.some((o) => o.value === i.value)) err(i.label + ": the starting value should be one of its choices."); return; }
      if (![i.min, i.max, i.step, i.value].every(Number.isFinite)) err(i.label + ": fill in the lowest, highest, step and starting values.");
      else if (!(i.max > i.min) || !(i.step > 0)) err(i.label + ": the highest value should be above the lowest, with a step above zero.");
      else if (i.value < i.min || i.value > i.max) err(i.label + ": the starting value is outside its range.");
    });
    Object.entries(s.consts || {}).forEach(([k, v]) => { if (!Number.isFinite(v)) err('The constant "' + k + '" needs a number.'); });
    if ((s.hidden || []).length) {
      if (s.samples.length < 2) err("A lab with hidden values needs at least two samples.");
      else if (s.samples.some((o) => Object.values(o).some((v) => !Number.isFinite(v)))) err("Every sample needs a number for each hidden value.");
      else if (s.samples.length < 4) warn("Only " + s.samples.length + " samples: students sitting together may get the same one. Six or more is better.");
    }

    let ok = true;
    if (s.kind === "experiment") {
      if (!s.inputs.length) err("Add at least one thing students can change.");
      if (!s.outputs.length) err("Add at least one thing students measure.");
      s.calc.forEach((c) => { ok = formula(c.expr, "Working value " + c.id) && ok; known.add(c.id); });
      const afterOutputs = new Set(known);
      s.outputs.forEach((o) => { ok = formula(o.expr, o.label, afterOutputs) && ok; if (o.noise && !/^\s*[\d.]+\s*%\s*$/.test(o.noise)) ok = formula(o.noise, o.label + " scatter", afterOutputs) && ok; afterOutputs.add(o.id); });
      Object.entries(s.scene).forEach(([k, v]) => { if (k !== "type" && k !== "label") formula(v, "Picture setting " + k, afterOutputs); });
      if (s.curves) {
        if (!Number.isFinite(s.curves.x.max) || !Number.isFinite(s.curves.y.max)) err("The curves graph needs a highest value on each axis.");
        const names = new Set([...known, s.curves.x.id]);
        s.curves.lines.forEach((l) => { ok = formula(l.expr, "Curve " + l.label, names) && ok; });
        if (s.curves.mark) { formula(s.curves.mark.x, "The marked point", afterOutputs); formula(s.curves.mark.y, "The marked point", afterOutputs); }
      }
      if (ok && !errors.length) {
        const spread = Object.fromEntries(s.outputs.map((o) => [o.id, new Set()]));
        for (let n = 1; n <= Math.max(1, s.samples.length); n++) inputCases(s).forEach((c) => {
          const r = measure(s, c, n, Math.random, true);
          s.outputs.forEach((o) => {
            if (!Number.isFinite(r[o.id])) err(o.label + " has no value when " + s.inputs.map((i) => i.label + " is " + fmt(c[i.id])).join(", ") + (s.samples.length ? " (sample " + n + ")" : "") + ".");
            else spread[o.id].add(Number(r[o.id].toPrecision(8)));
          });
        });
        s.outputs.forEach((o) => { if (spread[o.id].size === 1) warn(o.label + " never changes, whatever students do."); });
        s.inputs.forEach((i) => {
          const at = (v) => JSON.stringify(measure(s, { ...defaults(s), [i.id]: v }, 1, Math.random, true)), ends = i.options ? i.options.map((o) => o.value) : [i.min, i.value, (i.min + i.max) / 2, i.max];
          if (new Set(ends.map(at)).size === 1) warn("Changing " + i.label + " makes no difference to any reading. That's fine if it's deliberate (a variable students should rule out).");
        });
        s.outputs.forEach((o) => { if (o.noise && o.digits != null) { const r = measure(s, defaults(s), 1, Math.random, true)[o.id]; if (r !== 0 && Math.abs(r) < Math.pow(10, -o.digits)) warn(o.label + " would show as zero with " + o.digits + " decimal place" + (o.digits === 1 ? "" : "s") + "."); } });
      }
      const cols = new Set([...s.inputs, ...s.outputs].map((o) => o.id));
      if (s.graph.x && !cols.has(s.graph.x) || s.graph.y && !cols.has(s.graph.y)) warn("The graph's starting axes don't match a column; students will see the first ones instead.");
    }
    if (s.kind === "overtime") {
      if (!(s.time.end > 0)) err("Say how long the simulation runs.");
      if (!s.stocks.length) err("Add at least one quantity that changes over time.");
      const names = new Set([...known, "t"]);
      const initNames = new Set(known);
      s.stocks.forEach((o) => { ok = formula(o.init, o.label + " at the start", initNames) && ok; initNames.add(o.id); names.add(o.id); });
      s.calc.forEach((c) => { ok = formula(c.expr, "Working value " + c.id, names) && ok; names.add(c.id); });
      s.stocks.forEach((o) => { ok = formula(o.rate, o.label + " rate of change", names) && ok; });
      s.outputs.forEach((o) => { ok = formula(o.expr, o.label, names) && ok; });
      if (ok && !errors.length) {
        for (let n = 1; n <= Math.max(1, s.samples.length) && !errors.length; n++) inputCases(s).forEach((c) => {
          const r = simulate(s, c, n), bad = [...s.stocks, ...s.outputs].find((o) => r[o.id].some((v) => !Number.isFinite(v) || Math.abs(v) > 1e15));
          if (bad) err(bad.label + " grows without limit or has no value when " + (s.inputs.map((i) => i.label + " is " + fmt(c[i.id])).join(", ") || "the lab runs") + ".");
          else {
            // The same run with finer steps should agree.
            const fine = simulate({ ...s, time: { ...s.time, substeps: s.time.substeps * 3 } }, c, n);
            const off = s.stocks.find((o) => { const big = Math.max(...fine[o.id].map(Math.abs)) || 1; return r[o.id].some((v, i) => Math.abs(v - fine[o.id][i]) > big * 0.02); });
            if (off) warn(off.label + " changes too fast for the simulation's time steps, so its values may be off. Use slower rates or a shorter run.");
          }
        });
      }
    }
    if (s.kind === "sampling") {
      s.calc.forEach((c) => { ok = formula(c.expr, "Working value " + c.id) && ok; known.add(c.id); });
      ok = formula(s.draw.n, "Sample size") && ok;
      if (s.draw.type === "counts") {
        if (s.draw.categories.length < 2) err("Add at least two possible outcomes.");
        s.draw.categories.forEach((c) => { ok = formula(c.p, "Chance of " + c.label) && ok; });
      } else { ok = formula(s.draw.mean, "Mean") && ok; ok = formula(s.draw.sd, "Standard deviation") && ok; }
      if (ok && !errors.length) for (let n = 1; n <= Math.max(1, s.samples.length); n++) inputCases(s).forEach((c) => {
        const v = scope(s, c, n), size = evaluate(s.draw.n, v);
        if (!(size >= 1 && size <= 20000)) err("The sample size should stay between 1 and 20,000.");
        if (s.draw.type === "counts") { const p = s.draw.categories.map((k) => evaluate(k.p, v)); if (p.some((q) => !Number.isFinite(q) || q < -1e-9)) err("A chance is negative or has no value for some settings."); else if (!(p.reduce((a, b) => a + b, 0) > 0)) err("The chances add up to zero for some settings."); }
        else if (!Number.isFinite(evaluate(s.draw.mean, v)) || !(evaluate(s.draw.sd, v) >= 0)) err("The mean or standard deviation has no usable value for some settings.");
      });
    }
    if (s.kind === "unknowns") {
      if (s.specimens.length < 2) err("Add at least two possible answers to the reference table.");
      if (!s.tests.length) err("Add at least one test students can run.");
      s.specimens.forEach((p) => { if (!p.name.trim()) err("One row of the reference table has no name."); const gap = s.tests.filter((t) => !p.results[t.id].trim()); if (gap.length) err((p.name || "A row") + " has no result for " + gap.map((t) => t.label).join(", ") + "."); });
      const key = (p) => s.tests.map((t) => p.results[t.id].trim().toLowerCase()).join("|");
      s.specimens.forEach((p, i) => s.specimens.slice(i + 1).forEach((q) => { if (key(p) === key(q)) err(p.name + " and " + q.name + " give the same result on every test, so students can't tell them apart."); }));
    }
    if (s.kind === "scenario") {
      const ids = new Set(s.nodes.map((n) => n.id));
      if (s.nodes.length < 2) err("Add at least two steps to the case.");
      if (ids.size !== s.nodes.length) err("Two steps have the same name.");
      s.nodes.forEach((n) => {
        if (n.end) return;
        if (!n.choices.length) err('"' + (n.title || n.id) + "\" has no choices and isn't marked as an ending, so students would be stuck there.");
        n.choices.forEach((c) => { if (!ids.has(c.to)) err('In "' + (n.title || n.id) + '", the choice "' + c.text.slice(0, 50) + "\" leads to a step that doesn't exist."); Object.keys(c.effects).forEach((k) => { if (!s.meters.some((m) => m.id === k)) err('A choice changes "' + k + "\", which isn't one of the case's measures."); }); });
      });
      if (!s.nodes.some((n) => n.end)) err("Mark at least one step as an ending.");
      if (!errors.length && s.nodes.length) {
        const reach = new Set([s.nodes[0].id]), todo = [s.nodes[0].id], by = Object.fromEntries(s.nodes.map((n) => [n.id, n]));
        while (todo.length) by[todo.pop()].choices.forEach((c) => { if (!reach.has(c.to)) { reach.add(c.to); todo.push(c.to); } });
        s.nodes.filter((n) => !reach.has(n.id)).forEach((n) => warn('No choice leads to "' + (n.title || n.id) + '".'));
        const canEnd = new Set(s.nodes.filter((n) => n.end).map((n) => n.id));
        for (let k = 0; k < s.nodes.length; k++) s.nodes.forEach((n) => { if (n.choices.some((c) => canEnd.has(c.to))) canEnd.add(n.id); });
        s.nodes.filter((n) => !canEnd.has(n.id)).forEach((n) => err('From "' + (n.title || n.id) + "\" there's no way to reach an ending."));
      }
    }
    if (s.kind === "embed") {
      if (!/^https:\/\/[^\s/]+\.[^\s]+/i.test(s.embed.url)) err("Enter the simulation's web address, starting with https://.");
      if (!s.embed.credit.trim()) warn("Say who made the simulation. Most open licenses require it.");
      if (!s.columns.length) warn("There's no data table, so students won't record anything.");
      warn("This simulation is another site's work. Check that it works with a keyboard and a screen reader, and that its license allows your use.");
    }

    const questions = (list, where) => list.forEach((q, i) => {
      const at = where + " question " + (i + 1);
      if (!q.prompt.trim()) err(at + " has no text.");
      if (q.type === "choice") { if (q.options.filter((o) => o.trim()).length < 2) err(at + " needs at least two choices."); else if (!(q.answer >= 0 && q.answer < q.options.length)) err(at + ": mark the correct choice."); }
      if (q.type === "specimen" && s.kind !== "unknowns") err(at + " asks which unknown it is, but this isn't that kind of lab.");
      if (q.type === "number") {
        if (typeof q.answer === "string" && !q.answer.trim()) { err(at + " has no answer."); return; }
        const names = new Set([...Object.keys(CONST), ...Object.keys(s.consts || {}), ...(s.hidden || []).map((h) => h.id), ...(s.inputs || []).map((x) => x.id), ...(s.kind === "overtime" ? [] : (s.calc || []).map((c) => c.id))]);
        if (typeof q.answer === "string" && !formula(q.answer, at, names)) return;
        if (errors.length) return;
        for (let n = 1; n <= Math.max(1, sampleCount(s)); n++) { const a = answerFor(s, q, n); if (!Number.isFinite(a)) { err(at + "'s answer has no value" + (sampleCount(s) ? " for sample " + n : "") + "."); break; } if (a !== 0 && marginFor(q, a) === 0) warn(at + " accepts only the exact answer, which measured data won't give."); }
      }
    });
    questions(s.prelab, "Before-the-lab"); questions(s.analysis, "Analysis");
    if (!s.analysis.length) warn("There are no analysis questions.");
    return { ok: !errors.length, errors, warnings, spec: s };
  }

  // The working table an instructor checks: exact readings (no scatter) across each input's range.
  function sweep(spec, inputId, sample, steps = 6) {
    const i = (spec.inputs || []).find((o) => o.id === inputId);
    if (!i) return [];
    const xs = i.options ? i.options.map((o) => o.value) : [...Array(steps).keys()].map((k) => i.min + ((i.max - i.min) * k) / (steps - 1));
    return xs.map((x) => ({ x, ...measure(spec, { ...defaults(spec), [inputId]: x }, sample, Math.random, true) }));
  }

  // ---------- A lab inside a link ----------
  // The whole lab travels after the # of its address, compressed. Nothing about a lab is stored on a server, and
  // browsers don't send that part of an address to one.
  const b64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const unb64 = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  // Drops empty parts to keep links short.
  function slim(o) {
    if (Array.isArray(o)) return o.map(slim);
    if (o && typeof o === "object") return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, slim(v)]).filter(([, v]) => v !== "" && v !== null && v !== undefined && !(Array.isArray(v) && !v.length) && !(v && typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length)));
    return o;
  }
  async function pack(spec) {
    const bytes = new TextEncoder().encode(JSON.stringify(slim(normalize(spec))));
    return typeof CompressionStream === "function" ? "z" + b64(await through(bytes, new CompressionStream("deflate-raw"))) : "j" + b64(bytes);
  }
  async function unpack(text) {
    const t = String(text || ""), bytes = unb64(t.slice(1));
    const raw = t[0] === "z" ? await through(bytes, new DecompressionStream("deflate-raw")) : bytes;
    return normalize(JSON.parse(new TextDecoder().decode(raw)));
  }

  global.LabEngine = { KINDS, SCENES, FN, compile, evaluate, seeded, fmt, withUnit, sampleCount, sampleValues, scope, defaults, measure, simulate, readAt, chances, drawSample, chiSquare, fit, answerFor, marginFor, parseNumber, isRight, usesSample, normalize, check, sweep, inputCases, pack, unpack, slim, titrationPH };
})(typeof window !== "undefined" ? window : globalThis);
