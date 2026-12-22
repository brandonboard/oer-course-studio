/*
 * The "Describe these images" window: shown before a reader or Canvas export when readings have images with no
 * usable description (alt text). Shared by the Course Studio and Remix & Publish. Plain React (no JSX), so both
 * pages can load it. Descriptions are saved with the course's reader settings (remixSettings.imageAlts) and
 * applied by assets/a11y-cleanup.js when the reader is assembled; the imported text isn't changed.
 */
(function (global) {
  "use strict";
  const React = global.React;
  const h = React.createElement;
  const WHY = {
    missing: "No description.",
    empty: "Marked as decorative in the original, or never described.",
    placeholder: "The description is a file name or placeholder."
  };

  // images: [{ key, where, alt, status, caption, near, blob, src }]
  // onDone(alts): export, with { key: { alt } | { decorative: true } } for the ones filled in. onCancel(): go back.
  function Dialog({ images, onDone, onCancel }) {
    const [draft, setDraft] = React.useState({});
    const [urls] = React.useState(() => images.map((im) => (im.blob ? URL.createObjectURL(im.blob) : im.src || "")));
    const box = React.useRef(null);
    React.useEffect(() => {
      if (box.current) box.current.focus();
      return () => urls.forEach((u) => { if (/^blob:/.test(u)) URL.revokeObjectURL(u); });
    }, []);
    const set = (key, patch) => setDraft((d) => ({ ...d, [key]: { ...(d[key] || {}), ...patch } }));
    const done = (d) => Boolean(d && (d.decorative || String(d.alt || "").trim()));
    const left = images.filter((im) => !done(draft[im.key])).length;
    const finish = () => {
      const out = {};
      images.forEach((im) => {
        const d = draft[im.key];
        if (done(d)) out[im.key] = d.decorative ? { decorative: true } : { alt: String(d.alt).trim() };
      });
      onDone(out);
    };
    return h("div", { className: "fixed inset-0 z-[95] bg-slate-900/60 flex items-center justify-center p-4", "data-image-descriptions": "" },
      h("div", { role: "dialog", "aria-modal": "true", "aria-labelledby": "img-desc-title", ref: box, tabIndex: -1,
        onKeyDown: (e) => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } },
        className: "bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col outline-none text-xs text-slate-800" },
        h("div", { className: "p-4 border-b border-slate-200 space-y-1" },
          h("h2", { id: "img-desc-title", className: "text-base font-bold text-slate-900" },
            images.length === 1 ? "One image needs a description" : images.length + " images need descriptions"),
          h("p", { className: "text-slate-600" },
            "Screen readers read the description aloud, so say what a student needs to learn from the image. If it adds nothing (a border, an icon), tick Decorative.")
        ),
        h("ul", { className: "flex-1 min-h-0 overflow-y-auto p-4 space-y-4" },
          images.map((im, i) => {
            const d = draft[im.key] || {};
            const n = "Image " + (i + 1);
            return h("li", { key: im.key, className: "flex flex-wrap gap-3 border border-slate-200 rounded-lg p-3", "data-describe": im.key },
              h("div", { className: "w-40 shrink-0 flex items-center justify-center bg-slate-50 rounded" },
                urls[i] ? h("img", { src: urls[i], alt: n + ", needs a description", className: "max-h-36 max-w-full" }) : h("span", { className: "text-slate-500 p-2" }, "No preview")),
              h("div", { className: "flex-1 min-w-[220px] space-y-1.5" },
                h("div", { className: "font-semibold text-slate-900" }, n + " · " + im.where),
                h("div", { className: "text-slate-600" }, WHY[im.status] + (im.status === "placeholder" ? " (“" + im.alt.slice(0, 60) + "”)" : "")),
                im.caption || im.near ? h("div", { className: "text-slate-600" }, (im.caption ? "Caption: " + im.caption : "Nearby text: " + im.near)) : null,
                h("label", { className: "block" },
                  h("span", { className: "font-semibold" }, "Description"),
                  h("span", { className: "sr-only" }, " of image " + (i + 1)),
                  h("textarea", { rows: 2, value: d.alt || "", disabled: Boolean(d.decorative), onChange: (e) => set(im.key, { alt: e.target.value }),
                    placeholder: "e.g., Line graph: enrollment rises from 200 in 2019 to 450 in 2024.",
                    className: "mt-0.5 w-full p-2 border border-slate-300 rounded bg-white disabled:bg-slate-100" })),
                h("label", { className: "flex items-center gap-1.5" },
                  h("input", { type: "checkbox", checked: Boolean(d.decorative), onChange: (e) => set(im.key, { decorative: e.target.checked }) }),
                  h("span", null, "Decorative"), h("span", { className: "sr-only" }, " (image " + (i + 1) + ")"))
              )
            );
          })
        ),
        h("div", { className: "p-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2" },
          h("span", { className: "text-slate-600", role: "status", "data-describe-left": "" }, left ? left + " still to describe" : "All described"),
          h("span", { className: "flex flex-wrap gap-2" },
            h("button", { type: "button", "data-describe-cancel": "", onClick: onCancel, className: "px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold" }, "Cancel export"),
            h("button", { type: "button", "data-describe-done": "", onClick: finish,
              className: "px-3 py-1.5 rounded-lg font-bold " + (left ? "border border-slate-300 bg-white text-slate-800" : "bg-indigo-600 text-white") },
              left === images.length ? "Export without descriptions" : left ? "Save and export; leave " + left + " undescribed" : "Save and export")
          )
        )
      )
    );
  }
  global.ImageDescriptions = { Dialog };
})(window);
