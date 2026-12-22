(function () {
  const { useState, useEffect, useRef, createElement: h } = React;

  function StudioShell({
    activePage,
    onSelectTab,
    tabCounts = {},
    studio,
    projects = [],
    activeProjectId = "",
    onSwitchProject,
    onCreateProject,
    onOpenProjectManager,
    onBackup,
    backupStatus = null,
    rightSidebar = null,
    children
  }) {
    const [showApiModal, setShowApiModal] = useState(false);

    // Prompt to set up AI, shown the first time in a visit that something AI helps with is opened (the page
    // sends "oer-ai-could-help"). "Not now" hides it until the next visit; "Don't show again" hides it for
    // good. It never shows once any key is saved.
    const WELCOME_DISMISSED = "iai_ai_welcome_dismissed_v1";
    const WELCOME_SNOOZED = "iai_ai_welcome_snoozed";
    const [showWelcome, setShowWelcome] = useState(false);
    const welcomeBox = useRef(null);
    useEffect(() => {
      const offer = () => {
        try {
          if (window.AiProviders.hasAnyKey()) return;
          if (localStorage.getItem(WELCOME_DISMISSED)) return;
          if (sessionStorage.getItem(WELCOME_SNOOZED)) return;
        } catch (e) {}
        setShowWelcome(true);
      };
      window.addEventListener("oer-ai-could-help", offer);
      return () => window.removeEventListener("oer-ai-could-help", offer);
    }, []);
    useEffect(() => { if (showWelcome && welcomeBox.current) welcomeBox.current.focus(); }, [showWelcome]);
    const [welcomeKey, setWelcomeKey] = useState("");
    const [welcomeNever, setWelcomeNever] = useState(false);
    const [welcomeState, setWelcomeState] = useState(null); // { busy } | { ok:false, text }
    const closeWelcome = () => {
      try {
        if (welcomeNever) localStorage.setItem(WELCOME_DISMISSED, "1");
        sessionStorage.setItem(WELCOME_SNOOZED, "1");
      } catch (e) {}
      setShowWelcome(false);
    };
    const saveWelcomeKey = (k) => {
      if (studio && typeof studio.saveApiConfig === "function") studio.saveApiConfig("gemini", k, "");
      else window.AiProviders.save({ provider: "gemini", key: k, model: "" });
      if (studio?.setStatusBanner) studio.setStatusBanner("Gemini is set up. AI drafting is now available throughout the app.");
      setShowWelcome(false);
    };
    const checkWelcomeKey = async () => {
      const k = welcomeKey.trim();
      if (!k) return;
      setWelcomeState({ busy: true });
      try {
        await window.AiProviders.testKey("gemini", k, "");
        saveWelcomeKey(k);
      } catch (e) {
        setWelcomeState({ ok: false, text: e.message || String(e) });
      }
    };
    const AI = window.AiProviders;
    const [providerDraft, setProviderDraft] = useState(studio?.aiProvider || "gemini");
    const [freeTierDraft, setFreeTierDraft] = useState(() => AI.isFreeTier(studio?.aiProvider || "gemini"));
    useEffect(() => { setFreeTierDraft(AI.isFreeTier(providerDraft)); }, [providerDraft]);
    const [apiKeyDraft, setApiKeyDraft] = useState(studio?.apiKey || "");
    const [modelDraft, setModelDraft] = useState(studio?.aiModel || "");
    const [testState, setTestState] = useState(null); // { busy } | { ok, text }
    // The AI provider's daily limit (or credit) running out: said once, plainly, for as long as it lasts.
    const [aiLimit, setAiLimit] = useState(() => (window.AiProviders && window.AiProviders.limit ? window.AiProviders.limit() : null));
    const [limitCheck, setLimitCheck] = useState("");
    useEffect(() => {
      if (!window.AiProviders || !window.AiProviders.limit) return undefined;
      const read = () => { setAiLimit(window.AiProviders.limit()); };
      read();
      window.addEventListener("oer-ai-limit", read);
      window.addEventListener("storage", read);
      const t = setInterval(read, 60000);
      return () => { window.removeEventListener("oer-ai-limit", read); window.removeEventListener("storage", read); clearInterval(t); };
    }, [studio && studio.apiKey, studio && studio.aiProviderLabel]);
    const checkLimitAgain = async () => {
      setLimitCheck("Checking…");
      try {
        window.AiProviders.allowRetry();
        await window.AiProviders.testKey(window.AiProviders.getProvider(), window.AiProviders.getKey(), window.AiProviders.getModel());
        window.AiProviders.clearLimit();
        setLimitCheck("");
        if (studio && studio.setStatusBanner) studio.setStatusBanner("The AI is answering again.");
      } catch (e) { setLimitCheck(e && e.limit ? "Checked just now: still at the limit." : "Checked just now: " + String((e && e.message) || "no answer").slice(0, 160)); }
    };
    const openAiSettings = () => {
      const p = studio?.aiProvider || AI.getProvider();
      setProviderDraft(p);
      setApiKeyDraft(AI.getKey(p));
      setModelDraft(AI.getModel(p));
      setTestState(null);
      setShowApiModal(true);
    };
    const switchProviderDraft = (p) => {
      setProviderDraft(p);
      setApiKeyDraft(AI.getKey(p)); // each provider keeps its own saved key
      setModelDraft(AI.getModel(p));
      setTestState(null);
    };
    const runKeyTest = async () => {
      setTestState({ busy: true });
      try {
        const used = await AI.testKey(providerDraft, apiKeyDraft, modelDraft);
        setTestState({ ok: true, text: "It works. Answered by " + used + "." });
      } catch (e) {
        setTestState({ ok: false, text: e.message || String(e) });
      }
    };
    const pInfo = AI.PROVIDERS[providerDraft] || AI.PROVIDERS.gemini;

    // The everyday workflow is three steps. Tools most faculty won't need sit
    // behind an "Advanced" toggle (remembered per browser).
    const navTabs = [
      { id: "modules", step: "1", label: "Syllabus & Modules", badge: tabCounts.modules, unit: ["module", "modules"] },
      { id: "oer", step: "2", label: "OER Library", badge: tabCounts.oer, unit: ["book", "books"] },
      { id: "export", step: "3", label: "Export & LMS" },
      { id: "assessments", label: "Course overview" },
      { id: "settings", label: "Course settings" }
    ];
    const advancedTabs = [
      { id: "graph", label: "Concept Map", badge: tabCounts.nodes, unit: ["concept", "concepts"] },
      { id: "alignment", label: "Transfer Alignment (IAI)" }
    ];
    const ADV_KEY = "oer_studio_show_advanced_v1";
    const [showAdvanced, setShowAdvanced] = useState(() => {
      try { return window.localStorage.getItem(ADV_KEY) === "1"; } catch (_) { return false; }
    });
    const isAdvancedPage = advancedTabs.some((t) => t.id === activePage);
    const advancedOpen = showAdvanced || isAdvancedPage;
    const toggleAdvanced = () => {
      const next = !advancedOpen;
      setShowAdvanced(next);
      try { window.localStorage.setItem(ADV_KEY, next ? "1" : "0"); } catch (_) {}
      if (!next && isAdvancedPage && onSelectTab) onSelectTab("modules");
    };

    const renderTab = (tab, isAdvanced) => {
      const isActive = activePage === tab.id;
      return h(
        "button",
        {
          key: tab.id,
          type: "button",
          onClick: () => onSelectTab && onSelectTab(tab.id),
          className:
            "px-3 py-2.5 text-[13px] border-b-2 transition flex items-center gap-1.5 whitespace-nowrap " +
            (isActive
              ? "border-indigo-600 text-slate-900 font-semibold"
              : "border-transparent font-medium " + (isAdvanced ? "text-slate-500" : "text-slate-600") + " hover:text-slate-900")
        },
        tab.step
          ? h(
              "span",
              {
                className:
                  "text-[12px] font-medium " + (isActive ? "text-slate-500" : "text-slate-500")
              },
              tab.step
            )
          : null,
        h("span", null, tab.label),
        typeof tab.badge === "number"
          ? h(
              "span",
              {
                className:
                  "text-[12px] font-normal text-slate-500"
              },
              tab.unit ? tab.badge + " " + tab.unit[tab.badge === 1 ? 0 : 1] : tab.badge
            )
          : null
      );
    };

    // Forgets the saved key for the chosen provider (it stays valid at the provider; delete it there to revoke it).
    const handleRemoveKey = () => {
      if (!window.confirm("Remove the saved " + String((AI.PROVIDERS[providerDraft] || {}).label || "AI").replace(/\s*\(.*\)/, "") + " key from this browser? You can paste it again any time.")) return;
      if (studio && typeof studio.saveApiConfig === "function") studio.saveApiConfig(providerDraft, "", modelDraft.trim());
      setApiKeyDraft("");
      setTestState(null);
      setShowApiModal(false);
      if (studio && studio.setStatusBanner) studio.setStatusBanner("Removed the saved AI key from this browser. To stop the key working everywhere, delete it at the provider too.");
    };
    const handleSaveApiConfig = () => {
      if (studio && typeof studio.saveApiConfig === "function") {
        AI.setFreeTier(providerDraft, freeTierDraft);
        studio.saveApiConfig(providerDraft, apiKeyDraft.trim(), modelDraft.trim());
      }
      setShowApiModal(false);
    };

    return h(
      "div",
      { className: "h-full flex flex-col bg-slate-50 text-slate-900" },
      // Top Global Header
      h(
        "header",
        { className: "bg-white text-slate-900 px-4 py-2 flex items-center justify-between gap-3 border-b border-slate-200 shrink-0 flex-wrap" },
        h(
          "div",
          { className: "flex items-center gap-3 min-w-0 flex-wrap" },
          h(
            "div",
            { className: "min-w-0" },
            h(
              "div",
              { className: "flex items-center gap-2" },
              h(
                "span",
                { className: "text-sm font-semibold text-slate-900" },
                "OER Course Studio"
              ),
              h(
                "span",
                { className: "hidden sm:inline-block text-[11px] px-1.5 py-px rounded border border-slate-300 text-slate-600 font-medium" },
                studio?.courseCode || "Course"
              )
            ),
            h(
              "h1",
              { className: "text-[13px] font-normal text-slate-600 truncate max-w-xs sm:max-w-md" },
              studio?.courseTitle || "Standalone Curriculum Workbench"
            )
          ),

          // Multi-Course Switcher Bar
          projects.length > 0
            ? h(
                "div",
                { className: "flex items-center flex-wrap gap-1.5 max-w-full" },
                h(
                  "span",
                  { className: "text-xs text-slate-500 hidden md:inline" },
                  "Course"
                ),
                h(
                  "select",
                  {
                    "aria-label": "Switch active course project",
                    value: activeProjectId,
                    onChange: (e) => onSwitchProject && onSwitchProject(e.target.value),
                    className: "bg-white text-slate-900 text-xs font-medium rounded-md px-2 py-1.5 border border-slate-300 max-w-[260px]"
                  },
                  projects.map((p) =>
                    h(
                      "option",
                      { key: p.id, value: p.id },
                      (p.courseCode || "Course") + " — " + (p.courseTitle || "Untitled")
                    )
                  )
                ),
                h(
                  "button",
                  {
                    type: "button",
                    title: "Start a new course: import a syllabus, describe the course, or copy this one",
                    "data-new-course": "",
                    onClick: () => onCreateProject && onCreateProject(),
                    className: "px-2.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium whitespace-nowrap"
                  },
                  "+ New course"
                ),
                h(
                  "button",
                  {
                    type: "button",
                    title: "Open, copy or delete your courses",
                    "data-manage-courses": "",
                    onClick: () => onOpenProjectManager && onOpenProjectManager(),
                    className: "px-2.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium whitespace-nowrap"
                  },
                  "Manage courses (" + projects.length + ")"
                )
              )
            : null
        ),

        h(
          "div",
          { className: "flex items-center gap-2" },
          h(
            "button",
            {
              type: "button",
              onClick: openAiSettings,
              "data-ai-settings": "",
              className:
                "px-2.5 py-1.5 rounded-md text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 flex items-center gap-1.5"
            },
            h("span", {
              className: "w-2 h-2 rounded-sm " + (studio?.apiKey ? (aiLimit ? "bg-amber-600" : "bg-emerald-600") : "bg-slate-400")
            }),
            h("span", null, studio?.apiKey ? (studio.aiProviderLabel || "AI") + (aiLimit ? (aiLimit.kind === "credit" ? ": out of credit" : ": daily limit reached") : " ready") : "Set up AI (optional)")
          ),
          studio?.lastSavedTime
            ? h("span", { className: "hidden sm:inline text-xs text-slate-500", "data-saved": "", title: "Your courses are saved only in this browser (not online). Clearing the browser's data, a private window, or another computer won't have them: use Back up to keep a copy." }, "Saved in this browser " + studio.lastSavedTime)
            : null,
          onBackup
            ? h(
                "button",
                {
                  type: "button",
                  "data-backup": backupStatus && backupStatus.stale ? "stale" : "ok",
                  onClick: onBackup,
                  title: "Your courses are saved only in this browser. Download a backup file so you can restore this course if the browser's data is cleared or on another computer." + (backupStatus && backupStatus.label ? " " + backupStatus.label : ""),
                  className:
                    "px-2.5 py-1.5 rounded-md text-xs font-medium border whitespace-nowrap " +
                    (backupStatus && backupStatus.stale
                      ? "bg-amber-50 border-amber-500 text-amber-900 hover:bg-amber-100"
                      : "bg-white border-slate-300 text-slate-800 hover:bg-slate-50")
                },
                backupStatus && backupStatus.stale ? "Back up now" : "Back up"
              )
            : null
        )
      ),

      // Studio navigation: 3 workflow steps + optional Advanced tools
      h(
        "nav",
        {
          "aria-label": "Course Studio Workflow",
          className: "bg-white border-b border-slate-200 px-4 flex items-center gap-1 overflow-x-auto shrink-0"
        },
        navTabs.map((tab) => renderTab(tab, false)),
        h("span", { className: "mx-1 h-5 w-px bg-slate-200 shrink-0", "aria-hidden": "true" }),
        h(
          "button",
          {
            type: "button",
            onClick: toggleAdvanced,
            "aria-expanded": advancedOpen ? "true" : "false",
            title: "Optional tools: concept map and transfer (IAI) alignment",
            className:
              "px-2.5 py-1.5 rounded-md text-[13px] font-medium whitespace-nowrap flex items-center gap-1 " +
              (advancedOpen ? "text-slate-800 bg-slate-100" : "text-slate-500 hover:text-slate-800 hover:bg-slate-50")
          },
          "Advanced",
          h("span", { "aria-hidden": "true" }, advancedOpen ? "▾" : "▸")
        ),
        advancedOpen ? advancedTabs.map((tab) => renderTab(tab, true)) : null
      ),

      studio && studio.apiKey && aiLimit
        ? h(
            "div",
            { className: "bg-amber-50 border-b-2 border-amber-500 text-amber-950 px-4 py-2 text-[13px] shrink-0 flex items-center gap-3 flex-wrap", role: "alert", "data-ai-limit": aiLimit.kind },
            h("span", { className: "flex-1 min-w-[16rem]" }, h("strong", null, aiLimit.title + ". "), (aiLimit.kind === "credit" ? "The AI can't write anything for now. " : "The AI can't write anything more today. ") + aiLimit.help, limitCheck ? h("span", { className: "block text-[12px]", "data-ai-limit-check": "" }, limitCheck) : null),
            h("button", { type: "button", onClick: openAiSettings, className: "px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs", "data-ai-limit-settings": "" }, "Change AI settings"),
            h("button", { type: "button", onClick: checkLimitAgain, disabled: limitCheck === "Checking…", className: "px-3 py-1.5 rounded-md border border-amber-700 font-semibold text-xs bg-white disabled:opacity-50", "data-ai-limit-again": "" }, "Check again")
          )
        : null,

      // Status: problems with a button (Try again…) stay listed until handled; an ordinary message sits below them.
      studio && (studio.statusIssues || []).length
        ? h(
            "div",
            { className: "bg-amber-50 border-b border-amber-300 text-amber-950 px-4 py-1.5 text-xs shrink-0 space-y-1", role: "status", "data-status-issues": "" },
            studio.statusIssues.length > 1
              ? h("div", { className: "font-bold" }, studio.statusIssues.length + " things need attention")
              : null,
            studio.statusIssues.map((iss) =>
              h(
                "div",
                { key: iss.id, className: "flex items-center gap-2", "data-status-issue": "" },
                h("span", { className: "flex-1" }, iss.text),
                h(
                  "button",
                  {
                    type: "button",
                    "data-banner-action": "",
                    onClick: () => { studio.dismissStatusIssue(iss.id); iss.action.run(); },
                    className: "px-2.5 py-0.5 rounded bg-amber-600 text-white font-bold hover:bg-amber-700 whitespace-nowrap"
                  },
                  iss.action.label
                ),
                h("button", { type: "button", "aria-label": "Dismiss", onClick: () => studio.dismissStatusIssue(iss.id), className: "text-amber-700 hover:text-amber-950 font-bold px-1" }, "×")
              )
            )
          )
        : null,
      studio?.statusBanner
        ? h(
            "div",
            { className: "bg-slate-100 text-slate-800 border-b border-slate-200 px-4 py-1.5 text-xs flex items-center justify-between gap-2 shrink-0" },
            h("span", { className: "flex-1" }, studio.statusBanner),
            typeof studio.setStatusBanner === "function"
              ? h(
                  "button",
                  {
                    type: "button",
                    "aria-label": "Dismiss",
                    onClick: () => studio.setStatusBanner(""),
                    className: "text-slate-500 hover:text-slate-900 font-bold px-1"
                  },
                  "×"
                )
              : null
          )
        : null,

      // Main Body + Optional Right Inspector
      h(
        "div",
        { className: "flex-1 flex min-h-0 overflow-hidden" },
        children,
        rightSidebar
      ),

      // First-run AI setup prompt
      showWelcome && !showApiModal
        ? h(
            "div",
            { className: "fixed inset-0 bg-slate-900/60 flex items-center justify-center z-[90] p-4", "data-ai-welcome": "" },
            h(
              "div",
              { role: "dialog", "aria-modal": "true", "aria-labelledby": "ai-welcome-title", ref: welcomeBox, tabIndex: -1, onKeyDown: (e) => { if (e.key === "Escape") { e.stopPropagation(); closeWelcome(); } }, className: "outline-none bg-white rounded-xl max-w-lg w-full p-6 shadow-xl border border-slate-200 space-y-4 text-sm max-h-[92vh] overflow-y-auto" },
              h("h2", { id: "ai-welcome-title", className: "text-lg font-bold text-slate-900" }, "Want AI to draft this for you?"),
              h(
                "p",
                { className: "text-slate-700 leading-relaxed" },
                "It's optional: you can build a whole course without it. With an AI key, the app does more of the drafting, and you check it."
              ),
              h(
                "details",
                { "data-fold": "", "data-ai-what": "" },
                h("summary", { className: "cursor-pointer text-[13px] font-semibold text-indigo-700" }, "What works without AI, and what a key adds"),
                h(
                "div",
                { className: "mt-2 grid sm:grid-cols-2 gap-3 text-[12px]", "data-ai-compare": "" },
                h(
                  "div",
                  { className: "rounded-lg border border-slate-200 p-3" },
                  h("div", { className: "font-bold text-slate-800 mb-1" }, "Without AI"),
                  h(
                    "ul",
                    { className: "list-disc pl-4 space-y-0.5 text-slate-600" },
                    h("li", null, "Outcomes and weeks read straight from your syllabus text (check them)"),
                    h("li", null, "Coverage check by keywords, and module readings"),
                    h("li", null, "Quiz questions only from books with glossaries and objectives (most OpenStax books); none for other sources"),
                    h("li", null, "Case, discussion and assignment as templates you fill in"),
                    h("li", null, "Slides, notes, study guides and flashcards drafted from the book's headings and terms"),
                    h("li", null, "Canvas export, course reader and everything else")
                  )
                ),
                h(
                  "div",
                  { className: "rounded-lg border border-indigo-200 bg-indigo-50/40 p-3" },
                  h("div", { className: "font-bold text-indigo-900 mb-1" }, "With an AI key, also"),
                  h(
                    "ul",
                    { className: "list-disc pl-4 space-y-0.5 text-slate-700" },
                    h("li", null, "Clean outcomes and modules from a syllabus or a course description"),
                    h("li", null, "A second, meaning-based coverage review"),
                    h("li", null, "Quiz and check-in questions for any reading"),
                    h("li", null, "Written cases (with data), discussions and assignments"),
                    h("li", null, "Practice problems, project drafts and activity ideas")
                  )
                )
              )
              ),
              h(
                "p",
                { className: "text-[12px] text-slate-500 leading-relaxed" },
                "Your key stays in this browser. The AI sees your course details and outcomes, any syllabus you import, and your assigned readings: the full text of books whose license allows it, and only the section titles, learning objectives and key terms of others, including OpenStax. The OER Library shows which for each book, and you can turn it off. The keyword coverage check runs in your browser."
              ),
              h(
                "div",
                { className: "rounded-lg border border-indigo-200 bg-indigo-50/60 p-4 space-y-3" },
                h("div", { className: "font-bold text-indigo-900" }, "Recommended: Google Gemini (free tier, no credit card)"),
                h(
                  "div",
                  { className: "rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900", "data-personal-account-note": "" },
                  h("strong", null, "Use a personal Google account. "),
                  "Gemini keys can't be created with a Waubonsee account. Sign in to Google AI Studio with a personal Gmail or Google account instead."
                ),
                h(
                  "p",
                  { className: "text-xs text-slate-800", "data-free-tier-privacy": "" },
                  h("strong", null, "Leave out private information. "),
                  "On the free tier, Google may use what you send to improve its products, and people there may read it. Don't include student information or anything confidential."
                ),
                h(
                  "ol",
                  { className: "space-y-2 text-xs text-slate-800" },
                h("li", { className: "flex gap-2" }, h("span", { className: "shrink-0 w-5 h-5 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center" }, "1"), h("span", null, "Open ", h("a", { href: "https://aistudio.google.com/apikey", target: "_blank", rel: "noopener noreferrer", className: "text-indigo-700 underline font-semibold" }, "Google AI Studio"), " and sign in with your personal Google account.")),
                h("li", { className: "flex gap-2" }, h("span", { className: "shrink-0 w-5 h-5 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center" }, "2"), h("span", null, "Click ", h("strong", null, "Create API key"), " and copy it.")),
                h("li", { className: "flex gap-2" }, h("span", { className: "shrink-0 w-5 h-5 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center" }, "3"), h("span", null, "Paste it below and click ", h("strong", null, "Check and save"), "."))
                ),
                h(
                  "div",
                  { className: "flex gap-2" },
                  h("input", {
                    "data-welcome-key": "",
                    type: "password",
                    autoComplete: "off",
                    "aria-label": "Gemini API key",
                    placeholder: "Paste your Gemini key (AIza...)",
                    value: welcomeKey,
                    onChange: (e) => { setWelcomeKey(e.target.value); setWelcomeState(null); },
                    onKeyDown: (e) => { if (e.key === "Enter") checkWelcomeKey(); },
                    className: "flex-1 min-w-0 px-3 py-2 border border-slate-300 rounded-md text-xs"
                  }),
                  h(
                    "button",
                    {
                      type: "button",
                      "data-welcome-save": "",
                      disabled: !welcomeKey.trim() || (welcomeState && welcomeState.busy),
                      onClick: checkWelcomeKey,
                      className: "px-4 py-2 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50"
                    },
                    welcomeState && welcomeState.busy ? "Checking…" : "Check and save"
                  )
                ),
                welcomeState && welcomeState.ok === false
                  ? h(
                      "div",
                      { className: "text-xs text-red-700 space-y-1", role: "alert", "data-welcome-error": "" },
                      h("p", null, "That key didn't work: " + welcomeState.text),
                      h(
                        "button",
                        { type: "button", onClick: () => saveWelcomeKey(welcomeKey.trim()), className: "underline text-slate-600" },
                        "Save it anyway"
                      )
                    )
                  : null
              ),
              h(
                "p",
                { className: "text-xs text-slate-600" },
                "Prefer Claude, OpenAI or OpenRouter? ",
                h(
                  "button",
                  { type: "button", "data-welcome-other": "", onClick: () => { setShowWelcome(false); openAiSettings(); }, className: "text-indigo-700 underline font-semibold" },
                  "Choose another provider"
                ),
                " (these are pay-as-you-go). You can change this any time from the AI button at the top of the page."
              ),
              h(
                "div",
                { className: "flex items-center justify-between gap-3 pt-1 border-t border-slate-100" },
                h(
                  "label",
                  { className: "flex items-center gap-1.5 text-xs text-slate-500 pt-3" },
                  h("input", { type: "checkbox", checked: welcomeNever, onChange: (e) => setWelcomeNever(e.target.checked) }),
                  "Don't show this again"
                ),
                h(
                  "button",
                  { type: "button", "data-welcome-skip": "", onClick: closeWelcome, className: "mt-3 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-50" },
                  "Not now, continue with limited features"
                )
              )
            )
          )
        : null,

      // AI provider settings modal
      showApiModal
        ? h(
            "div",
            {
              onClick: (e) => {
                if (e.target === e.currentTarget) setShowApiModal(false);
              },
              className: "fixed inset-0 bg-slate-900/55 flex items-center justify-center z-50 p-4"
            },
            h(
              "div",
              { className: "bg-white rounded-xl max-w-md w-full p-5 shadow-xl border border-slate-200 space-y-3 text-xs" },
              h(
                "div",
                { className: "flex items-center justify-between" },
                h("h3", { className: "text-sm font-bold text-slate-900" }, "AI assistant settings (optional)"),
                h(
                  "button",
                  {
                    type: "button",
                    onClick: () => setShowApiModal(false),
                    className: "text-slate-500 hover:text-slate-700 font-bold text-sm"
                  },
                  "×"
                )
              ),
              h(
                "p",
                { className: "text-slate-600 leading-relaxed" },
                "Everything works without AI, but functionality is limited without a key. A key lets the app draft outcomes, quiz questions, projects and supporting materials. Google Gemini is recommended because it has a free tier (use a personal Google account; Waubonsee accounts can't create keys). Your key stays in this browser and is sent only to the provider you choose. Prompts include your course details and outcomes, any syllabus you import, and your assigned readings: the full text of books whose license allows it, and only the section titles, learning objectives and key terms of others, including OpenStax. The keyword coverage check doesn't use AI; the optional AI review sends only each book's outline."
              ),
              h(
                "div",
                null,
                h("label", { className: "block font-bold text-slate-700 mb-1", htmlFor: "ai-provider" }, "AI provider"),
                h(
                  "select",
                  { id: "ai-provider", "data-ai-provider": "", value: providerDraft, onChange: (e) => switchProviderDraft(e.target.value), className: "w-full px-3 py-1.5 border border-slate-300 rounded-md bg-white" },
                  AI.ORDER.map((id) => h("option", { key: id, value: id }, AI.PROVIDERS[id].label))
                ),
                h("p", { className: "text-[11px] text-slate-500 mt-1" }, pInfo.note)
              ),
              h(
                "div",
                null,
                h(
                  "div",
                  { className: "flex items-center justify-between mb-1" },
                  h("label", { className: "font-bold text-slate-700", htmlFor: "ai-key" }, pInfo.short + " API key"),
                  h("a", { href: pInfo.keyUrl, target: "_blank", rel: "noopener noreferrer", className: "text-indigo-700 underline text-[11px]" }, "Get a key")
                ),
                h("input", {
                  id: "ai-key",
                  "data-ai-key": "",
                  type: "password",
                  autoComplete: "off",
                  value: apiKeyDraft,
                  onChange: (e) => { setApiKeyDraft(e.target.value); setTestState(null); },
                  placeholder: pInfo.keyPlaceholder,
                  className: "w-full px-3 py-1.5 border border-slate-300 rounded-md"
                })
              ),
              h(
                "div",
                null,
                h("label", { className: "block font-bold text-slate-700 mb-1", htmlFor: "ai-model" }, "Model (optional)"),
                h("input", {
                  id: "ai-model",
                  "data-ai-model": "",
                  value: modelDraft,
                  onChange: (e) => { setModelDraft(e.target.value); setTestState(null); },
                  placeholder: "Automatic",
                  className: "w-full px-3 py-1.5 border border-slate-300 rounded-md"
                }),
                h("p", { className: "text-[11px] text-slate-500 mt-1" }, pInfo.modelHint)
              ),
              h(
                "div",
                { className: "flex items-start gap-2" },
                h(
                  "button",
                  {
                    type: "button",
                    "data-ai-test": "",
                    disabled: !apiKeyDraft.trim() || (testState && testState.busy),
                    onClick: runKeyTest,
                    className: "px-3 py-1.5 rounded-lg border border-slate-300 font-semibold disabled:opacity-50 shrink-0"
                  },
                  testState && testState.busy ? "Testing…" : "Test key"
                ),
                testState && !testState.busy
                  ? h("p", { "data-ai-test-result": "", role: "status", className: "text-[11px] leading-snug " + (testState.ok ? "text-emerald-700" : "text-red-700") }, testState.text)
                  : null
              ),
              h(
                "label",
                { className: "flex items-start gap-2 text-[12px] text-slate-700", "data-ai-free-tier": "" },
                h("input", {
                  type: "checkbox",
                  className: "mt-0.5",
                  checked: freeTierDraft,
                  onChange: (e) => setFreeTierDraft(e.target.checked)
                }),
                h("span", null,
                  h("strong", null, "My key is on a free tier. "),
                  "The app spaces out requests (about 10 a minute) to stay under the free per-minute limit, which is slower but fails far less. Untick for a paid key; the app still slows down if the provider says it's busy.")
              ),
              h(
                "div",
                { className: "flex justify-end gap-2 pt-2" },
                AI.getKey(providerDraft)
                  ? h(
                      "button",
                      { type: "button", "data-ai-remove-key": "", onClick: handleRemoveKey, className: "mr-auto px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 font-semibold" },
                      "Remove saved key"
                    )
                  : null,
                h(
                  "button",
                  {
                    type: "button",
                    onClick: () => setShowApiModal(false),
                    className: "px-3 py-1.5 rounded-lg border border-slate-300 font-semibold"
                  },
                  "Cancel"
                ),
                h(
                  "button",
                  {
                    type: "button",
                    onClick: handleSaveApiConfig,
                    className: "px-4 py-1.5 rounded-lg bg-indigo-600 text-white font-bold"
                  },
                  "Save Settings"
                )
              )
            )
          )
        : null
    );
  }

  window.StudioShell = StudioShell;
})();
