(function (global) {
  const { useState, useMemo, useEffect, useCallback } = React;
  const E = global.IAIEngine;

  // The course this tab opens comes from that course's own saved copy. The shared workspace record
  // (written by whichever tab saved last) is only a fallback for workspaces from before courses were
  // saved separately; reading it first could load another tab's course into this one.
  function loadSavedWorkspace() {
    try {
      const id = localStorage.getItem("iai_active_project_id_v1");
      const raw = id && localStorage.getItem("iai_project_data_" + id);
      const snap = raw ? JSON.parse(raw) : null;
      if (snap && snap.graph && Array.isArray(snap.graph.nodes) && snap.graph.nodes.length) return snap;
    } catch (e) {}
    try {
      const raw = localStorage.getItem(E.STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function useStudioWorkspace(viewportWidth = 820) {
    const saved = useMemo(() => loadSavedWorkspace(), []);
    const initialPreset = E.IAI_PRESETS["M1 900-1"];

    const initialGraph = useMemo(() => {
      if (saved?.graph?.nodes?.length) {
        return E.computeAcyclicLayout(saved.graph.nodes, saved.graph.edges || [], viewportWidth);
      }
      return E.computeAcyclicLayout(initialPreset.graph.nodes, initialPreset.graph.edges, viewportWidth);
    }, []);

    const [selectedPresetKey, setSelectedPresetKey] = useState(saved?.selectedPresetKey || "M1 900-1");
    const [courseCode, setCourseCode] = useState(saved?.courseCode || initialPreset.code);
    const [courseTitle, setCourseTitle] = useState(saved?.courseTitle || initialPreset.title);
    const [courseDescription, setCourseDescription] = useState(saved?.courseDescription || initialPreset.description);
    const [oerSources, setOerSources] = useState(() => saved?.oerSources || E.SAMPLE_OER_SOURCES["M1 900-1"]);
    const [aiAuditMap, setAiAuditMap] = useState(() => saved?.aiAuditMap || {});
    const [graph, setGraph] = useState(initialGraph);
    const [selectedNodeId, setSelectedNodeId] = useState(saved?.selectedNodeId || initialGraph.nodes[0]?.id || "c1");

    const [desiredModuleCount, setDesiredModuleCount] = useState(saved?.desiredModuleCount || 8);
    const [courseModality, setCourseModality] = useState(saved?.courseModality || "In-Person / Hybrid");
    const [generatedModulePlan, setGeneratedModulePlan] = useState(() =>
      saved?.generatedModulePlan ||
      E.buildModularCoursePlan(
        { code: saved?.courseCode || initialPreset.code, title: saved?.courseTitle || initialPreset.title },
        initialGraph,
        saved?.oerSources || E.SAMPLE_OER_SOURCES["M1 900-1"],
        saved?.desiredModuleCount || 8,
        saved?.courseModality || "In-Person / Hybrid",
        saved?.aiAuditMap || {}
      )
    );

    const [syllabusText, setSyllabusText] = useState(() =>
      saved?.syllabusText ||
      E.buildSyllabusFromGraph(initialGraph, saved?.oerSources || E.SAMPLE_OER_SOURCES["M1 900-1"], saved?.desiredModuleCount || 8, saved?.aiAuditMap || {})
    );

    const [assessTargetId, setAssessTargetId] = useState(saved?.assessTargetId || saved?.selectedNodeId || initialGraph.nodes[0]?.id || "c1");
    const [generatedAssessment, setGeneratedAssessment] = useState(() => {
      if (saved?.generatedAssessment) return saved.generatedAssessment;
      const firstNode = initialGraph.nodes[0];
      const audit = E.auditOerCoverageForNode(firstNode, E.SAMPLE_OER_SOURCES["M1 900-1"], {});
      return E.generateLocalAssessment("diagnostic", firstNode, { code: initialPreset.code, title: initialPreset.title }, initialGraph, audit.matches);
    });

    const [targetCourseCode, setTargetCourseCode] = useState(saved?.targetCourseCode || initialPreset.nextCourse.code);
    const [targetCourseTitle, setTargetCourseTitle] = useState(saved?.targetCourseTitle || initialPreset.nextCourse.title);
    const [targetCourseDesc, setTargetCourseDesc] = useState(saved?.targetCourseDesc || initialPreset.nextCourse.description);

    const AI = global.AiProviders;
    const [aiProvider, setAiProvider] = useState(() => AI.getProvider());
    const [aiModel, setAiModel] = useState(() => AI.getModel());
    const [apiKey, setApiKey] = useState(() => AI.getKey());
    const [lastSavedTime, setLastSavedTime] = useState(() => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    const [statusBanner, setStatusBannerText] = useState("");
    // An optional button on the banner, e.g. { label: "Try again", run }. A new message clears it.
    const [statusAction, setStatusAction] = useState(null);
    // Two kinds of message: an ordinary one (replaced by the next), and problems with a button such as
    // Try again (statusIssues), which stay listed until acted on, dismissed, or another course opens,
    // so a later message can't hide them.
    const [statusIssues, setStatusIssues] = useState([]); // [{ id, text, action }]
    const statusNow = React.useRef({ text: "", action: null }); // read by background jobs, whose copy of the state is old
    const issuesNow = React.useRef([]);
    const setIssues = (next) => { issuesNow.current = next; setStatusIssues(next); };
    const setStatusBanner = useCallback((text, action = null) => {
      if (action && text) {
        const issue = { id: "iss_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text, action };
        setIssues([...issuesNow.current.filter((x) => x.text !== text), issue]);
        statusNow.current = { text, action };
        return;
      }
      statusNow.current = { text, action: null };
      setStatusBannerText(text);
      setStatusAction(null);
    }, []);
    const dismissStatusIssue = useCallback((id) => setIssues(issuesNow.current.filter((x) => x.id !== id)), []);
    const clearStatusIssues = useCallback(() => setIssues([]), []);
    const getStatusBanner = useCallback(() => {
      const open = issuesNow.current[issuesNow.current.length - 1];
      return open ? { text: open.text, action: open.action } : statusNow.current;
    }, []);
    const [isGenerating, setIsGenerating] = useState(false);

    // The course itself is saved by the page (per course, in iai_project_data_<id>); it calls markSaved
    // so the header can show when. The older shared workspace record is only read, for very old workspaces.
    const markSaved = useCallback(() => setLastSavedTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })), []);

    // AI settings changed in another tab apply here too. Course content does not: each tab keeps the
    // course it has open (pulling in another tab's course here would then be saved over this one).
    useEffect(() => {
      const onStorage = (ev) => {
        if (AI.isStorageKey(ev.key)) {
          setAiProvider(AI.getProvider());
          setApiKey(AI.getKey());
          setAiModel(AI.getModel());
        }
      };
      window.addEventListener("storage", onStorage);
      return () => window.removeEventListener("storage", onStorage);
    }, [viewportWidth]);

    // Every AI feature goes through here, whichever provider the user picked.
    const callAiJson = useCallback(
      (prompt, overrideKey, extra = {}) => AI.callJson(prompt, { provider: aiProvider, key: overrideKey !== undefined && overrideKey !== null ? overrideKey : apiKey, model: aiModel, onRetry: extra.onRetry, signal: extra.signal, timeoutMs: extra.timeoutMs }),
      [aiProvider, apiKey, aiModel]
    );
    const callGeminiJson = callAiJson; // older name, kept for existing call sites

    const saveApiConfig = useCallback((provider, key, model) => {
      AI.save({ provider, key, model });
      setAiProvider(AI.getProvider());
      setApiKey(AI.getKey());
      setAiModel(AI.getModel());
    }, []);
    const aiProviderLabel = (AI.PROVIDERS[aiProvider] || AI.PROVIDERS.gemini).short;

    const syncDownstreamStages = useCallback((nextCode, nextTitle, nextGraph, nextOerSources, explicitNextCourse = null, modCountOverride = desiredModuleCount, modalityOverride = courseModality, auditMapOverride = aiAuditMap) => {
      const freshPlan = E.buildModularCoursePlan({ code: nextCode, title: nextTitle }, nextGraph, nextOerSources, modCountOverride, modalityOverride, auditMapOverride);
      setGeneratedModulePlan(freshPlan);
      setSyllabusText(E.formatCoursePlanAsSyllabusLines(freshPlan));

      const primaryTarget = nextGraph.nodes.find((n) => n.id === assessTargetId) || nextGraph.nodes[0];
      if (primaryTarget) {
        setAssessTargetId(primaryTarget.id);
        const audit = E.auditOerCoverageForNode(primaryTarget, nextOerSources, auditMapOverride);
        setGeneratedAssessment(E.generateLocalAssessment("diagnostic", primaryTarget, { code: nextCode, title: nextTitle }, nextGraph, audit.matches));
      }

      const nextInfo = explicitNextCourse || E.inferNextCourseProposal(nextCode, nextTitle, nextGraph);
      setTargetCourseCode(nextInfo.code);
      setTargetCourseTitle(nextInfo.title);
      setTargetCourseDesc(nextInfo.description);
    }, [desiredModuleCount, courseModality, aiAuditMap, assessTargetId]);

    const handleSelectPreset = (key) => {
      setSelectedPresetKey(key);
      const p = E.IAI_PRESETS[key];
      const nextSources = E.SAMPLE_OER_SOURCES[key] || [];
      setCourseCode(p.code);
      setCourseTitle(p.title);
      setCourseDescription(p.description);
      setOerSources(nextSources);
      setAiAuditMap({});
      const laidOut = E.computeAcyclicLayout(p.graph.nodes, p.graph.edges, viewportWidth);
      setGraph(laidOut);
      setSelectedNodeId(laidOut.nodes[0]?.id || "");
      syncDownstreamStages(p.code, p.title, laidOut, nextSources, p.nextCourse, desiredModuleCount, courseModality, {});
      setStatusBanner("Loaded " + p.code + " (" + p.title + ") and synced all 5 studio stages.");
    };

    const handleGenerateGraph = async () => {
      if (!courseDescription.trim()) return;
      setIsGenerating(true);
      setStatusBanner("");
      const isMatchingPreset = Object.values(E.IAI_PRESETS).some(
        (p) => p.code.toLowerCase() === courseCode.trim().toLowerCase() && p.description.trim() === courseDescription.trim()
      );
      const activeOerForNewCourse = isMatchingPreset ? oerSources : [];
      if (!isMatchingPreset) {
        setOerSources([]);
        setAiAuditMap({});
      }
      try {
        if (apiKey) {
          const prompt =
            "You are an Illinois Articulation Initiative (IAI) curriculum architect. Extract a Directed Acyclic Graph (DAG) of core IAI outcomes AND granular prerequisite subconcepts from this course description.\n" +
            "Course Code: " + courseCode + "\nCourse Title: " + courseTitle + "\nDescription: " + courseDescription + "\n" +
            'Return JSON with { "nodes": [{ "id": "c1", "origin": "iai|subconcept", "label": "...", "module": "...", "bloom": "Understand|Apply|Analyze|Evaluate|Create", "description": "...", "oerIdea": "..." }], "edges": [{ "source": "c1", "target": "c2", "label": "prerequisite" }] }.';
          const result = await callGeminiJson(prompt);
          const parsed = result?.data;
          if (parsed?.nodes?.length) {
            const slug = (courseCode || "IAI").replace(/\s+/g, "-");
            const enriched = parsed.nodes.map((n, idx) => ({
              ...n,
              id: n.id || "c" + (idx + 1),
              origin: n.origin === "subconcept" ? "subconcept" : "iai",
              skosUri: "iai:" + slug + "/" + (n.id || "c" + (idx + 1))
            }));
            const laidOut = E.computeAcyclicLayout(enriched, parsed.edges || [], viewportWidth);
            setGraph(laidOut);
            setSelectedNodeId(laidOut.nodes[0]?.id || "");
            syncDownstreamStages(courseCode, courseTitle, laidOut, activeOerForNewCourse, null, desiredModuleCount, courseModality, {});
            setStatusBanner("Generated knowledge graph via " + aiProviderLabel + " (" + result.modelUsed + ") and synced all stages.");
            setIsGenerating(false);
            return;
          }
        }
        const localGraph = E.parseDescriptionLocally(courseCode, courseTitle, courseDescription, viewportWidth);
        setGraph(localGraph);
        setSelectedNodeId(localGraph.nodes[0]?.id || "");
        syncDownstreamStages(courseCode, courseTitle, localGraph, activeOerForNewCourse, null, desiredModuleCount, courseModality, {});
        setStatusBanner("Generated knowledge graph for " + courseCode + " and synced all stages.");
      } catch (err) {
        const localGraph = E.parseDescriptionLocally(courseCode, courseTitle, courseDescription, viewportWidth);
        setGraph(localGraph);
        setSelectedNodeId(localGraph.nodes[0]?.id || "");
        syncDownstreamStages(courseCode, courseTitle, localGraph, activeOerForNewCourse, null, desiredModuleCount, courseModality, {});
        setStatusBanner("Generated via local curriculum engine (" + err.message.split("|")[0].trim() + ").");
      } finally {
        setIsGenerating(false);
      }
    };

    // Each outcome's coverage. Once the AI coverage check has reviewed an outcome, its verdict is the status
    // everyone uses (modules, summaries, export); the keyword result stays as keywordStatus for comparison.
    // Only the AI's rows for resources still attached count; a resource added since the AI check (not reviewed
    // yet) can only raise the status, through its keyword match.
    const RANK = { covered: 2, partial: 1, not_covered: 0 };
    const withAiVerdict = (entry) => {
      const r = entry && entry.version === 2 && entry.aiReview;
      if (!r) return entry;
      const ids = new Set((oerSources || []).map((x) => x.id));
      const rows = Array.isArray(r.perSource) && r.perSource.some((x) => x.sourceId)
        ? r.perSource.filter((x) => x.sourceId && ids.has(x.sourceId))
        : null;
      if (rows && !rows.length) return { ...entry, keywordStatus: entry.status };
      const aiBest = rows ? Math.max(...rows.map((x) => RANK[x.coverage] || 0)) : (RANK[r.verdict] || 0);
      const reviewedAll = !rows || (oerSources || []).every((src) => rows.some((x) => x.sourceId === src.id));
      const kwBest = entry.status === "full" ? 2 : entry.status === "partial" ? 1 : 0;
      // Raised by a keyword match in a resource the AI hasn't reviewed yet.
      const byKeyword = !reviewedAll && kwBest > aiBest;
      const best = byKeyword ? kwBest : aiBest;
      const status = best === 2 ? "full" : best === 1 ? "partial" : "uncovered";
      const top = rows ? [...rows].sort((a2, b2) => (RANK[b2.coverage] || 0) - (RANK[a2.coverage] || 0) || (b2.depth || 0) - (a2.depth || 0))[0] : null;
      const sec = top && top.coverage !== "not_covered" && (top.sections || [])[0];
      return {
        ...entry,
        status,
        keywordStatus: entry.status,
        statusFrom: byKeyword ? "keyword" : "ai",
        label: byKeyword
          ? (status === "full" ? "Strong word match (not yet AI-checked)" : "Partial word match (not yet AI-checked)")
          : status === "full" ? "Covered (AI check)" : status === "partial" ? "Partly covered (AI check)" : "Not covered (AI check)",
        foundIn: byKeyword ? (entry.matches && entry.matches[0]) || null : sec ? { sourceTitle: top.sourceTitle, sectionLabel: sec.label, url: sec.url || "" } : null
      };
    };
    const nodeOerAuditMap = useMemo(() => {
      const map = {};
      graph.nodes.forEach((n) => {
        map[n.id] = withAiVerdict(E.auditOerCoverageForNode(n, oerSources, aiAuditMap));
      });
      return map;
    }, [graph.nodes, oerSources, aiAuditMap]);

    const coverageSummary = useMemo(() => {
      let full = 0, partial = 0, uncovered = 0;
      graph.nodes.forEach((n) => {
        const st = nodeOerAuditMap[n.id]?.status || "uncovered";
        if (st === "full") full += 1;
        else if (st === "partial") partial += 1;
        else uncovered += 1;
      });
      return { full, partial, uncovered };
    }, [graph.nodes, nodeOerAuditMap]);

    const iaiCoreCount = useMemo(() => graph.nodes.filter((n) => n.origin !== "subconcept").length, [graph.nodes]);
    const subconceptCount = useMemo(() => graph.nodes.filter((n) => n.origin === "subconcept").length, [graph.nodes]);

    return {
      saved, selectedPresetKey, setSelectedPresetKey,
      courseCode, setCourseCode, courseTitle, setCourseTitle, courseDescription, setCourseDescription,
      oerSources, setOerSources, aiAuditMap, setAiAuditMap,
      graph, setGraph, selectedNodeId, setSelectedNodeId,
      desiredModuleCount, setDesiredModuleCount, courseModality, setCourseModality,
      generatedModulePlan, setGeneratedModulePlan, syllabusText, setSyllabusText,
      assessTargetId, setAssessTargetId, generatedAssessment, setGeneratedAssessment,
      targetCourseCode, setTargetCourseCode, targetCourseTitle, setTargetCourseTitle,
      targetCourseDesc, setTargetCourseDesc,
      apiKey, setApiKey, lastSavedTime, markSaved, statusBanner, setStatusBanner, getStatusBanner, statusAction, statusIssues, dismissStatusIssue, clearStatusIssues,
      isGenerating, callGeminiJson, callAiJson, syncDownstreamStages,
      aiProvider, aiModel, aiProviderLabel, saveApiConfig,
      handleSelectPreset, handleGenerateGraph,
      nodeOerAuditMap, coverageSummary, iaiCoreCount, subconceptCount
    };
  }

  global.useStudioWorkspace = useStudioWorkspace;
})(window);
