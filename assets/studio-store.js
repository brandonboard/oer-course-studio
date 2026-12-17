(function (global) {
  const { useState, useMemo, useEffect, useCallback } = React;
  const E = global.IAIEngine;

  function loadSavedWorkspace() {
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

    // Save automatically whenever any workspace slice changes
    useEffect(() => {
      try {
        const payload = {
          version: 8,
          savedAt: Date.now(),
          selectedPresetKey,
          courseCode,
          courseTitle,
          courseDescription,
          oerSources,
          aiAuditMap,
          desiredModuleCount,
          courseModality,
          generatedModulePlan,
          graph: {
            nodes: graph.nodes.map(({ id, origin, parentIaiId, label, module, bloom, skosUri, description, oerIdea }) => ({
              id, origin: origin || "iai", parentIaiId, label, module, bloom, skosUri, description, oerIdea
            })),
            edges: graph.edges
          },
          selectedNodeId,
          assessTargetId,
          syllabusText,
          generatedAssessment,
          targetCourseCode,
          targetCourseTitle,
          targetCourseDesc
        };
        localStorage.setItem(E.STORAGE_KEY, JSON.stringify(payload));
        setLastSavedTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      } catch (e) {}
    }, [
      selectedPresetKey, courseCode, courseTitle, courseDescription, oerSources, aiAuditMap,
      desiredModuleCount, courseModality, generatedModulePlan, graph, selectedNodeId,
      assessTargetId, syllabusText, generatedAssessment, targetCourseCode, targetCourseTitle, targetCourseDesc
    ]);

    // Sync if another browser tab updates localStorage
    useEffect(() => {
      const onStorage = (ev) => {
        if (ev.key === E.STORAGE_KEY && ev.newValue) {
          try {
            const p = JSON.parse(ev.newValue);
            if (p.courseCode) setCourseCode(p.courseCode);
            if (p.courseTitle) setCourseTitle(p.courseTitle);
            if (p.courseDescription) setCourseDescription(p.courseDescription);
            if (Array.isArray(p.oerSources)) setOerSources(p.oerSources);
            if (p.aiAuditMap) setAiAuditMap(p.aiAuditMap);
            if (p.graph?.nodes?.length) setGraph(E.computeAcyclicLayout(p.graph.nodes, p.graph.edges || [], viewportWidth));
            if (p.generatedModulePlan) setGeneratedModulePlan(p.generatedModulePlan);
            if (p.syllabusText) setSyllabusText(p.syllabusText);
            if (p.generatedAssessment) setGeneratedAssessment(p.generatedAssessment);
          } catch (e) {}
        }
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

    const nodeOerAuditMap = useMemo(() => {
      const map = {};
      graph.nodes.forEach((n) => {
        map[n.id] = E.auditOerCoverageForNode(n, oerSources, aiAuditMap);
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
      apiKey, setApiKey, lastSavedTime, statusBanner, setStatusBanner, getStatusBanner, statusAction, statusIssues, dismissStatusIssue, clearStatusIssues,
      isGenerating, callGeminiJson, callAiJson, syncDownstreamStages,
      aiProvider, aiModel, aiProviderLabel, saveApiConfig,
      handleSelectPreset, handleGenerateGraph,
      nodeOerAuditMap, coverageSummary, iaiCoreCount, subconceptCount
    };
  }

  global.useStudioWorkspace = useStudioWorkspace;
})(window);
