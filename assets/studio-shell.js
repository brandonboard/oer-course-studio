(function (global) {
  const { useState, useMemo, useRef, createElement: h } = React;
  const E = global.IAIEngine;

  function StudioShell({ activePage, onSelectTab, tabCounts = {}, studio, children, rightSidebar = null }) {
    const [showApiModal, setShowApiModal] = useState(false);
    const [apiKeyDraft, setApiKeyDraft] = useState(studio.apiKey || "");
    const [keyTestStatus, setKeyTestStatus] = useState({ state: "idle", message: "" });
    const [showExportModal, setShowExportModal] = useState(false);
    const [exportTab, setExportTab] = useState("oer_bundle");
    const [copiedExport, setCopiedExport] = useState(false);
    const projectFileInputRef = useRef(null);

    const modCount = tabCounts.modules ?? (studio.generatedModulePlan?.modules?.length || studio.desiredModuleCount || 16);
    const oerCount = tabCounts.oer ?? (studio.oerSources?.length || 0);
    const nodeCount = tabCounts.nodes ?? (studio.graph?.nodes?.length || 0);

    const navTabs = [
      { id: "modules", label: "1. Syllabus & Modules (" + modCount + ")" },
      { id: "graph", label: "2. Prerequisite Map (" + nodeCount + ")" },
      { id: "oer", label: "3. OER Library (" + oerCount + ")" },
      { id: "assessments", label: "4. Assessments & Labs" },
      { id: "export", label: "5. IAI Alignment & Canvas Export" }
    ];

    const handleTestApiKey = async () => {
      const trimmed = (apiKeyDraft || "").replace(/[^A-Za-z0-9_.\-]/g, "");
      if (!trimmed) return setKeyTestStatus({ state: "error", message: "Please paste an API key first." });
      setKeyTestStatus({ state: "testing", message: "Connecting to Google Gemini API..." });
      try {
        const res = await studio.callGeminiJson('Return JSON: {"ok": true}', trimmed);
        if (res?.data?.ok) setKeyTestStatus({ state: "ok", message: "Connected! Verified with " + res.modelUsed + "." });
        else setKeyTestStatus({ state: "error", message: "Unexpected response from Gemini." });
      } catch (err) {
        setKeyTestStatus({ state: "error", message: err.message });
      }
    };

    const handleSaveApiKey = (rawVal) => {
      const trimmed = (rawVal || "").replace(/[^A-Za-z0-9_.\-]/g, "");
      try {
        if (trimmed) localStorage.setItem("iai_gemini_api_key", trimmed);
        else localStorage.removeItem("iai_gemini_api_key");
      } catch (e) {}
      studio.setApiKey(trimmed);
      setApiKeyDraft(trimmed);
      setKeyTestStatus({ state: "idle", message: "" });
      setShowApiModal(false);
      if (trimmed) studio.setStatusBanner("Gemini API key saved.");
    };

    const handleExportProjectFile = () => {
      const projectData = {
        app: "IAI OER Course-Building Studio",
        exportedAt: new Date().toISOString(),
        courseCode: studio.courseCode,
        courseTitle: studio.courseTitle,
        courseDescription: studio.courseDescription,
        oerSources: studio.oerSources,
        aiAuditMap: studio.aiAuditMap,
        desiredModuleCount: studio.desiredModuleCount,
        courseModality: studio.courseModality,
        generatedModulePlan: studio.generatedModulePlan,
        graph: studio.graph,
        selectedNodeId: studio.selectedNodeId,
        assessTargetId: studio.assessTargetId,
        syllabusText: studio.syllabusText,
        generatedAssessment: studio.generatedAssessment
      };
      const slug = (studio.courseCode || "iai-course").toLowerCase().replace(/\s+/g, "-");
      const blob = new Blob([JSON.stringify(projectData, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = slug + "-studio-project.json";
      a.click();
    };

    const handleImportProjectFile = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const parsed = JSON.parse(ev.target?.result || "{}");
          const nextCode = parsed.courseCode || studio.courseCode;
          const nextTitle = parsed.courseTitle || studio.courseTitle;
          const nextSources = Array.isArray(parsed.oerSources) ? parsed.oerSources : [];
          const nextAudit = parsed.aiAuditMap || {};
          studio.setCourseCode(nextCode);
          studio.setCourseTitle(nextTitle);
          if (parsed.courseDescription) studio.setCourseDescription(parsed.courseDescription);
          studio.setOerSources(nextSources);
          studio.setAiAuditMap(nextAudit);
          if (parsed.desiredModuleCount && typeof studio.setDesiredModuleCount === "function") {
            studio.setDesiredModuleCount(parsed.desiredModuleCount);
          }
          if (parsed.courseModality && typeof studio.setCourseModality === "function") {
            studio.setCourseModality(parsed.courseModality);
          }
          if (parsed.graph?.nodes?.length) {
            const relaid = E.computeAcyclicLayout(parsed.graph.nodes, parsed.graph.edges || [], 820);
            studio.setGraph(relaid);
            studio.setSelectedNodeId(parsed.selectedNodeId || relaid.nodes[0]?.id || "");
            studio.syncDownstreamStages(nextCode, nextTitle, relaid, nextSources, null, parsed.desiredModuleCount || 16, parsed.courseModality || "In-Person", nextAudit);
          }
          if (parsed.generatedModulePlan) studio.setGeneratedModulePlan(parsed.generatedModulePlan);
          if (parsed.syllabusText) studio.setSyllabusText(parsed.syllabusText);
          if (parsed.generatedAssessment) studio.setGeneratedAssessment(parsed.generatedAssessment);
          studio.setStatusBanner("Loaded saved course project: " + nextCode);
        } catch (err) {
          studio.setStatusBanner("Could not read project file: invalid JSON format.");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    };

    const exportContent = useMemo(() => {
      const meta = { code: studio.courseCode, title: studio.courseTitle, description: studio.courseDescription };
      if (exportTab === "oer_bundle") return E.generateOerCourseBundleHtml(meta, studio.graph, studio.oerSources, studio.aiAuditMap);
      if (exportTab === "pressbooks_xml") return E.generatePressbooksWxrXml(meta, studio.graph, studio.oerSources, studio.aiAuditMap);
      if (exportTab === "skos") return E.generateSkosJsonLd(meta, studio.graph);
      if (exportTab === "mermaid") return E.generateMermaid(meta, studio.graph);
      if (exportTab === "skill") return E.generateAgentSkillMd(meta, studio.graph, studio.oerSources);
      if (exportTab === "imscc") return E.generateCanvasImsccManifest(meta, studio.graph);
      if (exportTab === "xapi") return E.generateXapiManifest(meta, studio.graph);
      return JSON.stringify({ meta, oerSources: studio.oerSources, graph: studio.graph }, null, 2);
    }, [exportTab, studio.courseCode, studio.courseTitle, studio.courseDescription, studio.graph, studio.oerSources, studio.aiAuditMap]);

    const currentExportMeta = E.EXPORT_METADATA[exportTab] || E.EXPORT_METADATA.oer_bundle;

    const handleDownloadExport = () => {
      const slug = (studio.courseCode || "iai-course").toLowerCase().replace(/\s+/g, "-");
      const filename = exportTab === "skill" ? "SKILL.md" : exportTab === "imscc" ? "imsmanifest.xml" : slug + "-" + currentExportMeta.ext;
      const blob = new Blob([exportContent], { type: currentExportMeta.mime });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
    };

    const switchTab = (tabId) => {
      if (typeof onSelectTab === "function") onSelectTab(tabId);
    };

    return h("div", { className: "flex flex-col h-screen bg-slate-50 text-slate-900 overflow-hidden" },
      h("header", { className: "bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-between gap-2 shrink-0 flex-wrap" },
        h("div", { className: "flex items-center gap-2.5" },
          h("button", {
            type: "button",
            onClick: () => switchTab("modules"),
            className: "w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-sm shadow-sm"
          }, "OER"),
          h("div", null,
            h("div", { className: "flex items-center gap-2" },
              h("h1", { className: "font-bold text-sm sm:text-base text-slate-900 leading-tight" }, "IAI OER Course-Building Studio"),
              h("span", { className: "text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200" }, "✓ Saved " + studio.lastSavedTime)
            ),
            h("p", { className: "text-[11px] text-slate-500" }, studio.courseCode + ": " + studio.courseTitle + " • " + (studio.courseModality || "In-Person") + " (" + modCount + " Modules)")
          )
        ),
        h("nav", { className: "flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200 overflow-x-auto" },
          navTabs.map((t) =>
            h("button", {
              key: t.id,
              type: "button",
              onClick: () => switchTab(t.id),
              className: "px-2.5 py-1.5 rounded-md text-xs font-semibold transition whitespace-nowrap " +
                (activePage === t.id ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900")
            }, t.label)
          )
        ),
        h("div", { className: "flex items-center gap-1.5" },
          h("input", { ref: projectFileInputRef, type: "file", accept: ".json", onChange: handleImportProjectFile, className: "hidden" }),
          h("button", { onClick: handleExportProjectFile, className: "px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold" }, "Save Project"),
          h("button", { onClick: () => projectFileInputRef.current?.click(), className: "px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold" }, "Load"),
          h("button", {
            onClick: () => { setApiKeyDraft(studio.apiKey); setKeyTestStatus({ state: "idle", message: "" }); setShowApiModal(true); },
            className: "px-2.5 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition " +
              (studio.apiKey ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100" : "bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100")
          },
            h("span", { className: "w-2 h-2 rounded-full " + (studio.apiKey ? "bg-emerald-500" : "bg-amber-500 animate-pulse") }),
            studio.apiKey ? "Live AI" : "API Key"
          ),
          h("button", { onClick: () => switchTab("export"), className: "px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition" }, "Canvas Export")
        )
      ),
      h("div", { className: "flex flex-1 overflow-hidden" },
        h("aside", { className: "w-72 bg-white border-r border-slate-200 flex flex-col shrink-0 overflow-y-auto p-3.5 gap-3" },
          h("div", { className: "space-y-2" },
            h("div", { className: "flex items-center justify-between" },
              h("span", { className: "text-[11px] font-bold uppercase tracking-wider text-slate-500" }, "Course Profile"),
              h("span", { className: "text-[10px] font-semibold text-indigo-600" }, studio.courseModality || "In-Person")
            ),
            h("div", { className: "grid grid-cols-2 gap-2" },
              h("div", null,
                h("label", { className: "block text-xs font-semibold text-slate-700 mb-1" }, "Course / IAI Code"),
                h("input", { value: studio.courseCode, onChange: (e) => studio.setCourseCode(e.target.value), className: "w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md" })
              ),
              h("div", null,
                h("label", { className: "block text-xs font-semibold text-slate-700 mb-1" }, "Course Title"),
                h("input", { value: studio.courseTitle, onChange: (e) => studio.setCourseTitle(e.target.value), className: "w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md" })
              )
            ),
            h("div", null,
              h("label", { className: "block text-xs font-semibold text-slate-700 mb-1" }, "Course Description & Outcomes"),
              h("textarea", {
                rows: 5,
                value: studio.courseDescription,
                onChange: (e) => studio.setCourseDescription(e.target.value),
                className: "w-full p-2.5 text-xs border border-slate-300 rounded-md leading-relaxed"
              })
            ),
            h("button", {
              onClick: studio.handleGenerateGraph,
              disabled: studio.isGenerating,
              className: "w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-500 text-white text-xs font-semibold shadow-sm transition"
            }, studio.isGenerating ? "Updating Map..." : "Update Course Map"),
            studio.statusBanner ? h("div", { className: "p-2 rounded-md bg-slate-100 border border-slate-200 text-[11px] text-slate-700 break-words leading-relaxed" }, studio.statusBanner) : null
          ),
          h("div", { className: "bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2" },
            h("div", { className: "flex items-center justify-between" },
              h("span", { className: "text-[11px] font-bold uppercase text-slate-700" }, "OER Coverage Audit"),
              h("button", {
                type: "button",
                onClick: () => switchTab("oer"),
                className: "text-[11px] font-bold text-indigo-700 hover:underline"
              }, "+ Align OER")
            ),
            h("div", { className: "grid grid-cols-3 gap-1.5 text-center" },
              h("div", { className: "bg-emerald-50 border border-emerald-200 rounded p-1" },
                h("div", { className: "text-xs font-bold text-emerald-700" }, studio.coverageSummary.full),
                h("div", { className: "text-[9px] font-semibold text-emerald-800" }, "Full")
              ),
              h("div", { className: "bg-amber-50 border border-amber-200 rounded p-1" },
                h("div", { className: "text-xs font-bold text-amber-700" }, studio.coverageSummary.partial),
                h("div", { className: "text-[9px] font-semibold text-amber-800" }, "Partial")
              ),
              h("div", { className: "bg-white border border-slate-200 rounded p-1" },
                h("div", { className: "text-xs font-bold text-slate-600" }, studio.coverageSummary.uncovered),
                h("div", { className: "text-[9px] font-semibold text-slate-500" }, "Uncovered")
              )
            )
          ),
          h("div", { className: "border-t border-slate-200 pt-2.5 mt-auto" },
            h("div", { className: "text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5" }, "Course Summary"),
            h("div", { className: "grid grid-cols-3 gap-2 text-center" },
              h("div", { className: "bg-slate-50 border border-slate-200 rounded-md p-1.5" },
                h("div", { className: "text-sm font-bold text-indigo-700" }, studio.iaiCoreCount),
                h("div", { className: "text-[10px] text-slate-500" }, "Outcomes")
              ),
              h("div", { className: "bg-violet-50 border border-violet-200 rounded-md p-1.5" },
                h("div", { className: "text-sm font-bold text-violet-700" }, studio.subconceptCount),
                h("div", { className: "text-[10px] text-violet-700" }, "Topics")
              ),
              h("div", { className: "bg-slate-50 border border-slate-200 rounded-md p-1.5" },
                h("div", { className: "text-sm font-bold text-emerald-700" }, modCount),
                h("div", { className: "text-[10px] text-slate-500" }, "Modules")
              )
            )
          )
        ),
        children,
        rightSidebar
      ),
      showApiModal ? h("div", { className: "fixed inset-0 bg-slate-900/50 flex items-center justify-center z-50 p-4" },
        h("div", { className: "bg-white rounded-xl max-w-md w-full p-5 shadow-xl border border-slate-200 space-y-4" },
          h("div", { className: "flex items-center justify-between" },
            h("h3", { className: "text-base font-bold text-slate-900" }, "Google Gemini API Key"),
            h("button", { onClick: () => setShowApiModal(false), className: "text-slate-400 hover:text-slate-700 font-bold text-lg leading-none" }, "×")
          ),
          h("p", { className: "text-xs text-slate-600 leading-relaxed" },
            "Stored only in your browser’s ",
            h("code", { className: "bg-slate-100 px-1 rounded" }, "localStorage"),
            ". Need a free key? ",
            h("a", { href: E.AI_STUDIO_KEY_URL, target: "_blank", rel: "noreferrer", className: "font-bold text-indigo-600 underline" }, "Get one at Google AI Studio ↗")
          ),
          h("div", { className: "flex gap-2" },
            h("input", {
              type: "password",
              value: apiKeyDraft,
              onChange: (e) => { setApiKeyDraft(e.target.value); setKeyTestStatus({ state: "idle", message: "" }); },
              placeholder: "AIzaSy...",
              className: "flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
            }),
            h("button", { onClick: handleTestApiKey, disabled: keyTestStatus.state === "testing", className: "px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-xs font-semibold" },
              keyTestStatus.state === "testing" ? "Testing..." : "Test Key"
            )
          ),
          keyTestStatus.message ? h("div", {
            className: "p-2.5 rounded-lg text-xs font-medium " + (keyTestStatus.state === "ok" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-rose-50 text-rose-800 border border-rose-200")
          }, keyTestStatus.message) : null,
          h("div", { className: "flex justify-between items-center pt-1" },
            studio.apiKey ? h("button", { onClick: () => handleSaveApiKey(""), className: "text-xs text-rose-600 hover:underline font-semibold" }, "Remove Key") : h("span"),
            h("div", { className: "flex gap-2" },
              h("button", { onClick: () => setShowApiModal(false), className: "px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold" }, "Cancel"),
              h("button", { onClick: () => handleSaveApiKey(apiKeyDraft), className: "px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold" }, "Save Key")
            )
          )
        )
      ) : null,
      showExportModal ? h("div", { className: "fixed inset-0 bg-slate-900/50 flex items-center justify-center z-50 p-4" },
        h("div", { className: "bg-white rounded-xl max-w-3xl w-full p-5 shadow-xl border border-slate-200 flex flex-col max-h-[88vh]" },
          h("div", { className: "flex items-center justify-between border-b border-slate-200 pb-3" },
            h("div", null,
              h("h3", { className: "text-base font-bold text-slate-900" }, "Build & Export Canvas / OER Course Package"),
              h("p", { className: "text-xs text-slate-500" }, "Exports reflect all edits made across your course workbench.")
            ),
            h("button", { onClick: () => setShowExportModal(false), className: "text-slate-400 hover:text-slate-700 font-bold text-lg leading-none" }, "×")
          ),
          h("div", { className: "flex gap-1.5 my-3 flex-wrap" },
            Object.keys(E.EXPORT_METADATA).map((tabKey) =>
              h("button", {
                key: tabKey,
                onClick: () => { setExportTab(tabKey); setCopiedExport(false); },
                className: "px-3 py-1.5 rounded-md text-xs font-semibold border transition " +
                  (exportTab === tabKey ? "bg-indigo-600 text-white border-indigo-600" : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100")
              }, E.EXPORT_METADATA[tabKey].label)
            )
          ),
          h("div", { className: "mb-3 p-3 rounded-lg bg-indigo-50/70 border border-indigo-200 text-xs space-y-1" },
            h("div", { className: "font-bold text-indigo-950" }, "Best For: " + currentExportMeta.audience),
            h("p", { className: "text-indigo-900 leading-relaxed" }, h("strong", null, "How to Use: "), currentExportMeta.howToUse)
          ),
          h("pre", { className: "flex-1 overflow-auto bg-slate-900 text-slate-100 p-4 rounded-lg text-xs font-mono leading-relaxed" }, exportContent),
          h("div", { className: "flex justify-end gap-2 pt-3 mt-3 border-t border-slate-200" },
            h("button", { onClick: () => { navigator.clipboard.writeText(exportContent); setCopiedExport(true); }, className: "px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold" },
              copiedExport ? "Copied!" : "Copy to Clipboard"
            ),
            h("button", { onClick: handleDownloadExport, className: "px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold" }, "Download File")
          )
        )
      ) : null
    );
  }

  global.StudioShell = StudioShell;
})(window);
