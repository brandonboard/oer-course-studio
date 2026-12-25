/*
 * The student's lab: background, bench, notebook, graph, questions and report, drawn from a spec.
 * No framework and no outside scripts, so it loads fast, embeds anywhere and can be saved as one file.
 * Work is kept in the student's own browser; nothing is sent anywhere.
 */
(function (global) {
  "use strict";
  const E = global.LabEngine;
  const fmt = E.fmt, NS = "http://www.w3.org/2000/svg";

  // h("div", { class: "x", onclick: f }, child, …). Text goes in as text, never as HTML.
  function h(tag, attrs, ...kids) {
    const svg = /^(svg|g|path|line|circle|rect|text|tspan|polyline|polygon|ellipse|defs|clipPath)$/.test(tag);
    const el = svg ? document.createElementNS(NS, tag) : document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (!svg && ["value", "checked", "disabled", "selected", "hidden", "htmlFor"].includes(k)) el[k] = v;
      else el.setAttribute(k, v === true ? "" : v);
    });
    kids.flat(9).forEach((c) => { if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c))); });
    return el;
  }
  const fill = (el, ...kids) => { el.replaceChildren(...kids.flat(9).filter((c) => c != null && c !== false).map((c) => (c instanceof Node ? c : document.createTextNode(String(c))))); return el; };
  const paras = (t) => String(t || "").split(/\n\s*\n/).filter((p) => p.trim()).map((p) => h("p", null, p.trim()));
  const calm = () => global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let uid = 0;
  const id = (p) => p + ++uid;

  // ---------- Charts ----------
  const LOOK = [["#0a6356", "", "circle"], ["#b3440f", "7 4", "square"], ["#3b4fa8", "2 4", "triangle"], ["#7a2d73", "9 3 2 3", "diamond"], ["#6b5a00", "4 2", "circle"], ["#1f2d2a", "12 4", "square"]];
  function ticks(lo, hi, n = 6) {
    const raw = (hi - lo) / n, p = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw) || 10 * p, out = [];
    for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : v);
    return { step, out };
  }
  const tickText = (v, step) => (Math.abs(v) >= 1e6 || (v !== 0 && Math.abs(v) < 1e-4) ? v.toExponential(1) : v.toFixed(Math.max(0, Math.min(6, -Math.floor(Math.log10(step) + 1e-9) + (/^2.5/.test((step / Math.pow(10, Math.floor(Math.log10(step)))).toFixed(1)) ? 1 : 0))))).replace("-", "−");
  function mark(shape, x, y, color, r = 4.5) {
    const a = { fill: color, stroke: "#fff", "stroke-width": 1 };
    if (shape === "square") return h("rect", { x: x - r, y: y - r, width: 2 * r, height: 2 * r, ...a });
    if (shape === "triangle") return h("polygon", { points: `${x},${y - r - 1} ${x + r + 1},${y + r} ${x - r - 1},${y + r}`, ...a });
    if (shape === "diamond") return h("polygon", { points: `${x},${y - r - 1.5} ${x + r + 1.5},${y} ${x},${y + r + 1.5} ${x - r - 1.5},${y}`, ...a });
    return h("circle", { cx: x, cy: y, r, ...a });
  }
  // series: [{ label, points: [[x, y]], marks, line, look, thin }]; opts: { x, y (labels), xr, yr ([lo, hi]), alt, guide, W, H }
  function chart(series, opts) {
    const W = opts.W || 640, H = opts.H || 380, L = 66, R = 14, T = 12, B = 50;
    const all = series.flatMap((s) => s.points).filter((p) => p.every(Number.isFinite));
    const range = (k, given) => {
      if (given) return given;
      let lo = Math.min(...all.map((p) => p[k])), hi = Math.max(...all.map((p) => p[k]));
      if (!all.length) return [0, 1];
      // Start at zero unless the data sit far from it.
      if (lo > 0 && lo < hi * 0.6) lo = 0; if (hi < 0 && hi > lo * 0.6) hi = 0;
      if (hi === lo) { hi += Math.abs(hi) || 1; lo -= lo ? Math.abs(lo) * 0.5 : 0; }
      const pad = (hi - lo) * 0.05;
      return [lo === 0 ? 0 : lo - pad, hi === 0 ? 0 : hi + pad];
    };
    const [x0, x1] = range(0, opts.xr), [y0, y1] = range(1, opts.yr);
    const X = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - R), Y = (v) => H - B - ((v - y0) / (y1 - y0)) * (H - T - B);
    const xt = ticks(x0, x1), yt = ticks(y0, y1, 5), clip = id("clip"), t = { "font-size": 13, fill: "#4d5a57", "font-family": "system-ui, sans-serif" };
    return h("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": opts.alt || opts.y + " against " + opts.x },
      h("defs", null, h("clipPath", { id: clip }, h("rect", { x: L, y: T - 6, width: W - L - R + 6, height: H - T - B + 12 }))),
      h("rect", { x: L, y: T, width: W - L - R, height: H - T - B, fill: "#fff" }),
      xt.out.map((v) => [h("line", { x1: X(v), x2: X(v), y1: T, y2: H - B, stroke: "#e3e9e7" }), h("text", { x: X(v), y: H - B + 18, "text-anchor": "middle", ...t }, tickText(v, xt.step))]),
      yt.out.map((v) => [h("line", { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: "#e3e9e7" }), h("text", { x: L - 8, y: Y(v) + 4, "text-anchor": "end", ...t }, tickText(v, yt.step))]),
      h("path", { d: `M${L},${T}V${H - B}H${W - R}`, fill: "none", stroke: "#5a6865", "stroke-width": 1.2 }),
      y0 < 0 && y1 > 0 ? h("line", { x1: L, x2: W - R, y1: Y(0), y2: Y(0), stroke: "#8a9b96" }) : null,
      x0 < 0 && x1 > 0 ? h("line", { x1: X(0), x2: X(0), y1: T, y2: H - B, stroke: "#8a9b96" }) : null,
      h("text", { x: L + (W - L - R) / 2, y: H - 10, "text-anchor": "middle", ...t, "font-weight": 600, fill: "#17211f" }, opts.x),
      h("text", { x: 0, y: 0, transform: `translate(16 ${T + (H - T - B) / 2}) rotate(-90)`, "text-anchor": "middle", ...t, "font-weight": 600, fill: "#17211f" }, opts.y),
      h("g", { "clip-path": `url(#${clip})` }, series.map((s, i) => {
        const [color, dash, shape] = LOOK[(s.look != null ? s.look : i) % LOOK.length], pts = s.points.filter((p) => p.every(Number.isFinite));
        return [s.line ? h("polyline", { points: pts.map((p) => X(p[0]).toFixed(1) + "," + Y(p[1]).toFixed(1)).join(" "), fill: "none", stroke: color, "stroke-width": s.thin ? 1.6 : 2.6, "stroke-dasharray": s.dash != null ? s.dash : dash, opacity: s.thin ? 0.8 : 1 }) : null, s.marks ? pts.map((p) => mark(shape, X(p[0]), Y(p[1]), color)) : null];
      }), opts.guide != null ? h("line", { x1: X(opts.guide), x2: X(opts.guide), y1: T, y2: H - B, stroke: "#17211f", "stroke-width": 1.5, "stroke-dasharray": "3 3" }) : null));
  }
  function legend(series) {
    return h("div", { class: "legend" }, series.map((s, i) => { const [color, dash, shape] = LOOK[(s.look != null ? s.look : i) % LOOK.length];
      return h("span", null, h("svg", { width: 30, height: 14, "aria-hidden": "true" }, s.line ? h("line", { x1: 1, x2: 29, y1: 7, y2: 7, stroke: color, "stroke-width": 2.6, "stroke-dasharray": s.dash != null ? s.dash : dash }) : null, s.marks ? mark(shape, 15, 7, color) : null), s.label); }));
  }
  function bars(items, opts) {
    const W = 640, H = 300, L = 60, B = 58, T = 12, R = 10, hi = Math.max(1e-9, ...items.map((b) => Math.max(b.v, b.e || 0))) * 1.08, yt = ticks(0, hi, 5), w = (W - L - R) / items.length, Y = (v) => H - B - (v / hi) * (H - T - B), t = { "font-size": 13, fill: "#4d5a57", "font-family": "system-ui, sans-serif" };
    const every = Math.ceil(items.length / 10);
    return h("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": opts.alt },
      h("rect", { x: L, y: T, width: W - L - R, height: H - T - B, fill: "#fff" }),
      yt.out.map((v) => [h("line", { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: "#e3e9e7" }), h("text", { x: L - 8, y: Y(v) + 4, "text-anchor": "end", ...t }, tickText(v, yt.step))]),
      items.map((b, i) => [h("rect", { x: L + i * w + (opts.hist ? 0.5 : w * 0.18), y: Y(b.v), width: opts.hist ? w - 1 : w * 0.64, height: Math.max(0, H - B - Y(b.v)), fill: LOOK[0][0] }),
        b.e != null ? h("line", { x1: L + i * w + w * 0.08, x2: L + i * w + w * 0.92, y1: Y(b.e), y2: Y(b.e), stroke: LOOK[1][0], "stroke-width": 3, "stroke-dasharray": "6 3" }) : null,
        i % every === 0 ? h("text", { x: L + i * w + (opts.hist ? 0 : w / 2), y: H - B + 18, "text-anchor": "middle", ...t }, b.label) : null]),
      h("path", { d: `M${L},${T}V${H - B}H${W - R}`, fill: "none", stroke: "#5a6865" }), h("text", { x: L + (W - L - R) / 2, y: H - 12, "text-anchor": "middle", ...t, "font-weight": 600, fill: "#17211f" }, opts.x),
      h("text", { x: 0, y: 0, transform: `translate(15 ${T + (H - T - B) / 2}) rotate(-90)`, "text-anchor": "middle", ...t, "font-weight": 600, fill: "#17211f" }, opts.y));
  }
  function histogram(values, opts) {
    const lo0 = opts.lo != null ? opts.lo : Math.min(...values), hi0 = opts.hi != null ? opts.hi : Math.max(...values), { step } = ticks(lo0, hi0 === lo0 ? lo0 + 1 : hi0, 18), lo = Math.floor(lo0 / step) * step, n = Math.max(1, Math.ceil((hi0 - lo) / step + 1e-9)), c = Array(n).fill(0);
    values.forEach((v) => { c[Math.max(0, Math.min(n - 1, Math.floor((v - lo) / step)))]++; });
    return bars(c.map((v, i) => ({ v, label: tickText(lo + i * step, step) })), { hist: true, ...opts });
  }

  // ---------- Pictures of the equipment ----------
  // Each returns { el, set(values), play() }. Motion runs only for a few seconds after a reading.
  const SCENES = {
    beaker() {
      const fluid = h("rect", { x: 132, width: 136, y: 120, height: 100, rx: 4 }), drop = h("circle", { cx: 200, cy: 58, r: 4, fill: "#6aa7c9", opacity: 0 }), top = h("line", { x1: 132, x2: 268, stroke: "#7fa8b8", "stroke-width": 2 });
      let y = 120;
      return { el: [h("rect", { x: 193, y: 6, width: 14, height: 40, fill: "#eaf3f7", stroke: "#5a6865" }), h("path", { d: "M193,46L198,54H202L207,46Z", fill: "#5a6865" }), fluid, top, h("path", { d: "M124,70H130V224Q130,230 136,230H264Q270,230 270,224V70H276", fill: "none", stroke: "#40504c", "stroke-width": 3 }), [100, 140, 180].map((v) => h("line", { x1: 134, x2: 150, y1: v, y2: v, stroke: "#8a9b96" })), drop],
        set(v) { const lv = Math.max(0.03, Math.min(1, v.level || 0)); y = 228 - lv * 150; fluid.setAttribute("y", y); fluid.setAttribute("height", 228 - y); top.setAttribute("y1", y); top.setAttribute("y2", y); const a = Math.max(0, Math.min(1, v.tint || 0)); fluid.setAttribute("fill", a > 0.01 ? `hsl(${v.hue || 200} 75% ${92 - a * 34}%)` : "#dcebf1"); },
        frame(s) { drop.setAttribute("opacity", 1); drop.setAttribute("cy", 56 + ((s * 1.6) % 1) * (y - 56)); }, rest() { drop.setAttribute("opacity", 0); } };
    },
    reaction() {
      const dots = [...Array(34).keys()].map((i) => h("circle", { cx: 140 + ((i * 53) % 120), cy: 215, r: 2.5 + (i % 3), fill: "#fff", stroke: "#4c8f86", opacity: 0 })), heat = h("rect", { x: 316, width: 10, rx: 3, fill: "#b3440f" });
      let n = 0;
      return { el: [h("rect", { x: 132, y: 92, width: 136, height: 136, rx: 4, fill: "#d6ebe5" }), dots, h("path", { d: "M124,60H130V224Q130,230 136,230H264Q270,230 270,224V60H276", fill: "none", stroke: "#40504c", "stroke-width": 3 }), h("rect", { x: 313, y: 60, width: 16, height: 150, rx: 8, fill: "#fff", stroke: "#40504c", "stroke-width": 2 }), heat, h("circle", { cx: 321, cy: 214, r: 13, fill: "#b3440f", stroke: "#40504c", "stroke-width": 2 })],
        set(v) { n = Math.round(Math.max(0, Math.min(1, v.rate || 0)) * dots.length); const y = 206 - Math.max(0, Math.min(1, (v.temp || 0) / 100)) * 138; heat.setAttribute("y", y); heat.setAttribute("height", 210 - y); this.rest(); },
        frame(s) { dots.forEach((d, i) => { const f = (s * (0.35 + (i % 5) * 0.07) + i * 0.37) % 1; d.setAttribute("cy", 222 - f * 128); d.setAttribute("opacity", i < n ? 1 : 0); }); }, rest() { dots.forEach((d, i) => { d.setAttribute("cy", 222 - ((i * 0.37) % 1) * 128); d.setAttribute("opacity", i < n ? 1 : 0); }); } };
    },
    pendulum() {
      const rod = h("line", { x1: 200, y1: 22, stroke: "#40504c", "stroke-width": 2 }), bob = h("circle", { fill: "#0a6356", stroke: "#074a41", "stroke-width": 2 }), arc = h("line", { x1: 200, y1: 22, stroke: "#8a9b96", "stroke-dasharray": "4 4" });
      let len = 100, amp = 10, T = 2;
      const at = (deg) => { const a = (deg * Math.PI) / 180, x = 200 + len * Math.sin(a), y = 22 + len * Math.cos(a); rod.setAttribute("x2", x); rod.setAttribute("y2", y); bob.setAttribute("cx", x); bob.setAttribute("cy", y); };
      return { el: [h("rect", { x: 130, y: 12, width: 140, height: 10, fill: "#5a6865" }), arc, rod, bob],
        set(v) { len = 26 + Math.max(0, Math.min(1, v.length || 0)) * 165; amp = v.angle || 0; T = Math.max(0.1, v.period || 1); bob.setAttribute("r", 8 + Math.max(0, Math.min(1, v.bob || 0)) * 14); arc.setAttribute("x2", 200); arc.setAttribute("y2", 22 + len); at(amp); },
        frame(s) { at(amp * Math.cos((2 * Math.PI * s) / T)); }, rest() { at(amp); } };
    },
    circuit() {
      const a = h("text", { x: 304, y: 138, "text-anchor": "middle", "font-size": 13, fill: "#17211f", "font-family": "system-ui" }, "A"), needle = h("line", { x1: 304, y1: 130, x2: 304, y2: 108, stroke: "#b3440f", "stroke-width": 2.5 }), volt = h("text", { x: 96, y: 160, "text-anchor": "middle", "font-size": 14, fill: "#17211f", "font-family": "system-ui" }), glow = h("circle", { cx: 200, cy: 52, r: 44, fill: "#ffc53d", opacity: 0 }), bulb = h("g", null, h("circle", { cx: 200, cy: 52, r: 19, fill: "#fff8e0", stroke: "#40504c", "stroke-width": 2.5 }), h("path", { d: "M187,38L213,66M213,38L187,66", stroke: "#40504c", "stroke-width": 2 })), res = h("g", null, h("rect", { x: 168, y: 40, width: 64, height: 24, rx: 4, fill: "#e9dcc3", stroke: "#40504c", "stroke-width": 2.5 }), [180, 194, 208].map((x, i) => h("rect", { x, y: 40, width: 6, height: 24, fill: ["#b3440f", "#7a2d73", "#40504c"][i] })));
      return { el: [h("rect", { x: 96, y: 52, width: 208, height: 150, rx: 6, fill: "none", stroke: "#40504c", "stroke-width": 3 }), h("rect", { x: 72, y: 100, width: 48, height: 44, rx: 5, fill: "#e3f0ed", stroke: "#40504c", "stroke-width": 2.5 }), h("text", { x: 96, y: 127, "text-anchor": "middle", "font-size": 15, "font-weight": 700, fill: "#074a41" }, "+ −"), volt, glow, bulb, res, h("circle", { cx: 304, cy: 124, r: 26, fill: "#fff", stroke: "#40504c", "stroke-width": 2.5 }), needle, a],
        set(v) { volt.textContent = fmt(v.volts, 1) + " V"; const t = ((Math.max(0, Math.min(1, (v.amps || 0) / 0.26)) - 0.5) * 100 * Math.PI) / 180; needle.setAttribute("x2", 304 + 22 * Math.sin(t)); needle.setAttribute("y2", 130 - 22 * Math.cos(t)); glow.setAttribute("opacity", Math.max(0, Math.min(1, v.glow || 0)) * 0.75); bulb.style.display = v.lamp ? "" : "none"; res.style.display = v.lamp ? "none" : ""; }, frame() {}, rest() {} };
    },
    piston() {
      const lid = h("rect", { x: 122, width: 156, height: 12, fill: "#5a6865" }), rod = h("rect", { x: 194, width: 12, y: 4, fill: "#8a9b96" }), gas = h("rect", { x: 124, width: 152 }), dots = [...Array(50).keys()].map(() => h("circle", { r: 3.4, fill: "#0a6356" }));
      let top = 60, n = 20, sp = 1;
      const tri = (v) => { const m = ((v % 2) + 2) % 2; return m > 1 ? 2 - m : m; };
      const place = (s) => dots.forEach((d, i) => { d.setAttribute("cx", 130 + 140 * tri(i * 0.618 + s * sp * (0.35 + (i % 7) * 0.05) * (i % 2 ? 1 : -1))); d.setAttribute("cy", top + 18 + Math.max(4, 226 - top - 24) * tri(i * 0.414 + s * sp * (0.3 + (i % 5) * 0.06))); d.setAttribute("opacity", i < n ? 1 : 0); });
      return { el: [gas, dots, rod, lid, h("path", { d: "M121,20V228H279V20", fill: "none", stroke: "#40504c", "stroke-width": 4 })],
        set(v) { top = 26 + (1 - Math.max(0.05, Math.min(1, v.volume || 0))) * 180; n = Math.max(3, Math.min(50, Math.round(v.count || 20))); const t = Math.max(0, Math.min(1, v.temp || 0)); sp = 0.4 + t * 1.6; lid.setAttribute("y", top); rod.setAttribute("height", Math.max(0, top - 4)); gas.setAttribute("y", top); gas.setAttribute("height", 228 - top); gas.setAttribute("fill", `hsl(${210 - t * 190} 70% 93%)`); place(0); }, frame: place, rest() { place(0); } };
    },
    cuvette() {
      const fluid = h("rect", { y: 76, height: 128 }), glass = h("rect", { y: 50, height: 158, fill: "none", stroke: "#40504c", "stroke-width": 3, rx: 3 }), out = h("rect", { y: 126, height: 16, fill: "#e0b400" });
      return { el: [h("rect", { x: 20, y: 104, width: 56, height: 60, rx: 5, fill: "#5a6865" }), h("text", { x: 48, y: 184, "text-anchor": "middle", "font-size": 13, fill: "#4d5a57" }, "Light"), h("rect", { x: 76, y: 126, width: 110, height: 16, fill: "#e0b400" }), out, fluid, glass, h("rect", { x: 320, y: 100, width: 56, height: 68, rx: 5, fill: "#12231f" }), h("text", { x: 348, y: 188, "text-anchor": "middle", "font-size": 13, fill: "#4d5a57" }, "Detector")],
        set(v) { const w = 26 + (v.width || 1) * 44, x = 200 - w / 2, t = Math.max(0, Math.min(1, v.tint || 0)); fluid.setAttribute("x", x); fluid.setAttribute("width", w); glass.setAttribute("x", x); glass.setAttribute("width", w); fluid.setAttribute("fill", `hsl(${v.hue || 210} 75% ${94 - t * 48}%)`); out.setAttribute("x", 200 + w / 2); out.setAttribute("width", 320 - 200 - w / 2); out.setAttribute("opacity", Math.max(0.06, Math.pow(10, -t * (v.width || 1)))); }, frame() {}, rest() {} };
    }
  };
  function scene(type, alt) {
    const make = SCENES[type];
    if (!make) return null;
    const s = make(); let raf = 0;
    return { el: h("div", { class: "scene" }, h("svg", { viewBox: "0 0 400 240", role: "img", "aria-label": alt }, s.el)), set: (v) => { cancelAnimationFrame(raf); s.set(v); },
      play() { if (calm()) return; cancelAnimationFrame(raf); const t0 = performance.now(); const go = (t) => { const e = (t - t0) / 1000; if (e > 4 || !document.contains(this.el)) return s.rest(); s.frame(e); raf = requestAnimationFrame(go); }; raf = requestAnimationFrame(go); } };
  }

  // ---------- The lab ----------
  const TESTED = "−";
  function hash(t) { let a = 5381; for (let i = 0; i < t.length; i++) a = ((a << 5) + a + t.charCodeAt(i)) | 0; return (a >>> 0).toString(36); }
  const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

  // opts: { sample, preview, link }
  function mount(root, raw, opts = {}) {
    const spec = E.normalize(raw), samples = E.sampleCount(spec), key = "lab_builder_work_" + hash(JSON.stringify(spec));
    const fresh = () => ({ tab: "read", sample: opts.sample ? ((opts.sample - 1) % Math.max(1, samples)) + 1 : samples ? 1 + Math.floor(Math.random() * samples) : 0, inputs: E.defaults(spec), rows: [], runs: [], extra: [], draws: [], tried: {}, out: {}, notes: "", path: [], paths: [], ratio: [], pre: {}, preSeen: {}, ans: {}, ansSeen: {}, predict: "", predicted: false, graph: { x: "", y: "", fit: "", by: "" }, view: "", time: 0, opened: Boolean(opts.preview) });
    let st = fresh(), stored = true;
    if (!opts.preview) try { const t = localStorage.getItem(key); if (t) { st = { ...st, ...JSON.parse(t) }; if (opts.sample) st.sample = ((opts.sample - 1) % Math.max(1, samples)) + 1; } } catch (e) { stored = false; }
    const save = () => { if (opts.preview) return; try { localStorage.setItem(key, JSON.stringify(st)); stored = true; } catch (e) { stored = false; } };
    const live = h("div", { class: "sr", "aria-live": "polite", role: "status" });
    const say = (t) => { live.textContent = ""; setTimeout(() => { live.textContent = t; }, 40); };
    const named = (t) => String(t || "").replace(/\{sample\}/g, st.sample || 1);
    const noun = spec.noun || "sample", Noun = noun[0].toUpperCase() + noun.slice(1);
    const mine = (list) => list.filter((r) => !samples || r.sample === st.sample);

    const body = h("div", { role: "tabpanel", tabindex: "-1" }), tabsEl = h("div", { class: "lab-tabs", role: "tablist", "aria-label": "Parts of this lab" });
    const TABS = [["read", "1. Background"], ["lab", spec.kind === "scenario" ? "2. Case" : "2. Lab"], ["ask", "3. Questions"], ["report", "4. Report"]].filter(([k]) => k !== "ask" || spec.analysis.length);
    TABS.forEach((t, i) => { t[1] = i + 1 + t[1].slice(1); });
    const gated = () => !st.opened && ((spec.predict && !st.predicted) || spec.prelab.some((q, i) => !st.preSeen[i]));
    function go(tab, focus = true) { st.tab = tab; save(); draw(); if (focus) { body.focus({ preventScroll: true }); const top = root.getBoundingClientRect().top; if (top < 0) root.scrollIntoView(); } }
    function draw() {
      const done = { read: (spec.prelab.length || spec.predict) && (!spec.predict || st.predicted) && spec.prelab.every((q, i) => st.preSeen[i]), lab: progress().done, ask: spec.analysis.every((q, i) => String(st.ans[i] == null ? "" : st.ans[i]).trim() !== "") };
      fill(tabsEl, TABS.map(([k, label]) => h("button", { role: "tab", id: "tab-" + k, "aria-selected": String(st.tab === k), tabindex: st.tab === k ? 0 : -1, onclick: () => go(k, false), onkeydown: (e) => { const i = TABS.findIndex((t) => t[0] === k), j = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : null; if (j != null) { e.preventDefault(); go(TABS[(j + TABS.length) % TABS.length][0], false); tabsEl.querySelector("[aria-selected=true]").focus(); } } }, label, done[k] ? h("span", { class: "done" }, "✓", h("span", { class: "sr" }, " (done)")) : null)));
      body.setAttribute("aria-labelledby", "tab-" + st.tab);
      fill(body, { read: readTab, lab: labTab, ask: askTab, report: reportTab }[st.tab]());
    }
    const next = (tab, label) => h("div", { class: "row", style: "margin-top:18px" }, h("button", { class: "main", onclick: () => go(tab) }, label));

    // ----- Questions -----
    function question(q, i, where) {
      const box = where === "pre" ? st.pre : st.ans, seen = where === "pre" ? st.preSeen : st.ansSeen, checks = where === "pre" || spec.feedback === "all", n = id("q"), prompt = named(q.prompt);
      const fb = h("div", { class: "fb" });
      const result = () => {
        if (!seen[i]) return fill(fb);
        if (q.type === "text") return fill(fb, q.model ? h("div", { class: "note" }, h("p", null, h("strong", null, "Compare with: "), q.model)) : null);
        const ok = E.isRight(spec, q, box[i], st.sample);
        fill(fb, h("div", { class: "note " + (ok ? "good" : "warn") }, h("p", null, h("strong", null, ok ? "Correct. " : "Not quite. "), named(q.why))));
      };
      const set = (v) => { box[i] = v; if (seen[i]) { delete seen[i]; result(); } save(); };
      const check = () => { if (String(box[i] == null ? "" : box[i]).trim() === "") { say("Answer the question first."); return fill(fb, h("p", { class: "hint" }, "Answer the question first.")); } seen[i] = true; save(); result(); say(fb.textContent); if (where === "pre") gate(); };
      const label = (where === "pre" ? "" : i + 1 + ". ") + prompt;
      let field;
      if (q.type === "choice" || q.type === "specimen") {
        const os = q.type === "choice" ? q.options.map((o, k) => [String(k), o]) : spec.specimens.map((p) => [p.name, p.name]).sort((a, b) => a[1].localeCompare(b[1]));
        field = q.type === "specimen"
          ? [h("label", { class: "ask", for: n }, label), h("select", { id: n, onchange: (e) => set(e.target.value) }, h("option", { value: "" }, "Choose…"), os.map(([v, t]) => h("option", { value: v, selected: box[i] === v }, t)))]
          : h("fieldset", null, h("legend", null, label), os.map(([v, t]) => h("label", { class: "opt" }, h("input", { type: "radio", name: n, value: v, checked: String(box[i]) === v, onchange: () => set(v) }), h("span", null, t))));
      } else if (q.type === "number") field = [h("label", { class: "ask", for: n }, label), h("div", { class: "row" }, h("input", { id: n, type: "text", inputmode: "decimal", autocomplete: "off", style: "width:9em", value: box[i] || "", oninput: (e) => set(e.target.value) }), q.unit ? h("span", null, q.unit) : null)];
      else field = [h("label", { class: "ask", for: n }, label), h("textarea", { id: n, value: box[i] || "", oninput: (e) => set(e.target.value) })];
      result();
      return h("div", { class: "q" }, field, checks && (q.type !== "text" || q.model) ? h("div", { class: "row", style: "margin-top:8px" }, h("button", { class: "small", onclick: check }, q.type === "text" ? "Compare my answer" : "Check my answer")) : null, fb);
    }

    // ----- Background -----
    let gate = () => {};
    function readTab() {
      const start = h("div", null);
      gate = () => fill(start, gated() ? h("p", { class: "hint" }, [spec.prelab.some((q, i) => !st.preSeen[i]) ? "Check your answer to each question above" : "", spec.predict && !st.predicted ? "save your prediction" : ""].filter(Boolean).join(", and ").replace(/^./, (c) => c.toUpperCase()) + " to open the lab.") : next("lab", spec.kind === "scenario" ? "Start the case" : "Go to the lab"));
      const p = id("p"), saved = h("span", { class: "hint" }, st.predicted ? "Saved. It will appear in your report." : "");
      const area = h("textarea", { id: p, value: st.predict, oninput: (e) => { st.predict = e.target.value; save(); } });
      const out = [
        h("div", { class: "card" }, spec.objectives.length ? [h("h2", null, "What you'll learn"), h("ul", null, spec.objectives.map((o) => h("li", null, o)))] : null, h("h2", null, "Background"), paras(spec.background), spec.limits ? h("div", { class: "note" }, h("p", null, h("strong", null, "About this model. "), spec.limits)) : null, spec.steps.length ? [h("h2", null, "What you'll do"), h("ol", null, spec.steps.map((s) => h("li", null, named(s))))] : null),
        spec.prelab.length || spec.predict ? h("div", { class: "card" }, h("h2", null, "Before you start"), spec.prelab.map((q, i) => question(q, i, "pre")), spec.predict ? h("div", { class: "q" }, h("label", { class: "ask", for: p }, "Your prediction: " + spec.predict), area, h("div", { class: "row", style: "margin-top:8px" }, h("button", { class: "small", onclick: () => { if (!st.predict.trim()) { saved.textContent = "Write a sentence or two first."; return; } st.predicted = true; save(); saved.textContent = "Saved. It will appear in your report."; say(saved.textContent); gate(); } }, "Save my prediction"), saved)) : null) : null, start];
      gate();
      return out;
    }

    // ----- Shared parts of the bench -----
    const optLabel = (i, v) => (i.options ? (i.options.find((o) => o.value === Number(v)) || {}).label || fmt(v) : fmt(Number(v)));
    function control(i, changed) {
      const n = id("in"), name = E.withUnit(i.label, i.unit);
      if (i.options) return h("div", { class: "ctl" }, h("label", { for: n }, name), h("div", null, h("select", { id: n, onchange: (e) => { st.inputs[i.id] = Number(e.target.value); save(); changed(); } }, i.options.map((o) => h("option", { value: o.value, selected: Number(st.inputs[i.id]) === o.value }, o.label)))));
      const put = (v, from) => { const x = Math.max(i.min, Math.min(i.max, i.min + Math.round((Number(v) - i.min) / i.step) * i.step)); st.inputs[i.id] = Number(x.toFixed(8)); if (from !== r) r.value = st.inputs[i.id]; if (from !== b || from === "blur") b.value = st.inputs[i.id]; save(); changed(); };
      const r = h("input", { type: "range", min: i.min, max: i.max, step: i.step, "aria-label": name, oninput: (e) => put(e.target.value, r) });
      const b = h("input", { id: n, type: "number", min: i.min, max: i.max, step: i.step, onchange: (e) => { if (e.target.value === "" || !Number.isFinite(Number(e.target.value))) { b.value = st.inputs[i.id]; return; } put(e.target.value, "blur"); b.value = st.inputs[i.id]; } });
      r.value = b.value = st.inputs[i.id];
      return h("div", { class: "ctl" }, h("div", { class: "ctl-head" }, h("label", { for: n }, name), h("span", { class: "hint" }, fmt(i.min) + " to " + fmt(i.max))), h("div", { class: "row" }, r, b));
    }
    const readout = (items) => h("div", { class: "read" }, items.map(([label, v, unit]) => h("dl", null, h("dt", null, label), h("dd", null, /^\$/.test(unit || "") ? "$" + v : v, (unit || "").replace(/^\$\s*/, "") ? h("small", null, " " + unit.replace(/^\$\s*/, "")) : null))));
    function sampleBar(changed) {
      if (samples < 2) return null;
      const n = id("s");
      return h("div", { class: "card" }, h("div", { class: "row" }, h("label", { for: n }, Noun + " number"), h("select", { id: n, onchange: (e) => { st.sample = Number(e.target.value); save(); changed(); } }, [...Array(samples).keys()].map((k) => h("option", { value: k + 1, selected: st.sample === k + 1 }, k + 1))), h("span", { class: "hint" }, "If a quiz question names a " + noun + ", switch to that one first. Each has its own results.")));
    }
    // Data columns: the lab's own, then the student's calculated ones. Each has a letter for formulas.
    function columns() {
      const base = spec.kind === "embed" ? spec.columns.map((c) => ({ id: c.id, label: c.label, unit: c.unit, text: c.text, type: true }))
        : spec.kind === "overtime" ? [{ id: "run", label: "Run", digits: 0 }, ...spec.inputs.map((i) => ({ id: i.id, label: i.label, unit: i.unit, input: i })), { id: "t", label: spec.time.label, unit: spec.time.unit }, ...shown().map((o) => ({ id: o.id, label: o.label, unit: o.unit, digits: o.digits }))]
          : [...spec.inputs.map((i) => ({ id: i.id, label: i.label, unit: i.unit, input: i })), ...spec.outputs.map((o) => ({ id: o.id, label: o.label, unit: o.unit, digits: o.digits }))];
      return [...base, ...st.extra.map((c) => ({ id: c.id, label: c.label, calc: c.expr }))].map((c, k) => ({ ...c, letter: LETTERS[k] }));
    }
    const shown = () => [...(spec.stocks || []).filter((s) => !s.hide), ...(spec.outputs || [])];
    // A row's value in every column, working through calculated columns in order.
    function values(row, cols) {
      const v = {}, out = {};
      cols.forEach((c) => { let x; if (c.calc) { try { x = E.evaluate(c.calc, v); } catch (e) { x = NaN; } } else x = c.type && !c.text ? E.parseNumber(row.v[c.id]) : row.v[c.id]; out[c.id] = x; v[c.letter] = v[c.letter.toLowerCase()] = Number(x); });
      return out;
    }
    const cell = (c, x) => (c.input ? optLabel(c.input, x) : typeof x === "number" ? fmt(x, c.digits) : x == null ? "" : String(x));

    function notebook() {
      const tableBox = h("div", null), graphBox = h("div", null), addBox = h("div", { hidden: true, class: "note" });
      const redraw = () => { save(); table(); graph(); };
      function table() {
        const cols = columns(), rows = mine(st.rows), need = spec.minRows || 0;
        fill(tableBox, h("h2", null, "Notebook"), need ? h("p", { class: "hint" }, rows.length + " of at least " + need + " readings recorded" + (rows.length >= need ? ". You can take more." : ".")) : null,
          rows.length || spec.kind === "embed" ? h("div", { class: "scroll", tabindex: "0", role: "group", "aria-label": "Table" }, h("table", null, h("caption", { class: "sr" }, "Your recorded data"),
            h("thead", null, h("tr", null, h("th", { scope: "col" }, "#"), cols.map((c) => h("th", { scope: "col", class: "num" }, h("span", { class: "hint" }, c.letter + " "), E.withUnit(c.label, c.unit), c.calc ? [h("br"), h("span", { class: "hint" }, "= " + c.calc), h("button", { class: "plain small", "aria-label": "Remove the column " + c.label, onclick: () => { st.extra = st.extra.filter((x) => x.id !== c.id); redraw(); } }, "Remove")] : null)), h("th", { scope: "col" }, "Graph it"), h("th", { scope: "col" }, h("span", { class: "sr" }, "Delete")))),
            h("tbody", null, rows.map((r, k) => { const v = values(r, cols); return h("tr", null, h("th", { scope: "row" }, k + 1), cols.map((c) => h("td", { class: "num" }, c.type ? h("input", { type: "text", inputmode: c.text ? "text" : "decimal", style: "width:6.5em", "aria-label": c.label + ", row " + (k + 1), value: r.v[c.id] || "", onchange: (e) => { r.v[c.id] = e.target.value; const at = e.relatedTarget; save(); graph(); refreshCalc(); }, }) : h("span", c.calc ? { "data-calc": c.id } : null, cell(c, v[c.id])))),
              h("td", null, h("input", { type: "checkbox", checked: r.on !== false, "aria-label": "Use row " + (k + 1) + " in the graph", onchange: (e) => { r.on = e.target.checked; save(); graph(); } })), h("td", null, h("button", { class: "plain small", "aria-label": "Delete row " + (k + 1), onclick: () => { st.rows.splice(st.rows.indexOf(r), 1); redraw(); say("Row deleted."); } }, "✕"))); })))) : h("p", null, "Nothing recorded yet. Your readings will appear here."),
          h("div", { class: "row", style: "margin-top:10px" }, spec.kind === "embed" ? h("button", { class: "main", onclick: () => { st.rows.push({ sample: st.sample, v: {} }); redraw(); const f = tableBox.querySelectorAll("tbody tr:last-child input"); if (f[0]) f[0].focus(); } }, "+ Add a row") : null, h("button", { onclick: () => { addBox.hidden = !addBox.hidden; if (!addBox.hidden) adder(); } }, "+ Calculated column"), rows.length ? h("button", { onclick: () => copyText([["#", ...cols.map((c) => E.withUnit(c.label, c.unit))], ...rows.map((r, k) => { const v = values(r, cols); return [k + 1, ...cols.map((c) => cell(c, v[c.id]).replace(/−/g, "-"))]; })].map((r) => r.join("\t")).join("\n"), "Copied. You can paste it into a spreadsheet.") }, "Copy the table") : null));
        function refreshCalc() { const all = [...tableBox.querySelectorAll("tbody tr")]; rows.forEach((r, k) => { const v = values(r, cols); all[k].querySelectorAll("[data-calc]").forEach((el) => { el.textContent = cell(cols.find((c) => c.id === el.dataset.calc), v[el.dataset.calc]); }); }); }
      }
      function adder() {
        const a = id("c"), b = id("c"), msg = h("p", { class: "hint", role: "alert" }), cols = columns();
        const name = h("input", { id: a, type: "text", placeholder: "Period squared (s²)" }), form = h("input", { id: b, type: "text", placeholder: "(D/10)^2", autocomplete: "off", spellcheck: "false" });
        fill(addBox, h("p", null, "Use the letters above your columns. For example, " + cols[0].letter + "^2 squares column " + cols[0].letter + ", and 1/" + cols[0].letter + " is one divided by it. You can also use sqrt( ), ln( ), log10( ), sind( ) and pi."),
          h("div", { class: "row" }, h("div", null, h("label", { for: a }, "Column name"), h("br"), name), h("div", null, h("label", { for: b }, "Formula"), h("br"), form), h("button", { class: "main", style: "align-self:end", onclick: () => {
            try { const f = E.compile(form.value), bad = f.names.filter((x) => !cols.some((c) => c.letter === x.toUpperCase() && x.length === 1)); if (bad.length) throw new Error('There\'s no column "' + bad[0] + '".'); st.extra.push({ id: "x" + Date.now().toString(36), label: name.value.trim() || form.value.trim(), expr: form.value.trim() }); addBox.hidden = true; redraw(); say("Column added."); } catch (e) { msg.textContent = e.message; }
          } }, "Add it")), msg);
        name.focus();
      }
      function graph() {
        const cols = columns().filter((c) => !c.text), g = st.graph, rows = mine(st.rows).filter((r) => r.on !== false);
        if (!cols.length) return fill(graphBox);
        const pick = (want, or) => (cols.some((c) => c.id === want) ? want : or);
        const xId = pick(g.x, pick((spec.graph || {}).x, spec.kind === "overtime" ? "t" : cols[0].id)), yId = pick(g.y, pick((spec.graph || {}).y, (cols[cols.findIndex((c) => c.id === xId) + 1] || cols[cols.length - 1]).id));
        const cx = cols.find((c) => c.id === xId), cy = cols.find((c) => c.id === yId), byList = columns().filter((c) => (c.input && c.input.options) || c.id === "run"), by = byList.find((c) => c.id === g.by);
        const all = rows.map((r) => values(r, columns()));
        const groups = by ? [...new Set(all.map((v) => v[by.id]))] : [null];
        const series = [], eqs = [];
        groups.forEach((k, i) => {
          const pts = all.filter((v) => k == null || v[by.id] === k).map((v) => [v[xId], v[yId]]).filter((p) => p.every(Number.isFinite)), label = k == null ? "Your readings" : by.id === "run" ? "Run " + k : cell(by, k);
          if (!pts.length) return;
          series.push({ label, points: pts, marks: true, look: i });
          const f = g.fit && E.fit(pts, g.fit);
          if (f) {
            let lo = Math.min(...pts.map((p) => p[0])), hi = Math.max(...pts.map((p) => p[0])); if (g.fit !== "curve" && lo > 0 && lo < hi * 0.6) lo = 0;
            series.push({ label: "Best fit" + (k == null ? "" : ": " + label), points: [...Array(61).keys()].map((j) => { const x = lo + ((hi - lo) * j) / 60; return [x, f.at(x)]; }), line: true, thin: true, look: i, dash: "" });
            const n = (v) => fmt(Number(v.toPrecision(4))), plus = (v, t) => (v < 0 ? " − " : " + ") + n(Math.abs(v)) + t;
            eqs.push((k == null ? "" : label + ": ") + "y = " + (g.fit === "curve" ? n(f.c[2]) + "x²" + plus(f.c[1], "x") + plus(f.c[0], "") : n(f.c[1]) + "x" + (g.fit === "origin" ? "" : plus(f.c[0], ""))) + ", R² = " + f.r2.toFixed(4));
          } else if (g.fit) eqs.push((k == null ? "" : label + ": ") + "Take more readings at different values to fit a line.");
        });
        const sel = (label, val, list, f) => { const n = id("g"); return h("div", null, h("label", { for: n }, label), h("br"), h("select", { id: n, style: "max-width:15em", onchange: (e) => { f(e.target.value); save(); graph(); const el = document.getElementById(n); (graphBox.querySelector('[data-k="' + label + '"]') || graphBox).focus(); }, "data-k": label }, list.map(([v, t]) => h("option", { value: v, selected: v === val }, t)))); };
        const names = cols.map((c) => [c.id, E.withUnit(c.label, c.unit)]);
        fill(graphBox, h("h2", null, "Graph"), h("div", { class: "row", style: "margin-bottom:10px;align-items:end" }, sel("Horizontal", xId, names, (v) => { g.x = v; }), sel("Vertical", yId, names, (v) => { g.y = v; }), sel("Best fit", g.fit, [["", "None"], ["line", "Straight line"], ["origin", "Line through zero"], ["curve", "Curve (quadratic)"]], (v) => { g.fit = v; }), byList.length ? sel("Group by", by ? by.id : "", [["", "Don't group"], ...byList.map((c) => [c.id, c.label])], (v) => { g.by = v; }) : null),
          series.length ? [chart(series, { x: E.withUnit(cx.label, cx.unit), y: E.withUnit(cy.label, cy.unit), alt: "Graph of " + cy.label + " against " + cx.label + ", " + all.length + " points. The data are in the table above." + (eqs.length ? " " + eqs.join(". ") : "") }), series.length > 1 ? legend(series) : null, eqs.map((t) => h("p", { style: "margin:8px 0 0;font-family:var(--mono);font-size:.92rem" }, t))] : h("p", null, "Record some readings to see them here."));
      }
      table(); graph();
      return { el: [h("div", { class: "card" }, tableBox, addBox), h("div", { class: "card" }, graphBox)], redraw };
    }
    const steps = () => (spec.steps.length ? h("details", { class: "card" }, h("summary", null, h("strong", null, "Procedure")), h("ol", { style: "margin-top:10px" }, spec.steps.map((s) => h("li", null, named(s))))) : null);

    // ----- Benches -----
    function labTab() {
      if (gated()) return h("div", { class: "card" }, h("h2", null, "Start with the background"), h("p", null, "The lab opens once you've answered the questions before the lab" + (spec.predict ? " and saved your prediction." : ".")), h("button", { class: "main", onclick: () => go("read") }, "Go to the background"));
      const end = next(spec.analysis.length ? "ask" : "report", spec.analysis.length ? "Go to the questions" : "Go to your report");
      return [{ experiment, overtime, sampling, unknowns, scenario, embed }[spec.kind](), end];
    }
    function sceneFor() {
      const s = spec.scene;
      return s && s.type !== "none" ? scene(s.type, (s.label || { pendulum: "A pendulum", circuit: "A circuit with a power supply, component and ammeter", piston: "Gas in a cylinder with a movable piston", cuvette: "Light passing through a cuvette to a detector", beaker: "A beaker", reaction: "A reaction in a beaker with a thermometer" }[s.type]) + ", drawn to match your settings") : null;
    }
    function experiment() {
      const pic = sceneFor(), out = h("div", null), curveBox = h("div", null), nb = notebook();
      const show = (r) => fill(out, readout(spec.outputs.map((o) => [o.label, r ? fmt(r[o.id], o.digits) : "– – –", o.unit])));
      const settle = () => {
        show(null);
        const v = E.scope(spec, st.inputs, st.sample); Object.assign(v, E.measure(spec, st.inputs, st.sample, Math.random, true));
        if (pic) pic.set(Object.fromEntries(Object.entries(spec.scene).filter(([k]) => k !== "type" && k !== "label").map(([k, x]) => [k, E.evaluate(x, v)])));
        if (spec.curves) {
          const c = spec.curves, series = c.lines.map((l, i) => ({ label: l.label, look: l.dashed ? i % 2 : i, dash: l.dashed ? "3 5" : "", thin: l.dashed, line: true, points: [...Array(81).keys()].map((k) => { const x = c.x.min + ((c.x.max - c.x.min) * k) / 80; return [x, E.evaluate(l.expr, { ...v, [c.x.id]: x })]; }) }));
          if (c.mark) series.push({ label: c.mark.label || "Now", marks: true, look: 3, points: [[E.evaluate(c.mark.x, v), E.evaluate(c.mark.y, v)]] });
          fill(curveBox, h("h3", null, c.title), chart(series, { x: E.withUnit(c.x.label, c.x.unit), y: E.withUnit(c.y.label, c.y.unit), xr: [c.x.min, c.x.max], yr: [c.y.min, c.y.max], alt: c.title + ". Take a reading to get the exact values." }), legend(series));
        }
      };
      const take = () => { const r = E.measure(spec, st.inputs, st.sample); st.rows.push({ sample: st.sample, v: { ...st.inputs, ...r } }); show(r); if (pic) pic.play(); nb.redraw(); say("Reading " + mine(st.rows).length + ": " + spec.outputs.map((o) => o.label + " " + fmt(r[o.id], o.digits) + " " + o.unit).join(", ")); };
      settle();
      return [sampleBar(() => { settle(); nb.redraw(); }), h("div", { class: "bench", style: "margin-top:14px" }, h("div", null, h("div", { class: "card" }, h("h2", null, "Bench"), pic ? pic.el : null, curveBox, spec.inputs.map((i) => control(i, settle)), out, h("button", { class: "main", onclick: take }, "Take a reading")), steps()), h("div", null, nb.el))];
    }
    function overtime() {
      const quantities = shown(), plot = h("div", null), readBox = h("div", null), nb = notebook(), oneUnit = quantities.length > 1 && new Set(quantities.map((q) => q.unit)).size === 1;
      if (!st.view || (st.view !== "all" && !quantities.some((q) => q.id === st.view))) st.view = oneUnit ? "all" : quantities[0].id;
      const cache = new Map(), result = (r) => { const k = JSON.stringify([r.inputs, r.sample]); if (!cache.has(k)) cache.set(k, E.simulate(spec, r.inputs, r.sample)); return cache.get(k); };
      let raf = 0;
      function paint(upTo = 1) {
        const runs = mine(st.runs).slice(-4), last = runs[runs.length - 1];
        if (!last) return fill(plot, h("h2", null, "Results over time"), h("p", null, "Set up your run, then select Run the model."));
        const cut = (res, q) => { const n = Math.max(2, Math.round(res.t.length * upTo)); return res.t.slice(0, n).map((t, i) => [t, res[q][i]]); };
        const q = quantities.find((o) => o.id === st.view), full = st.view === "all" ? quantities.flatMap((o) => result(last)[o.id]) : runs.flatMap((r) => result(r)[st.view]);
        const differ = spec.inputs.filter((i) => runs.some((r) => r.inputs[i.id] !== runs[0].inputs[i.id]));
        const series = st.view === "all" ? quantities.map((o) => ({ label: o.label, points: cut(result(last), o.id), line: true })) : runs.map((r) => ({ label: "Run " + r.n + (differ.length ? ": " + differ.map((i) => i.label + " " + optLabel(i, r.inputs[i.id])).join(", ") : ""), points: r === last ? cut(result(r), st.view) : result(r).t.map((t, i) => [t, result(r)[st.view][i]]), line: true, look: (r.n - 1) % 6 }));
        let lo = Math.min(...full), hi = Math.max(...full); if (lo > 0 && lo < hi * 0.6) lo = 0; if (hi === lo) hi = lo + 1; hi += (hi - lo) * 0.05;
        const n = id("v");
        fill(plot, h("h2", null, "Results over time"), h("div", { class: "row", style: "margin-bottom:8px" }, h("label", { for: n }, "Show"), h("select", { id: n, onchange: (e) => { st.view = e.target.value; save(); paint(); plot.querySelector("select").focus(); } }, oneUnit ? h("option", { value: "all", selected: st.view === "all" }, "Everything, latest run") : null, quantities.map((o) => h("option", { value: o.id, selected: st.view === o.id }, o.label + (runs.length > 1 ? ", comparing runs" : ""))))),
          chart(series, { x: E.withUnit(spec.time.label, spec.time.unit), y: q ? E.withUnit(q.label, q.unit) : quantities[0].unit || "Value", xr: [0, spec.time.end], yr: [lo, hi], guide: upTo === 1 ? st.time : null, alt: (q ? q.label : "All quantities") + " over time. Use the time slider to read exact values." }), legend(series));
      }
      function reader() {
        const last = mine(st.runs).slice(-1)[0];
        if (!last) return fill(readBox);
        const res = result(last), out = h("div", null), n = id("t"), step = spec.time.end / 240;
        const upd = () => { r.value = b.value = Number(st.time.toFixed(4)); fill(out, readout(quantities.map((o) => [o.label, fmt(E.readAt(res, o.id, st.time), o.digits), o.unit]))); };
        const to = (t) => { st.time = Math.max(0, Math.min(spec.time.end, Number(t) || 0)); save(); upd(); paint(); };
        const r = h("input", { type: "range", min: 0, max: spec.time.end, step, "aria-label": "Read the graph at", oninput: (e) => to(e.target.value) }), b = h("input", { id: n, type: "number", min: 0, max: spec.time.end, step: "any", onchange: (e) => to(e.target.value) });
        const jump = (o, f, w) => h("button", { class: "small", onclick: () => { const i = res[o.id].indexOf(f(...res[o.id])); to(res.t[i]); say(w + " " + o.label + ": " + fmt(res[o.id][i], o.digits) + " " + o.unit + " at " + fmt(res.t[i]) + " " + spec.time.unit); } }, w + " " + o.label.toLowerCase());
        fill(readBox, h("h2", null, "Read run " + last.n), h("div", { class: "ctl" }, h("label", { for: n }, E.withUnit(spec.time.label, spec.time.unit)), h("div", { class: "row" }, r, b)), h("div", { class: "row", style: "margin-bottom:10px" }, h("span", { class: "hint" }, "Go to:"), quantities.map((o) => jump(o, Math.max, "Highest"))), out, h("button", { class: "main", onclick: () => { st.rows.push({ sample: st.sample, v: { run: last.n, ...last.inputs, t: Number(st.time.toPrecision(6)), ...Object.fromEntries(quantities.map((o) => { const v = E.readAt(res, o.id, st.time); return [o.id, o.digits != null ? Number(v.toFixed(o.digits)) : v]; })) } }); nb.redraw(); say("Recorded."); } }, "Record this reading"));
        upd();
      }
      const run = () => {
        const n = mine(st.runs).reduce((a, r) => Math.max(a, r.n), 0) + 1; st.runs.push({ n, sample: st.sample, inputs: { ...st.inputs } }); if (st.runs.length > 60) st.runs.shift(); save(); cancelAnimationFrame(raf); reader(); say("Run " + n + " finished.");
        if (calm()) return paint();
        const t0 = performance.now(), go2 = (t) => { const f = Math.min(1, (t - t0) / 1100); if (!document.contains(plot)) return; paint(f); if (f < 1) raf = requestAnimationFrame(go2); }; raf = requestAnimationFrame(go2);
      };
      paint(); reader();
      return [sampleBar(() => { paint(); reader(); nb.redraw(); }), h("div", { class: "bench", style: "margin-top:14px" }, h("div", null, h("div", { class: "card" }, h("h2", null, "Set up a run"), spec.inputs.map((i) => control(i, () => {})), h("button", { class: "main", onclick: run }, "Run the model")), h("div", { class: "card" }, readBox), steps()), h("div", null, h("div", { class: "card" }, plot), nb.el))];
    }
    function sampling() {
      const d = spec.draw, box = h("div", null), log = h("div", null), counts = d.type === "counts";
      let latest = null;
      const same = () => { const k = JSON.stringify(st.inputs); return mine(st.draws).filter((r) => JSON.stringify(r.inputs) === k); };
      const draw1 = (times) => { for (let i = 0; i < times; i++) { const r = E.drawSample(spec, st.inputs, st.sample); latest = r; st.draws.push({ sample: st.sample, inputs: { ...st.inputs }, n: r.n, ...(counts ? { counts: r.counts } : { mean: r.mean, sd: r.sd }) }); } if (st.draws.length > 2000) st.draws.splice(0, st.draws.length - 2000); save(); paint(); const r = latest; say(counts ? d.categories.map((c, i) => c.label + " " + r.counts[i]).join(", ") : "Mean " + fmt(r.mean, d.digits)); };
      const total = () => d.categories.map((c, i) => mine(st.draws).reduce((a, r) => a + r.counts[i], 0));
      function chi() {
        const out = h("div", null), t = total(), upd = () => { const ratio = d.categories.map((c, i) => E.parseNumber(st.ratio[i])), x = E.chiSquare(t, ratio); fill(out, x ? [h("table", null, h("caption", null, "Observed and expected counts"), h("thead", null, h("tr", null, h("th", { scope: "col" }, "Outcome"), h("th", { scope: "col", class: "num" }, "Observed"), h("th", { scope: "col", class: "num" }, "Expected"))), h("tbody", null, d.categories.map((c, i) => h("tr", null, h("th", { scope: "row" }, c.label), h("td", { class: "num" }, t[i]), h("td", { class: "num" }, fmt(x.expected[i], 1)))))), h("p", { style: "margin-top:10px;font-family:var(--mono)" }, "χ² = " + fmt(x.x2, 2) + ", df = " + x.df + ", p " + (x.p < 0.001 ? "< 0.001" : "= " + x.p.toFixed(3))), Math.min(...x.expected) < 5 ? h("p", { class: "hint" }, "Some expected counts are below 5, so this result isn't reliable. Collect more data.") : null] : h("p", { class: "hint" }, "Enter a number for each outcome to compare your totals with that ratio.")); };
        const w = h("div", { class: "card" }, h("h2", null, "Compare with a ratio"), h("div", { class: "row", style: "margin-bottom:12px" }, d.categories.map((c, i) => { const n = id("r"); return h("div", null, h("label", { for: n }, c.label), h("br"), h("input", { id: n, type: "text", inputmode: "decimal", style: "width:5em", value: st.ratio[i] || "", oninput: (e) => { st.ratio[i] = e.target.value; save(); upd(); } })); })), out); upd(); return w;
      }
      const lower = h("div", null);
      function paint() {
        const all = mine(st.draws), now = same();
        if (counts) {
          const t = total(), n = t.reduce((a, b) => a + b, 0);
          fill(box, h("h2", null, "Totals for all your draws"), n ? [bars(d.categories.map((c, i) => ({ label: c.label, v: t[i] })), { x: "Outcome", y: "Count", alt: "Bar chart of totals. The numbers are in the table below." }), h("div", { class: "scroll", tabindex: "0", role: "group", "aria-label": "Table" }, h("table", null, h("caption", { class: "sr" }, "Totals"), h("thead", null, h("tr", null, h("th", { scope: "col" }, "Outcome"), h("th", { scope: "col", class: "num" }, "Count"), h("th", { scope: "col", class: "num" }, "Percent"))), h("tbody", null, d.categories.map((c, i) => h("tr", null, h("th", { scope: "row" }, c.label), h("td", { class: "num" }, t[i]), h("td", { class: "num" }, fmt((100 * t[i]) / n, 1) + "%"))), h("tr", null, h("th", { scope: "row" }, "Total"), h("td", { class: "num" }, n), h("td", { class: "num" }, "100%")))))] : h("p", null, "No data yet."));
        } else {
          const means = now.map((r) => r.mean), avg = means.reduce((a, b) => a + b, 0) / means.length, sd = means.length > 1 ? Math.sqrt(means.reduce((a, b) => a + (b - avg) * (b - avg), 0) / (means.length - 1)) : NaN;
          fill(box, latest ? [h("h2", null, "Your latest sample"), histogram(latest.values, { x: E.withUnit(d.label, d.unit), y: "Number", alt: "Histogram of the latest sample of " + latest.n }), readout([["Sample size", latest.n], ["Sample mean", fmt(latest.mean, d.digits), d.unit], ["Sample SD", fmt(latest.sd, d.digits), d.unit]])] : [h("h2", null, "Your latest sample"), h("p", null, "Draw a sample to see it here.")],
            means.length > 1 ? [h("h2", null, "Means of your " + means.length + " samples with these settings"), histogram(means, { x: "Sample mean" + (d.unit ? " (" + d.unit + ")" : ""), y: "Number of samples", alt: "Histogram of " + means.length + " sample means" }), readout([["Mean of the means", fmt(avg, 2), d.unit], ["SD of the means", fmt(sd, 2), d.unit]])] : null);
        }
        const recent = all.slice(-10).reverse();
        fill(log, h("h2", null, "Notebook"), spec.minRows ? h("p", { class: "hint" }, all.length + " of at least " + spec.minRows + " draws recorded.") : null, all.length ? [h("div", { class: "scroll", tabindex: "0", role: "group", "aria-label": "Table" }, h("table", null, h("caption", null, all.length > 10 ? "Latest 10 of " + all.length + " draws" : "Your draws"), h("thead", null, h("tr", null, h("th", { scope: "col" }, "#"), h("th", { scope: "col", class: "num" }, "Size"), (counts ? d.categories.map((c) => c.label) : ["Mean", "SD"]).map((t) => h("th", { scope: "col", class: "num" }, t)))), h("tbody", null, recent.map((r, i) => h("tr", null, h("th", { scope: "row" }, all.length - i), h("td", { class: "num" }, r.n), (counts ? r.counts : [fmt(r.mean, d.digits), fmt(r.sd, d.digits)]).map((v) => h("td", { class: "num" }, v))))))), h("button", { class: "small", style: "margin-top:10px", onclick: () => { st.draws = st.draws.filter((r) => samples && r.sample !== st.sample); latest = null; save(); paint(); say("Cleared."); } }, "Clear my draws")] : h("p", null, "Each draw will be listed here."));
        fill(lower, counts && all.length ? chi() : null);
      }
      paint();
      return [sampleBar(() => { latest = null; paint(); }), h("div", { class: "bench", style: "margin-top:14px" }, h("div", null, h("div", { class: "card" }, h("h2", null, "Set up a draw"), spec.inputs.map((i) => control(i, () => { if (!counts) paint(); })), h("div", { class: "row" }, h("button", { class: "main", onclick: () => draw1(1) }, "Draw one sample"), h("button", { onclick: () => draw1(counts ? 10 : 25) }, "Draw " + (counts ? 10 : 25) + " more"))), h("div", { class: "card" }, log), steps()), h("div", null, h("div", { class: "card" }, box), lower))];
    }
    function unknowns() {
      const wrap = h("div", null);
      function paint(focus) {
        const s = E.sampleValues(spec, st.sample).specimen, tried = st.tried[st.sample] || [], out = st.out[st.sample] || [], n = id("n");
        fill(wrap, h("div", { class: "card" }, h("h2", null, "Tests for " + noun + " " + st.sample), h("p", { class: "hint" }, tried.length ? tried.length + " of " + spec.tests.length + " tests run: " + tried.map((t) => spec.tests.find((x) => x.id === t).label).join(", then ") : "Choose your first test."),
          h("div", { class: "tests" }, spec.tests.map((t) => h("div", { class: "test" }, h("h3", null, t.label), h("p", null, t.how), tried.includes(t.id) ? h("p", { class: "res", tabindex: "-1", "data-t": t.id }, s.results[t.id]) : h("button", { onclick: () => { st.tried[st.sample] = [...tried, t.id]; save(); paint(t.id); say(t.label + ": " + s.results[t.id]); } }, "Run this test"))))),
          h("div", { class: "card" }, h("h2", null, "Reference table"), h("p", { class: "hint" }, "Rule out a row when a result doesn't match."), h("div", { class: "scroll", tabindex: "0", role: "group", "aria-label": "Table" }, h("table", null, h("caption", { class: "sr" }, "Expected results for each possibility"), h("thead", null, h("tr", null, h("th", { scope: "col" }, "Rule out"), h("th", { scope: "col" }, "Name"), spec.tests.map((t) => h("th", { scope: "col" }, t.label)))), h("tbody", null, [...spec.specimens].sort((a, b) => a.name.localeCompare(b.name)).map((p) => h("tr", { class: out.includes(p.name) ? "out" : null }, h("td", null, h("input", { type: "checkbox", checked: out.includes(p.name), "aria-label": "Rule out " + p.name, onchange: (e) => { st.out[st.sample] = e.target.checked ? [...out, p.name] : out.filter((x) => x !== p.name); save(); const at = p.name; paint(); [...wrap.querySelectorAll("input[type=checkbox]")].find((c) => c.getAttribute("aria-label") === "Rule out " + at).focus(); } })), h("th", { scope: "row" }, p.name), spec.tests.map((t) => h("td", null, p.results[t.id])))))))),
          h("div", { class: "card" }, h("label", { for: n }, "Your notes"), h("textarea", { id: n, value: st.notes, oninput: (e) => { st.notes = e.target.value; save(); } })));
        if (focus) { const el = wrap.querySelector('[data-t="' + focus + '"]'); if (el) el.focus({ preventScroll: true }); }
      }
      paint();
      return [sampleBar(() => paint()), h("div", { style: "margin-top:14px" }, wrap), steps()];
    }
    function scenario() {
      const wrap = h("div", null), by = Object.fromEntries(spec.nodes.map((n) => [n.id, n]));
      const meters = () => { const v = Object.fromEntries(spec.meters.map((m) => [m.id, m.start])); st.path.forEach((p) => { const c = by[p.at] && by[p.at].choices[p.pick]; if (c) Object.entries(c.effects).forEach(([k, e]) => { const m = spec.meters.find((x) => x.id === k); if (m) v[k] = Math.max(m.min, Math.min(m.max, v[k] + e)); }); }); return v; };
      function paint(focus) {
        const last = st.path[st.path.length - 1], prev = last && by[last.at] && by[last.at].choices[last.pick], node = prev ? by[prev.to] : spec.nodes[0], v = meters();
        const title = h("h2", { tabindex: "-1" }, node.title);
        fill(wrap, spec.meters.length ? h("div", { class: "card row", style: "gap:24px" }, spec.meters.map((m) => h("div", { class: "meter" }, h("div", { class: "ctl-head" }, h("strong", null, m.label), h("span", null, v[m.id])), h("div", { class: "bar", "aria-hidden": "true" }, h("span", { style: "width:" + (100 * (v[m.id] - m.min)) / (m.max - m.min || 1) + "%" }))))) : null,
          h("div", { class: "card" }, prev && prev.feedback ? h("div", { class: "note" }, h("p", null, h("strong", null, "You chose: "), prev.text), h("p", null, prev.feedback)) : null, title, paras(node.text),
            node.end ? [h("div", { class: "note good" }, h("p", null, h("strong", null, "That's the end of this path. "), "You made " + st.path.length + " choice" + (st.path.length === 1 ? "" : "s") + ".")), h("button", { onclick: () => { st.path = []; save(); paint(true); } }, "Try the case again")]
              : h("div", { class: "choices" }, node.choices.map((c, k) => h("button", { onclick: () => { st.path.push({ at: node.id, pick: k }); if (by[c.to].end) st.paths.push([...st.path]); save(); paint(true); } }, c.text)))));
        if (focus) title.focus({ preventScroll: true });
      }
      paint();
      return wrap;
    }
    function embed() {
      const e = spec.embed, nb = notebook();
      return [h("div", { class: "card" }, h("h2", null, e.title || "Simulation"), /^https:\/\//i.test(e.url) ? h("iframe", { class: "embed-frame", src: e.url, title: e.title || "Simulation", height: e.height, allow: "fullscreen", loading: "lazy", referrerpolicy: "no-referrer" }) : null, h("p", { class: "hint", style: "margin:8px 0 0" }, e.credit ? "Simulation by " + e.credit + (e.license ? ", licensed " + e.license : "") + ". " : "", /^https:\/\//i.test(e.url) ? h("a", { href: e.url, target: "_blank", rel: "noopener" }, "Open the simulation in a new tab") : null)), h("div", { style: "margin-top:14px" }, nb.el), steps()];
    }

    // ----- Questions and report -----
    function askTab() {
      return [h("div", { class: "card" }, h("h2", null, "Questions"), samples > 1 ? h("p", { class: "hint" }, "Answer these for " + noun + " " + st.sample + ".") : null, spec.analysis.map((q, i) => question(q, i, "ask"))), next("report", "Go to your report")];
    }
    function progress() {
      const need = spec.minRows || 0;
      if (spec.kind === "scenario") return { have: st.paths.length, done: st.paths.length > 0, text: st.paths.length ? "Finished the case " + st.paths.length + " time" + (st.paths.length === 1 ? "" : "s") + "." : "The case isn't finished." };
      const have = spec.kind === "sampling" ? mine(st.draws).length : spec.kind === "unknowns" ? (st.tried[st.sample] || []).length : mine(st.rows).length, what = spec.kind === "sampling" ? "draws" : spec.kind === "unknowns" ? "tests" : "readings";
      return { have, done: have >= Math.max(1, need), text: have + " " + what + (need ? " (at least " + need + " needed)" : "") + "." };
    }
    function answerText(q, v) { if (v == null || String(v).trim() === "") return "(not answered)"; return q.type === "choice" ? q.options[Number(v)] : String(v) + (q.type === "number" && q.unit ? " " + q.unit : ""); }
    function reportBody(withGraph) {
      const parts = [], sec = (t, ...k) => parts.push(h("h3", null, t), ...k.flat());
      parts.push(h("p", null, (samples > 1 ? Noun + " " + st.sample + ". " : "") + progress().text + " " + new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) + "."));
      if (spec.prelab.length) sec("Before the lab", h("ol", null, spec.prelab.map((q, i) => h("li", null, named(q.prompt), h("br"), h("strong", null, answerText(q, st.pre[i])), q.type !== "text" && st.pre[i] != null ? (E.isRight(spec, q, st.pre[i], st.sample) ? " (correct)" : " (not correct)") : ""))));
      if (spec.predict) sec("Prediction", h("p", null, h("em", null, spec.predict)), h("p", null, st.predict || "(none written)"));
      if (["experiment", "overtime", "embed"].includes(spec.kind)) {
        const cols = columns(), rows = mine(st.rows);
        sec("Data", rows.length ? h("div", { class: "scroll", tabindex: "0", role: "group", "aria-label": "Table" }, h("table", { border: "1" }, h("thead", null, h("tr", null, h("th", { scope: "col" }, "#"), cols.map((c) => h("th", { scope: "col" }, E.withUnit(c.label, c.unit) + (c.calc ? " [" + c.letter + " = " + c.calc + "]" : ""))))), h("tbody", null, rows.map((r, k) => { const v = values(r, cols); return h("tr", null, h("th", { scope: "row" }, k + 1), cols.map((c) => h("td", { class: "num" }, cell(c, v[c.id])))); })))) : h("p", null, "No data recorded."));
        if (rows.length) { const nb = notebook().el[1]; const c = nb.querySelector("svg.chart"), eq = [...nb.querySelectorAll('p[style*="mono"]')].map((p) => p.textContent); if (c && withGraph) sec("Graph", h("p", null, c.getAttribute("aria-label").split(". ")[0] + "."), c); if (eq.length) parts.push(h("p", null, "Best fit: " + eq.join("; "))); }
      }
      if (spec.kind === "sampling") { const all = mine(st.draws), d = spec.draw; if (d.type === "counts") { const t = d.categories.map((c, i) => all.reduce((a, r) => a + r.counts[i], 0)), x = E.chiSquare(t, d.categories.map((c, i) => E.parseNumber(st.ratio[i]))); sec("Data", h("table", { border: "1" }, h("thead", null, h("tr", null, h("th", { scope: "col" }, "Outcome"), h("th", { scope: "col" }, "Total count"))), h("tbody", null, d.categories.map((c, i) => h("tr", null, h("th", { scope: "row" }, c.label), h("td", { class: "num" }, t[i]))))), x ? h("p", null, "Compared with " + st.ratio.slice(0, t.length).join(":") + ": χ² = " + fmt(x.x2, 2) + ", df = " + x.df + ", p " + (x.p < 0.001 ? "< 0.001" : "= " + x.p.toFixed(3))) : null); }
        else { const by = new Map(); all.forEach((r) => { if (!by.has(r.n)) by.set(r.n, []); by.get(r.n).push(r.mean); }); sec("Data", h("table", { border: "1" }, h("thead", null, h("tr", null, ["Sample size", "Samples drawn", "Mean of the means", "SD of the means"].map((t) => h("th", { scope: "col" }, t)))), h("tbody", null, [...by].map(([n, m]) => { const a = m.reduce((p, q) => p + q, 0) / m.length; return h("tr", null, h("th", { scope: "row" }, n), h("td", { class: "num" }, m.length), h("td", { class: "num" }, fmt(a, 2)), h("td", { class: "num" }, m.length > 1 ? fmt(Math.sqrt(m.reduce((p, q) => p + (q - a) * (q - a), 0) / (m.length - 1)), 2) : "—")); })))); } }
      if (spec.kind === "unknowns") { const s = E.sampleValues(spec, st.sample).specimen, tried = st.tried[st.sample] || []; sec("Tests, in the order you ran them", tried.length ? h("ol", null, tried.map((t) => h("li", null, spec.tests.find((x) => x.id === t).label + ": ", h("strong", null, s.results[t])))) : h("p", null, "No tests run."), st.out[st.sample] && st.out[st.sample].length ? h("p", null, "Ruled out: " + st.out[st.sample].join(", ")) : null, st.notes ? h("p", null, "Notes: " + st.notes) : null); }
      if (spec.kind === "scenario") { const by = Object.fromEntries(spec.nodes.map((n) => [n.id, n])); const list = st.paths.length ? st.paths : st.path.length ? [st.path] : []; sec("Your decisions", list.length ? list.slice(-3).map((p, k) => [h("p", null, h("strong", null, list.length > 1 ? "Attempt " + (Math.max(0, list.length - 3) + k + 1) : "Your path")), h("ol", null, p.map((s) => h("li", null, by[s.at].title + ": " + by[s.at].choices[s.pick].text)), h("li", null, "Ended at: " + by[by[p[p.length - 1].at].choices[p[p.length - 1].pick].to].title))]) : h("p", null, "The case hasn't been started.")); }
      if (spec.analysis.length) sec("Questions", h("ol", null, spec.analysis.map((q, i) => h("li", null, named(q.prompt), h("br"), h("strong", null, answerText(q, st.ans[i]))))));
      return parts;
    }
    const status = h("p", { class: "hint", role: "status" });
    async function copyText(text, msg, html) {
      try { if (html && global.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([text], { type: "text/plain" }) })]); else await navigator.clipboard.writeText(text); say(msg); status.textContent = msg; return true; }
      catch (e) {
        // Some pages that embed a lab block the clipboard; selecting and copying still works there.
        const box = h("div", { style: "position:fixed;left:-9999px;top:0;white-space:pre-wrap", contenteditable: "true" }); if (html) box.innerHTML = html; else box.textContent = text;
        document.body.append(box); const sel = getSelection(); sel.removeAllRanges(); const r = document.createRange(); r.selectNodeContents(box); sel.addRange(r); let ok = false; try { ok = document.execCommand("copy"); } catch (x) { ok = false; } sel.removeAllRanges(); box.remove();
        status.textContent = ok ? msg : "Your browser blocked copying here. Open the lab in a new tab and try again, or download the report."; say(status.textContent); return ok;
      }
    }
    function reportTab() {
      const missing = [];
      if (!progress().done) missing.push(progress().text);
      const blank = spec.analysis.filter((q, i) => String(st.ans[i] == null ? "" : st.ans[i]).trim() === "").length;
      if (blank) missing.push(blank + " question" + (blank === 1 ? " isn't" : "s aren't") + " answered yet.");
      const content = h("div", { class: "report" }, h("h2", null, spec.title), reportBody(true));
      const htmlOf = (graph) => { const d = h("div", null, h("h2", null, "Lab report: " + spec.title), reportBody(graph)); d.querySelectorAll("[class]").forEach((e) => { if (!graph || !e.closest("svg")) e.removeAttribute("class"); }); return d; };
      const file = () => { const doc = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Lab report: ' + spec.title.replace(/[<&>]/g, "") + '</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:800px;margin:30px auto;padding:0 16px}table{border-collapse:collapse}th,td{padding:4px 8px;border:1px solid #999}svg{max-width:100%}</style></head><body>' + htmlOf(true).outerHTML + "</body></html>"; download(new Blob([doc], { type: "text/html" }), "lab-report-" + (spec.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "lab") + ".html"); status.textContent = "Downloaded."; };
      status.textContent = "";
      return [missing.length ? h("div", { class: "note warn no-print" }, h("p", null, h("strong", null, "Before you turn it in: "), missing.join(" "))) : null,
        h("div", { class: "card no-print" }, h("h2", null, "Turn it in"), h("p", null, "Copy your report, then paste it into the assignment your instructor set up. To include the graph, print the report to a PDF and attach that instead."), h("div", { class: "row" }, h("button", { class: "main", onclick: () => { const d = htmlOf(false); document.body.append(d); const t = d.innerText; d.remove(); copyText(t, "Copied. Paste it into your assignment.", d.innerHTML); } }, "Copy my report"), h("button", { onclick: () => global.print() }, "Print or save as PDF"), h("button", { onclick: file }, "Download as a web page")), status),
        h("div", { class: "card" }, content)];
    }

    const again = h("button", { class: "plain small no-print", onclick: () => { if (!global.confirm("Erase your work on this lab and start over?")) return; const s = st.sample; st = fresh(); if (samples) st.sample = s; save(); draw(); } }, "Start over");
    fill(root, h("div", { class: "lab" }, live, h("header", { class: "lab-head" }, h("div", null, h("h1", null, spec.title || "Untitled lab"), h("div", { class: "lab-meta" }, [spec.subject, spec.minutes ? "About " + spec.minutes + " minutes" : ""].filter(Boolean).join(" · ")), opts.link ? h("div", { class: "lab-meta" }, "Work you do here won't carry over to a new tab, so choose one before you start.") : null), h("div", { class: "row no-print" }, opts.link ? h("a", { class: "btn", href: opts.link, target: "_blank", rel: "noopener" }, "Open in a new tab") : null, again)), tabsEl, body,
      h("footer", { class: "hint", style: "margin-top:28px;border-top:1px solid var(--line);padding-top:12px" }, [spec.author ? "By " + spec.author + ". " : "", spec.license ? "Licensed " + spec.license + ". " : "", spec.source ? spec.source + " " : "", opts.preview ? "" : stored ? "Your work is saved in this browser only. Turn in your report before you clear your browser or change computers." : "Your browser isn't saving your work here. Finish in one sitting, or open the lab in a new tab."].join(""))));
    draw();
    return { destroy: () => fill(root), state: () => st, go };
  }
  function download(blob, name) { const a = h("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }

  global.LabPlayer = { mount, h, fill, chart, legend, download };
})(typeof window !== "undefined" ? window : globalThis);
