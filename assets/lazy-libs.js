/*
 * Loads the larger file libraries only when they're needed (reading a Word or PDF file, building a
 * zip), instead of on every visit. window.needLib("jszip" | "mammoth" | "pdfjs") returns a promise
 * that resolves once the library is ready; a second call reuses the first load.
 */
(function (global) {
  "use strict";
  const CDN = "https://cdnjs.cloudflare.com/ajax/libs/";
  const LIBS = {
    jszip: { src: CDN + "jszip/3.10.1/jszip.min.js", ready: () => global.JSZip },
    mammoth: { src: CDN + "mammoth/1.6.0/mammoth.browser.min.js", ready: () => global.mammoth },
    pdfjs: {
      src: CDN + "pdf.js/3.11.174/pdf.min.js",
      ready: () => global.pdfjsLib,
      after: () => { global.pdfjsLib.GlobalWorkerOptions.workerSrc = CDN + "pdf.js/3.11.174/pdf.worker.min.js"; }
    }
  };
  const loading = {};
  function needLib(name) {
    const lib = LIBS[name];
    if (!lib) return Promise.reject(new Error("Unknown library: " + name));
    if (lib.ready()) return Promise.resolve(lib.ready());
    if (!loading[name]) {
      loading[name] = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = lib.src;
        s.async = true;
        s.onload = () => {
          if (!lib.ready()) { delete loading[name]; reject(new Error("The " + name + " library didn't load.")); return; }
          try { if (lib.after) lib.after(); } catch (e) {}
          resolve(lib.ready());
        };
        // A failed load (offline, blocked) can be tried again on the next call.
        s.onerror = () => { delete loading[name]; s.remove(); reject(new Error("Couldn't load the file reader. Check your internet connection and try again.")); };
        document.head.appendChild(s);
      });
    }
    return loading[name];
  }
  global.needLib = needLib;
})(typeof window !== "undefined" ? window : globalThis);
