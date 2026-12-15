(function (global) {
  const HTTPS = "https:" + "//";
  const GEMINI_BASE_URL = HTTPS + "generativelanguage.googleapis.com/v1beta/models";
  const AI_STUDIO_KEY_URL = HTTPS + "aistudio.google.com/apikey";
  const STORAGE_KEY = "iai_oer_studio_workspace_v8";
  const NODE_WIDTH = 212;

  const GENERATION_STEPS = [
    { title: "Reading Course Description", detail: "Finding the outcomes the course is expected to cover..." },
    { title: "Extracting Course Outcomes & Lesson Topics", detail: "Separating course outcomes from supporting lesson topics..." },
    { title: "Ordering Concepts", detail: "Working out which concepts build on which..." },
    { title: "Syncing Module Plan, OER Audits & Assessments", detail: "Updating all downstream course-building stages..." }
  ];

  const MODULE_PLAN_STEPS = [
    { title: "Ordering Concepts", detail: "Making sure foundational topics come before the outcomes that build on them..." },
    { title: "Partitioning Into Instructional Modules", detail: "Balancing workload and Bloom\u2019s thinking levels across modules..." },
    { title: "Drafting Measurable Module Learning Outcomes", detail: "Aligning Bloom action verbs to your course outcomes..." },
    { title: "Syncing Syllabus Schedule & Active Learning Prompts", detail: "Preparing Stage 2 & Stage 3 OER alignment..." }
  ];

  const ASSESSMENT_STRATEGIES = [
    {
      id: "diagnostic",
      label: "Diagnostic Root-Cause Quiz (Traces Prerequisites)",
      shortLabel: "Diagnostic Quiz",
      badge: "Prerequisite Tracing",
      description: "Multiple-choice items where each distractor maps to a specific upstream prerequisite misconception."
    },
    {
      id: "concept_inventory",
      label: "Concept Inventory & Misconception Distractor Test",
      shortLabel: "Concept Inventory",
      badge: "Conceptual Reasoning",
      description: "Qualitative conceptual probes targeting deep mental models rather than rote formula plug-and-chug."
    },
    {
      id: "worked_problem_set",
      label: "Scaffolded Problem Set with Partial-Credit Steps",
      shortLabel: "Scaffolded Problem Set",
      badge: "Procedural Mastery",
      description: "Multi-step analytical problems broken into checkpoint prompts with partial-credit grading criteria."
    },
    {
      id: "synthesis",
      label: "Multi-Node Bridge Synthesis Case Study",
      shortLabel: "Synthesis Case Study",
      badge: "Transfer & Synthesis",
      description: "Real-world scenario requiring students to integrate prerequisite concepts into downstream capstone skills."
    },
    {
      id: "authentic_lab",
      label: "Authentic Applied Lab / Project Milestone",
      shortLabel: "Applied Lab / Project",
      badge: "Performance Task",
      description: "Hands-on artifact or empirical investigation prompt with milestone deliverables and analytical rubric."
    },
    {
      id: "oral_viva",
      label: "Oral Defense / Viva Protocol & Follow-Up Probes",
      shortLabel: "Oral Defense / Viva",
      badge: "AI-Resilient Assessment",
      description: "Structured 5-minute instructor-student questioning protocol with dynamic follow-up probes to verify authentic understanding."
    },
    {
      id: "rigor",
      label: "IAI Panel Bloom-Calibrated Rigor Audit",
      shortLabel: "IAI Rigor Audit",
      badge: "Transfer Articulation",
      description: "Transfer-equivalent exam items calibrated to statewide IAI panel cognitive rigor expectations."
    },
    {
      id: "exit_ticket_assess",
      label: "Low-Stakes Formative Concept Check (Exit Ticket)",
      shortLabel: "Formative Exit Ticket",
      badge: "Rapid Check",
      description: "Quick 3-minute end-of-class check with confidence self-rating and immediate triage guidance."
    }
  ];

  const SAMPLE_OER_SOURCES = {
    "M1 900-1": [
      {
        id: "oer_calc_1",
        title: "OpenStax Calculus Vol. 1 — Ch. 2 & 3: Limits and Derivatives",
        author: "Gilbert Strang & Edwin Herman (OpenStax)",
        license: "CC BY-NC-SA 4.0",
        url: HTTPS + "openstax.org/books/calculus-volume-1/pages/2-2-the-limit-of-a-function",
        content:
          "Section 2.2 The Limit of a Function: A function f(x) approaches the limit L as x approaches a if the values of f(x) become arbitrarily close to L whenever x is sufficiently close to a (but not equal to a). One-sided limits examine left-hand and right-hand behavior separately, and indeterminate forms such as 0/0 are resolved via factoring or conjugate rationalization. Continuity at a point x = a requires three conditions: f(a) is defined, the two-sided limit exists, and lim(x->a) f(x) = f(a).\n\nSection 3.1 Defining the Derivative: The slope of the tangent line to y = f(x) at x = a is the limit of the difference quotient [f(a + h) - f(a)] / h as h approaches 0. Instantaneous velocity is the derivative of position s(t), bridging secant slopes to instantaneous rate of change.\n\nSection 3.3 Differentiation Rules & 3.6 The Chain Rule: For polynomial and rational functions, the Power Rule states d/dx(x^n) = n*x^(n-1), alongside the Product Rule and Quotient Rule. For composite functions h(x) = f(g(x)), decomposing outer f(u) and inner g(x) layers allows the Chain Rule h'(x) = f'(g(x)) * g'(x) to multiply the outer rate of change by the inner rate of change."
      }
    ],
    "CS 911": [
      {
        id: "oer_cs_1",
        title: "Think C++ / OpenDSA — Control Structures & Procedural Abstraction",
        author: "Allen B. Downey & Virginia Tech OpenDSA",
        license: "CC BY-SA 4.0",
        url: HTTPS + "opendsa-server.cs.vt.edu/OpenDSA/Books/Everything/html/index.html",
        content:
          "Chapter 3 Selection & Boolean Logic: Conditional selection structures (if, else if, else, switch) evaluate boolean expressions and truth tables returning true or false. Always test boundary values (e.g., 0, 70, 100) with relational (<, <=, ==) and logical (&&, ||, !) operators to prevent off-by-one branching errors.\n\nChapter 4 Repetition & Loops: Definite loops (for) iterate a known number of times using an index counter, while indefinite loops (while, do-while) continue until a sentinel condition becomes false. Every while loop must update its loop control variable inside the body to avoid infinite loops.\n\nChapter 5 Procedural Abstraction: Functions encapsulate reusable sub-algorithms with typed parameters, return values, and block-level local variable scope. Pass-by-value copies argument values into local stack frames, preventing unintended side effects on caller variables."
      }
    ],
    "S1 900": [
      {
        id: "oer_bio_1",
        title: "OpenStax Concepts of Biology — Ch. 3: Cell Structure & Membrane Transport",
        author: "Samantha Fowler, Rebecca Roush, James Wise (OpenStax)",
        license: "CC BY 4.0",
        url: HTTPS + "openstax.org/books/concepts-biology/pages/3-5-passive-transport",
        content:
          "Section 3.5 Passive Transport & Osmosis: Eukaryotic and prokaryotic plasma membranes are selectively permeable phospholipid bilayers regulating passive and active membrane transport. Osmosis is the diffusion of free water molecules across a semipermeable membrane from a region of lower solute concentration (hypotonic) to higher solute concentration (hypertonic). In an isotonic solution, extracellular and intracellular osmolarity match (~300 mOsm/L in human red blood cells), producing zero net water movement. Placing animal cells in hypotonic solution causes swelling and lysis; hypertonic solution causes crenation."
      }
    ]
  };

  const IAI_PRESETS = {
    "M1 900-1": {
      code: "MTH 131",
      iaiCode: "M1 900-1",
      title: "Calculus I",
      nextCourse: {
        code: "MTH 132",
        title: "Calculus II",
        description: "Topics include applications of integration, techniques of integration (integration by parts, trigonometric substitution, partial fractions), improper integrals, indeterminate forms and L'Hopital's rule, infinite sequences and series, Taylor and Maclaurin series, parametric equations, and polar coordinates."
      },
      description:
        "Topics include (but are not limited to) the following: limits and continuity; definition of derivative, rate of change, slope; derivatives of polynomial and rational functions; the chain rule; implicit differentials; approximation by differentials; higher order derivatives; Rolle's Theorem and mean value theorem; applications of the derivative; anti-derivative; the definite integral; the fundamental theorem of calculus; area, volume, other applications of the integral; the calculus of the trigonometric functions; logarithmic and exponential functions.",
      graph: {
        nodes: [
          { id: "c1_sub", origin: "subconcept", parentIaiId: "c1", label: "One-Sided Limits & Indeterminate Forms", module: "Foundations", bloom: "Understand", skosUri: "iai:M1-900-1/sub/one-sided-limits", description: "Evaluate left- and right-hand limits graphically and algebraically using factoring and conjugates.", oerIdea: "Interactive removable discontinuity slider." },
          { id: "c1", origin: "iai", label: "Limits & Continuity", module: "Foundations", bloom: "Understand", skosUri: "iai:M1-900-1/limits-continuity", description: "Evaluate one-sided and two-sided limits algebraically and graphically, and determine continuity at a point and on intervals.", oerIdea: "Interactive epsilon-delta slider and removable discontinuity explorer." },
          { id: "c2", origin: "iai", label: "Definition of Derivative", module: "Differentiation", bloom: "Understand", skosUri: "iai:M1-900-1/derivative-definition", description: "Connect secant slopes and instantaneous rates of change via the limit definition of the derivative.", oerIdea: "Zoom-in tangent line local linearity micro-simulation." },
          { id: "c3", origin: "iai", label: "Polynomial & Rational Rules", module: "Differentiation", bloom: "Apply", skosUri: "iai:M1-900-1/poly-rational-rules", description: "Compute derivatives using power, product, and quotient rules for polynomial and rational expressions.", oerIdea: "Step-by-step derivative rule matcher and practice generator." },
          { id: "c4", origin: "iai", label: "Trig, Log & Exp Calculus", module: "Transcendentals", bloom: "Apply", skosUri: "iai:M1-900-1/transcendental-calculus", description: "Differentiate and integrate trigonometric, inverse trigonometric, exponential, and logarithmic functions.", oerIdea: "Visual unit-circle derivative comparison for sin(x) and cos(x)." },
          { id: "c5_sub", origin: "subconcept", parentIaiId: "c5", label: "Composite Function Decomposition", module: "Differentiation", bloom: "Understand", skosUri: "iai:M1-900-1/sub/composite-decomposition", description: "Identify outer f(u) and inner g(x) layers in nested algebraic and transcendental expressions.", oerIdea: "Function machine layer peeler." },
          { id: "c5", origin: "iai", label: "The Chain Rule", module: "Differentiation", bloom: "Apply", skosUri: "iai:M1-900-1/chain-rule", description: "Differentiate composite functions by decomposing outer and inner function layers.", oerIdea: "Gear-ratio rate multiplier visualization for nested functions." },
          { id: "c6", origin: "iai", label: "Implicit & Higher-Order", module: "Differentiation", bloom: "Analyze", skosUri: "iai:M1-900-1/implicit-higher-order", description: "Find dy/dx for implicitly defined curves and interpret second/higher-order derivatives.", oerIdea: "Related-rates conical tank and ladder slider simulation." },
          { id: "c7", origin: "iai", label: "MVT & Differentials", module: "Applications", bloom: "Analyze", skosUri: "iai:M1-900-1/mvt-differentials", description: "Apply Rolle's Theorem, the Mean Value Theorem, and linear approximation via differentials.", oerIdea: "Interactive secant-tangent parallel finder on curved intervals." },
          { id: "c8", origin: "iai", label: "Derivative Applications", module: "Applications", bloom: "Evaluate", skosUri: "iai:M1-900-1/derivative-applications", description: "Analyze extrema, concavity, curve sketching, and solve constrained optimization problems.", oerIdea: "Box-folding and fencing optimization sandbox with live area graph." },
          { id: "c9", origin: "iai", label: "Antiderivatives & Definite Integral", module: "Integration", bloom: "Understand", skosUri: "iai:M1-900-1/definite-integral", description: "Approximate net signed area using Riemann sums and find general antiderivatives.", oerIdea: "Left, right, midpoint, and trapezoid Riemann sum width adjuster." },
          { id: "c10", origin: "iai", label: "Fundamental Theorem of Calculus", module: "Integration", bloom: "Analyze", skosUri: "iai:M1-900-1/ftc", description: "Link differentiation and integration via FTC Parts 1 and 2 to evaluate definite integrals.", oerIdea: "Area-accumulation function plotter F(x) = integral from a to x." },
          { id: "c11", origin: "iai", label: "Area, Volume & Integral Apps", module: "Integration", bloom: "Create", skosUri: "iai:M1-900-1/integral-applications", description: "Model and compute area between curves, solids of revolution, and physical accumulation.", oerIdea: "3D washer/shell cross-section revolution previewer." }
        ],
        edges: [
          { source: "c1_sub", target: "c1", label: "prerequisite" },
          { source: "c1", target: "c2", label: "prerequisite" },
          { source: "c2", target: "c3", label: "prerequisite" },
          { source: "c2", target: "c4", label: "prerequisite" },
          { source: "c3", target: "c5_sub", label: "prerequisite" },
          { source: "c4", target: "c5_sub", label: "prerequisite" },
          { source: "c5_sub", target: "c5", label: "prerequisite" },
          { source: "c5", target: "c6", label: "prerequisite" },
          { source: "c3", target: "c7", label: "prerequisite" },
          { source: "c6", target: "c8", label: "prerequisite" },
          { source: "c7", target: "c8", label: "prerequisite" },
          { source: "c4", target: "c9", label: "prerequisite" },
          { source: "c7", target: "c9", label: "prerequisite" },
          { source: "c8", target: "c10", label: "prerequisite" },
          { source: "c9", target: "c10", label: "prerequisite" },
          { source: "c10", target: "c11", label: "prerequisite" }
        ]
      }
    },
    "CS 911": {
      code: "IAI CS 911",
      title: "Computer Science I",
      nextCourse: {
        code: "IAI CS 912",
        title: "Computer Science II",
        description: "Continuation of CS 911 covering object-oriented design, recursion, dynamic memory allocation, linked lists, stacks, queues, trees, searching and sorting algorithms, and algorithmic complexity analysis."
      },
      description:
        "The first in a sequence of courses for majors in Computer Science, Mathematics, and Engineering. Introduces a disciplined approach to problem-solving and algorithm development, in addition to an introduction to procedural and data abstraction. Covers: selection, repetition, and sequence control structures; program design, testing, and debugging using good programming style; block-structured high-level programming languages; arrays, records, and files.",
      graph: {
        nodes: [
          { id: "cs1", origin: "iai", label: "Problem Solving & Algorithms", module: "Core Logic", bloom: "Understand", skosUri: "iai:CS-911/algorithms", description: "Decompose computational problems into step-by-step pseudocode and flowcharts.", oerIdea: "Interactive flowchart stepper for everyday decision tasks." },
          { id: "cs2", origin: "iai", label: "Data Types, Variables & Sequence", module: "Core Logic", bloom: "Apply", skosUri: "iai:CS-911/sequence-variables", description: "Declare primitive data types, trace memory assignment, and write sequential I/O statements.", oerIdea: "Memory box visualizer showing variable assignment and type casting." },
          { id: "cs3_sub", origin: "subconcept", parentIaiId: "cs3", label: "Boolean Expressions & Truth Tables", module: "Control Flow", bloom: "Understand", skosUri: "iai:CS-911/sub/boolean-logic", description: "Evaluate relational (<, <=, ==) and logical (&&, ||, !) expressions without precedence bugs.", oerIdea: "Interactive truth-table gate tester." },
          { id: "cs3", origin: "iai", label: "Selection Control Structures", module: "Control Flow", bloom: "Apply", skosUri: "iai:CS-911/selection", description: "Implement boolean logic and branching via if/else and switch statements.", oerIdea: "Boolean truth-table gate tester with live branch highlighting." },
          { id: "cs4", origin: "iai", label: "Repetition & Loops", module: "Control Flow", bloom: "Apply", skosUri: "iai:CS-911/repetition", description: "Construct definite and indefinite loops (for, while, do-while) and avoid off-by-one errors.", oerIdea: "Loop iteration trace table visualizer." },
          { id: "cs5", origin: "iai", label: "Procedural Abstraction & Functions", module: "Abstraction", bloom: "Analyze", skosUri: "iai:CS-911/functions", description: "Design modular functions with parameters, return values, and block-level variable scope.", oerIdea: "Call-stack frame visualizer showing pass-by-value vs reference." },
          { id: "cs6", origin: "iai", label: "Testing, Debugging & Style", module: "Engineering", bloom: "Evaluate", skosUri: "iai:CS-911/testing-debugging", description: "Apply unit test cases, trace runtime bugs, and enforce readable documentation standards.", oerIdea: "Interactive buggy-code clinic with breakpoint stepping." },
          { id: "cs7", origin: "iai", label: "Arrays & Data Abstraction", module: "Data Structures", bloom: "Apply", skosUri: "iai:CS-911/arrays", description: "Store, traverse, search, and sort indexed collections using 1D and 2D arrays.", oerIdea: "Array index pointer sandbox for linear search and selection sort." },
          { id: "cs8", origin: "iai", label: "Records (Structs) & File I/O", module: "Data Structures", bloom: "Create", skosUri: "iai:CS-911/records-files", description: "Combine heterogeneous fields into records and persist data using external text/binary files.", oerIdea: "CSV record parser and file stream state simulator." }
        ],
        edges: [
          { source: "cs1", target: "cs2", label: "prerequisite" },
          { source: "cs2", target: "cs3_sub", label: "prerequisite" },
          { source: "cs3_sub", target: "cs3", label: "prerequisite" },
          { source: "cs2", target: "cs4", label: "prerequisite" },
          { source: "cs3", target: "cs5", label: "prerequisite" },
          { source: "cs4", target: "cs5", label: "prerequisite" },
          { source: "cs5", target: "cs6", label: "prerequisite" },
          { source: "cs5", target: "cs7", label: "prerequisite" },
          { source: "cs6", target: "cs8", label: "prerequisite" },
          { source: "cs7", target: "cs8", label: "prerequisite" }
        ]
      }
    },
    "S1 900": {
      code: "IAI S1 900",
      title: "Introduction to Biology",
      nextCourse: {
        code: "IAI L1 900L",
        title: "General Biology II (Organismal & Ecology)",
        description: "Continuation covering biodiversity, plant and animal anatomy and physiology, evolutionary mechanisms, population genetics, community ecology, and ecosystem conservation."
      },
      description:
        "An introductory course for non-science majors covering the fundamental principles of biology. Topics include the scientific method, basic chemistry of life, cell structure and function, cellular energetics (photosynthesis and cellular respiration), cell division (mitosis and meiosis), Mendelian and molecular genetics, evolution by natural selection, and basic ecological principles.",
      graph: {
        nodes: [
          { id: "b1", origin: "iai", label: "Scientific Method & Nature of Science", module: "Foundations", bloom: "Understand", skosUri: "iai:S1-900/scientific-method", description: "Formulate testable hypotheses, identify control/experimental variables, and interpret empirical data.", oerIdea: "Virtual controlled experiment builder with sample-size noise." },
          { id: "b2", origin: "iai", label: "Chemistry of Life & Macromolecules", module: "Molecular Basis", bloom: "Understand", skosUri: "iai:S1-900/chemistry-of-life", description: "Relate water properties, pH, and the four biological macromolecules to cellular roles.", oerIdea: "Interactive dehydration synthesis and hydrolysis builder." },
          { id: "b3_sub", origin: "subconcept", parentIaiId: "b3", label: "Phospholipid Bilayer & Osmosis Tonicity", module: "Cell Biology", bloom: "Understand", skosUri: "iai:S1-900/sub/osmosis-tonicity", description: "Predict net water movement across semipermeable membranes in hypotonic, isotonic, and hypertonic environments.", oerIdea: "Osmosis tonicity cell swelling simulator." },
          { id: "b3", origin: "iai", label: "Cell Structure & Membrane Transport", module: "Cell Biology", bloom: "Analyze", skosUri: "iai:S1-900/cell-structure", description: "Compare prokaryotic/eukaryotic organelles and model passive vs. active membrane transport.", oerIdea: "Osmosis tonicity simulator (hypertonic, isotonic, hypotonic)." },
          { id: "b4", origin: "iai", label: "Cellular Energetics (ATP)", module: "Cell Biology", bloom: "Analyze", skosUri: "iai:S1-900/cellular-energetics", description: "Trace energy flow through photosynthesis and cellular respiration.", oerIdea: "Light-intensity and CO2 rate adjuster for chloroplasts & mitochondria." },
          { id: "b5", origin: "iai", label: "Cell Division: Mitosis & Meiosis", module: "Genetics", bloom: "Analyze", skosUri: "iai:S1-900/cell-division", description: "Contrast somatic cell replication (mitosis) with gamete formation and crossing over (meiosis).", oerIdea: "Interactive chromosome alignment and nondisjunction stepper." },
          { id: "b6", origin: "iai", label: "Mendelian & Molecular Genetics", module: "Genetics", bloom: "Apply", skosUri: "iai:S1-900/genetics", description: "Predict inheritance via Punnett squares and trace DNA transcription and translation.", oerIdea: "Codon-to-amino-acid ribosome workbench with mutation tester." },
          { id: "b7", origin: "iai", label: "Evolution by Natural Selection", module: "Systems", bloom: "Evaluate", skosUri: "iai:S1-900/evolution", description: "Explain how genetic variation and differential reproduction drive adaptation and speciation.", oerIdea: "Peppered moth / antibiotic resistance allele frequency simulator." },
          { id: "b8", origin: "iai", label: "Ecological Principles & Ecosystems", module: "Systems", bloom: "Evaluate", skosUri: "iai:S1-900/ecology", description: "Analyze trophic energy pyramids, nutrient cycling, and population dynamics.", oerIdea: "Predator-prey Lotka-Volterra population balance sandbox." }
        ],
        edges: [
          { source: "b1", target: "b2", label: "prerequisite" },
          { source: "b2", target: "b3_sub", label: "prerequisite" },
          { source: "b3_sub", target: "b3", label: "prerequisite" },
          { source: "b3", target: "b4", label: "prerequisite" },
          { source: "b3", target: "b5", label: "prerequisite" },
          { source: "b5", target: "b6", label: "prerequisite" },
          { source: "b4", target: "b7", label: "prerequisite" },
          { source: "b6", target: "b7", label: "prerequisite" },
          { source: "b7", target: "b8", label: "prerequisite" }
        ]
      }
    }
  };

  const BLOOM_COLORS = {
    Remember: { bg: "#f1f5f9", border: "#64748b", text: "#334155" },
    Understand: { bg: "#eff6ff", border: "#3b82f6", text: "#1e3a8a" },
    Apply: { bg: "#ecfdf5", border: "#10b981", text: "#065f46" },
    Analyze: { bg: "#fefce8", border: "#eab308", text: "#713f12" },
    Evaluate: { bg: "#fff7ed", border: "#f97316", text: "#7c2d12" },
    Create: { bg: "#faf5ff", border: "#a855f7", text: "#581c87" }
  };

  const MODULE_PALETTE = [
    { bg: "#eef2ff", border: "#6366f1", text: "#312e81" },
    { bg: "#ecfeff", border: "#06b6d4", text: "#164e63" },
    { bg: "#f0fdf4", border: "#22c55e", text: "#14532d" },
    { bg: "#fffbeb", border: "#f59e0b", text: "#78350f" },
    { bg: "#fdf2f8", border: "#ec4899", text: "#831843" },
    { bg: "#f5f3ff", border: "#8b5cf6", text: "#4c1d95" }
  ];

  const EXPORT_METADATA = {
    oer_bundle: {
      label: "OER Course Module Bundle (HTML)",
      ext: "oer-course-bundle.html",
      mime: "text/html",
      audience: "Canvas Pages, GitHub Pages & Faculty Handouts",
      howToUse: "Open in any browser or embed inside Canvas/D2L to give students an interactive syllabus map, CC-licensed OER reading links, and aligned assessments in one self-contained page."
    },
    pressbooks_xml: {
      label: "Pressbooks XML (WXR)",
      ext: "pressbooks.xml",
      mime: "application/xml",
      audience: "Pressbooks Open Publishing & Textbook Authoring",
      howToUse: "In Pressbooks, open Tools -> Import -> WordPress / Pressbooks XML and upload this file to automatically create your book's Parts, Chapters, learning objectives, and CC attribution metadata."
    },
    skos: {
      label: "W3C SKOS (JSON-LD)",
      ext: "skos.jsonld",
      mime: "application/ld+json",
      audience: "Statewide Transfer Registries & Linked-Data Catalogs",
      howToUse: "Publish this JSON-LD file to GitHub Pages or an institutional repository to give every IAI learning outcome and subconcept a permanent W3C SKOS URI."
    },
    mermaid: {
      label: "Mermaid.js Diagram",
      ext: "graph.mmd",
      mime: "text/plain",
      audience: "GitHub Docs, Syllabi & Notion/Obsidian Wikis",
      howToUse: "Paste inside a ```mermaid code block in any GitHub README.md, Notion page, or Obsidian note to automatically render an always-up-to-date prerequisite flowchart."
    },
    skill: {
      label: "AI Agent SKILL.md",
      ext: "SKILL.md",
      mime: "text/markdown",
      audience: "AI Tutors, Teaching Assistants & Custom GPTs/Agents",
      howToUse: "Drop this file into an AI agent's skills folder or system prompt so the tutor enforces strict scope guardrails—distinguishing official IAI outcomes from supporting subconcepts."
    },
    imscc: {
      label: "Canvas IMSCC XML",
      ext: "imsmanifest.xml",
      mime: "application/xml",
      audience: "Canvas, D2L Brightspace & Blackboard LMS",
      howToUse: "Use as the root imsmanifest.xml inside an IMS Common Cartridge (.imscc) zip package to scaffold your course's module hierarchy directly inside your LMS."
    },
    xapi: {
      label: "xAPI / LRS Manifest",
      ext: "xapi-profile.json",
      mime: "application/json",
      audience: "Learning Record Stores (LRS) & Adaptive Courseware",
      howToUse: "Load into an xAPI/cmi5-compatible Learning Record Store to record standardized student mastery events mapped to each IAI concept ID."
    }
  };

  function estimateNodeHeight(node) {
    const labelLen = (node.label || "").length;
    const metaLen = ((node.module || "") + " • " + (node.bloom || "")).length;
    const labelLines = Math.max(1, Math.ceil(labelLen / 22));
    const metaLines = metaLen > 24 ? 2 : 1;
    return Math.max(92, 30 + metaLines * 14 + labelLines * 17 + 12);
  }

  function computeAcyclicLayout(nodes, edges, targetViewportWidth = 960) {
    if (!nodes.length) return { nodes: [], edges: [] };
    const nodeMap = new Map(
      nodes.map((n) => [
        n.id,
        { ...n, origin: n.origin === "subconcept" ? "subconcept" : "iai", height: estimateNodeHeight(n) }
      ])
    );
    const validEdges = [];
    const adj = new Map(nodes.map((n) => [n.id, []]));

    const hasPath = (start, goal) => {
      const visited = new Set();
      const stack = [start];
      while (stack.length) {
        const curr = stack.pop();
        if (curr === goal) return true;
        if (!visited.has(curr)) {
          visited.add(curr);
          for (const nxt of adj.get(curr) || []) stack.push(nxt);
        }
      }
      return false;
    };

    for (const e of edges) {
      if (!nodeMap.has(e.source) || !nodeMap.has(e.target) || e.source === e.target) continue;
      if (!hasPath(e.target, e.source)) {
        validEdges.push(e);
        adj.get(e.source).push(e.target);
      }
    }

    const inDeg = new Map(nodes.map((n) => [n.id, 0]));
    validEdges.forEach((e) => inDeg.set(e.target, (inDeg.get(e.target) || 0) + 1));

    const rank = new Map(nodes.map((n) => [n.id, 0]));
    const queue = nodes.filter((n) => inDeg.get(n.id) === 0).map((n) => n.id);
    const processed = new Set();

    while (queue.length) {
      const u = queue.shift();
      processed.add(u);
      for (const v of adj.get(u) || []) {
        rank.set(v, Math.max(rank.get(v) || 0, (rank.get(u) || 0) + 1));
        inDeg.set(v, inDeg.get(v) - 1);
        if (inDeg.get(v) === 0) queue.push(v);
      }
    }
    nodes.forEach((n) => {
      if (!processed.has(n.id)) rank.set(n.id, 0);
    });

    const columns = new Map();
    nodes.forEach((n) => {
      const r = rank.get(n.id) || 0;
      if (!columns.has(r)) columns.set(r, []);
      columns.get(r).push(n.id);
    });

    const sortedCols = Array.from(columns.keys()).sort((a, b) => a - b);
    const COL_GAP = 54;
    const COL_PITCH = NODE_WIDTH + COL_GAP;
    const ROW_VERTICAL_GAP = 22;
    const BAND_GAP = 52;
    const LEFT_MARGIN = 36;
    const TOP_MARGIN = 32;

    const usableW = Math.max(520, targetViewportWidth - LEFT_MARGIN * 2);
    const maxColsPerBand = Math.max(2, Math.min(5, Math.floor((usableW + COL_GAP) / COL_PITCH)));

    const tempOrderY = new Map();
    sortedCols.forEach((colIdx) => {
      const colNodes = columns.get(colIdx);
      if (colIdx > 0) {
        colNodes.sort((a, b) => {
          const parentsA = validEdges.filter((e) => e.target === a).map((e) => tempOrderY.get(e.source) ?? 0);
          const parentsB = validEdges.filter((e) => e.target === b).map((e) => tempOrderY.get(e.source) ?? 0);
          const avgA = parentsA.length ? parentsA.reduce((s, v) => s + v, 0) / parentsA.length : 0;
          const avgB = parentsB.length ? parentsB.reduce((s, v) => s + v, 0) / parentsB.length : 0;
          return avgA - avgB;
        });
      }
      colNodes.forEach((id, idx) => tempOrderY.set(id, idx * 100));
    });

    const bands = [];
    for (let i = 0; i < sortedCols.length; i += maxColsPerBand) {
      bands.push(sortedCols.slice(i, i + maxColsPerBand));
    }

    let currentBandTop = TOP_MARGIN;
    bands.forEach((bandCols, bandIdx) => {
      const isReversed = bandIdx % 2 === 1;
      const colHeights = bandCols.map((colIdx) => {
        const ids = columns.get(colIdx);
        const sumH = ids.reduce((acc, id) => acc + (nodeMap.get(id)?.height || 92), 0);
        return sumH + Math.max(0, ids.length - 1) * ROW_VERTICAL_GAP;
      });
      const maxBandHeight = Math.max(110, ...colHeights);

      bandCols.forEach((colIdx, seqPosInBand) => {
        const visualSlot = isReversed ? maxColsPerBand - 1 - seqPosInBand : seqPosInBand;
        const ids = columns.get(colIdx);
        const thisColH = colHeights[seqPosInBand];
        let cursorY = currentBandTop + (maxBandHeight - thisColH) / 2;

        ids.forEach((id) => {
          const node = nodeMap.get(id);
          node.x = LEFT_MARGIN + visualSlot * COL_PITCH;
          node.y = Math.round(cursorY);
          node.rank = colIdx;
          node.band = bandIdx;
          node.isReversedRow = isReversed;
          cursorY += node.height + ROW_VERTICAL_GAP;
        });
      });

      currentBandTop += maxBandHeight + BAND_GAP;
    });

    return { nodes: Array.from(nodeMap.values()), edges: validEdges };
  }

  function stripHtmlToPlainText(htmlStr) {
    if (!htmlStr) return "";
    try {
      const doc = new DOMParser().parseFromString(htmlStr, "text/html");
      doc.querySelectorAll("script, style").forEach((el) => el.remove());
      return (doc.body?.textContent || "")
        .replace(/\r\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .replace(/[ \t]{2,}/g, " ")
        .trim();
    } catch (e) {
      return htmlStr.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    }
  }

  function parsePressbooksXmlToSources(xmlText, fallbackBookTitle = "Pressbooks OER Export") {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlText, "text/xml");
    if (xmlDoc.querySelector("parsererror")) {
      throw new Error("Invalid XML structure. Please ensure you exported a standard Pressbooks XML (WXR) file.");
    }

    const getTagText = (parent, tagName) => {
      if (!parent) return "";
      const direct = parent.getElementsByTagName(tagName)[0];
      if (direct && direct.textContent) return direct.textContent.trim();
      const local = tagName.includes(":") ? tagName.split(":")[1] : tagName;
      const byLocal = parent.getElementsByTagNameNS("*", local)[0];
      return byLocal?.textContent?.trim() || "";
    };

    const channel = xmlDoc.getElementsByTagName("channel")[0];
    const bookTitle = getTagText(channel, "title") || fallbackBookTitle;
    const bookUrl = getTagText(channel, "link") || "";
    const bookAuthor = getTagText(channel, "dc:creator") || getTagText(channel, "wp:author_display_name") || "Pressbooks OER Author";

    let detectedLicense = "License not specified (check source)";
    const allMetas = Array.from(xmlDoc.getElementsByTagNameNS("*", "postmeta"));
    for (const pm of allMetas) {
      const k = getTagText(pm, "wp:meta_key");
      const v = getTagText(pm, "wp:meta_value");
      if (k === "pb_book_license" && v) {
        const map = {
          "cc-by": "CC BY 4.0",
          "cc-by-sa": "CC BY-SA 4.0",
          "cc-by-nc": "CC BY-NC 4.0",
          "cc-by-nc-sa": "CC BY-NC-SA 4.0",
          "cc-by-nd": "CC BY-ND 4.0",
          "cc-by-nc-nd": "CC BY-NC-ND 4.0",
          "public-domain": "CC0 1.0 Public Domain"
        };
        detectedLicense = map[v.toLowerCase()] || v.toUpperCase();
        break;
      }
    }

    const items = Array.from(xmlDoc.getElementsByTagName("item"));
    const extracted = [];

    items.forEach((item, idx) => {
      const postType = getTagText(item, "wp:post_type");
      const status = getTagText(item, "wp:status");
      if (!["chapter", "front-matter", "back-matter", "post", "page"].includes(postType)) return;
      if (status && !["publish", "web-only", "private"].includes(status)) return;

      const chTitle = getTagText(item, "title") || "Chapter " + (idx + 1);
      const rawEncoded = getTagText(item, "content:encoded") || getTagText(item, "description");
      const plainBody = stripHtmlToPlainText(rawEncoded);
      if (plainBody.length < 40) return;

      const chAuthor = getTagText(item, "dc:creator") || bookAuthor;
      const chUrl = getTagText(item, "link") || bookUrl;

      extracted.push({
        id: "pb_" + Date.now().toString(36) + "_" + idx,
        title: bookTitle + " — " + chTitle,
        author: chAuthor,
        license: detectedLicense,
        url: chUrl,
        content: plainBody.slice(0, 28000)
      });
    });

    if (!extracted.length) {
      throw new Error("No published chapters found inside this Pressbooks XML file.");
    }

    return { bookTitle, sources: extracted };
  }

  function auditOerCoverageForNode(node, oerSources, aiAuditMap = {}) {
    if (!node || !oerSources?.length) {
      return {
        status: "uncovered",
        label: "No OER Yet",
        rationale: "No OER textbook chapters have been ingested for this course yet.",
        matches: []
      };
    }

    const genericStopWords = new Set([
      "and", "the", "for", "with", "from", "into", "of", "to", "in", "on", "by", "at", "as", "is", "are", "that", "this",
      "rules", "applications", "core", "setup", "basic", "principles", "introduction", "overview", "concepts", "methods",
      "types", "functions", "systems", "analysis", "design", "process", "management", "business", "course", "students",
      "evaluate", "apply", "analyze", "understand", "explain", "identify", "compare", "determine", "compute", "model",
      "solve", "using", "via", "other", "related", "general", "chapter", "section"
    ]);

    const normalizeStem = (w) => w.toLowerCase().replace(/(ing|ed|es|s|tion|tions|ity|ies)$/, "");
    const extractDistinctTerms = (str) =>
      Array.from(
        new Set(
          (str || "")
            .toLowerCase()
            .split(/[^a-z0-9]+/)
            .filter((w) => w.length >= 4 && !genericStopWords.has(w))
        )
      );

    const titleTerms = extractDistinctTerms(node.label);
    const descTerms = extractDistinctTerms(node.description).filter((w) => !titleTerms.includes(w));
    const allTargetTerms = [...titleTerms, ...descTerms];

    if (!allTargetTerms.length) {
      return {
        status: "uncovered",
        label: "Uncovered",
        rationale: "No specific domain terminology matched in the uploaded OER text.",
        matches: []
      };
    }

    const matches = [];
    let totalSubstantiveParasAcrossBook = 0;

    oerSources.forEach((src) => {
      const chapterTitleLower = (src.title || "").toLowerCase();
      const chapterHeaderAndText = (src.title || "") + "\n" + (src.content || "");
      const fullTextLower = chapterHeaderAndText.toLowerCase();
      const paragraphs = (src.content || "")
        .split(/\n+/)
        .map((p) => p.trim())
        .filter((p) => p.length > 40);

      const termMatchesInText = (t, txt) => {
        const stem = normalizeStem(t);
        if (stem.length >= 4) return new RegExp("\\b" + stem + "[a-z]*\\b", "i").test(txt);
        return new RegExp("\\b" + t + "\\b", "i").test(txt);
      };

      const matchedTitleTerms = titleTerms.filter((t) => termMatchesInText(t, fullTextLower));
      const matchedDescTerms = descTerms.filter((t) => termMatchesInText(t, fullTextLower));
      const totalDistinctMatched = matchedTitleTerms.length + matchedDescTerms.length;

      const titleInChapterHeading = titleTerms.some((t) => termMatchesInText(t, chapterTitleLower));
      const matchedTitleInHeadingCount = titleTerms.filter((t) => termMatchesInText(t, chapterTitleLower)).length;

      let bestPara = "";
      let bestParaScore = 0;
      let deepParagraphCount = 0;
      let moderateParagraphCount = 0;
      let totalTermOccurrences = 0;
      let explanatoryChars = 0;

      paragraphs.forEach((p) => {
        const pLow = p.toLowerCase();
        let pTitleHits = 0;
        let pDescHits = 0;
        let pOccurrences = 0;

        matchedTitleTerms.forEach((t) => {
          const stem = normalizeStem(t);
          const rx = new RegExp("\\b" + (stem.length >= 4 ? stem + "[a-z]*" : t) + "\\b", "g");
          const m = pLow.match(rx);
          if (m) {
            pTitleHits += 1;
            pOccurrences += m.length;
            totalTermOccurrences += m.length;
          }
        });
        matchedDescTerms.forEach((t) => {
          const stem = normalizeStem(t);
          const rx = new RegExp("\\b" + (stem.length >= 4 ? stem + "[a-z]*" : t) + "\\b", "g");
          const m = pLow.match(rx);
          if (m) {
            pDescHits += 1;
            pOccurrences += m.length;
            totalTermOccurrences += m.length;
          }
        });

        const hasPedagogicalCue = /(example|definition|defined as|theorem|formula|step|figure|table|rule|therefore|for instance)/i.test(p);
        const paraScore =
          pTitleHits * 3.0 +
          pDescHits * 1.4 +
          Math.min(4, pOccurrences * 0.6) +
          (hasPedagogicalCue && (pTitleHits > 0 || pDescHits > 1) ? 1.5 : 0);

        if (paraScore >= 4.2 && p.length >= 110) {
          deepParagraphCount += 1;
          explanatoryChars += p.length;
        } else if (paraScore >= 2.2) {
          moderateParagraphCount += 1;
          explanatoryChars += Math.round(p.length * 0.5);
        }

        if (paraScore > bestParaScore) {
          bestParaScore = paraScore;
          bestPara = p;
        }
      });

      totalSubstantiveParasAcrossBook += deepParagraphCount + Math.floor(moderateParagraphCount / 2);

      const titleCoverageRatio = titleTerms.length > 0 ? matchedTitleTerms.length / titleTerms.length : 0;
      const overallRatio = totalDistinctMatched / Math.max(1, allTargetTerms.length);

      const rawDepth =
        (titleInChapterHeading ? 26 + matchedTitleInHeadingCount * 8 : 0) +
        titleCoverageRatio * 24 +
        overallRatio * 14 +
        Math.min(24, deepParagraphCount * 7 + moderateParagraphCount * 2) +
        Math.min(12, Math.floor(explanatoryChars / 220));
      const depthScore = Math.min(100, Math.round(rawDepth));

      const isFull =
        depthScore >= 52 &&
        matchedTitleTerms.length >= 1 &&
        (titleCoverageRatio >= 0.5 || matchedTitleTerms.length >= 2 || titleInChapterHeading) &&
        totalDistinctMatched >= 3 &&
        totalTermOccurrences >= 4 &&
        bestPara.length >= 100 &&
        (deepParagraphCount >= 1 || moderateParagraphCount >= 2);

      const isSubstantivePartial =
        !isFull &&
        depthScore >= 26 &&
        (matchedTitleTerms.length >= 1 || matchedDescTerms.length >= 2) &&
        totalDistinctMatched >= 2 &&
        (deepParagraphCount >= 1 || moderateParagraphCount >= 1) &&
        bestPara.length >= 65;

      if (isFull || isSubstantivePartial) {
        const tier = isFull ? "full" : "partial";
        const matchedTermsPreview = [...matchedTitleTerms, ...matchedDescTerms].slice(0, 5).join(", ");
        const missingTermsPreview = [...titleTerms, ...descTerms]
          .filter((t) => !matchedTitleTerms.includes(t) && !matchedDescTerms.includes(t))
          .slice(0, 3)
          .join(", ");

        const depthLabel =
          depthScore >= 75 ? "Primary Dedicated Chapter" : depthScore >= 52 ? "In-Depth Coverage" : "Supporting / Partial Coverage";

        const rationale = isFull
          ? depthLabel + " (Depth " + depthScore + '/100) in "' + src.title + '" — ' + Math.max(1, deepParagraphCount + moderateParagraphCount) + " substantive section(s) covering: " + matchedTermsPreview + "."
          : depthLabel + " (Depth " + depthScore + '/100) in "' + src.title + '" (covers: ' + matchedTermsPreview + (missingTermsPreview ? "; lighter on: " + missingTermsPreview : "") + ").";

        matches.push({
          sourceId: src.id,
          title: src.title,
          author: src.author,
          license: src.license,
          url: src.url,
          excerpt: bestPara,
          tier,
          depthScore,
          depthLabel,
          substantiveSections: deepParagraphCount + moderateParagraphCount,
          rationale
        });
      }
    });

    matches.sort((a, b) => {
      if (b.depthScore !== a.depthScore) return b.depthScore - a.depthScore;
      if (a.tier !== b.tier) return a.tier === "full" ? -1 : 1;
      return b.substantiveSections - a.substantiveSections;
    });

    const topDeepMatches = matches.slice(0, 4);

    if (topDeepMatches.length >= 2 && topDeepMatches[0].tier === "partial" && totalSubstantiveParasAcrossBook >= 3) {
      topDeepMatches[0].tier = "full";
      topDeepMatches[0].rationale =
        'Comprehensive cross-chapter coverage (led by "' + topDeepMatches[0].title + '", Depth ' + topDeepMatches[0].depthScore + "/100).";
    }

    const bestStatus = topDeepMatches.length ? topDeepMatches[0].tier : "uncovered";
    const bestRationale = topDeepMatches.length
      ? topDeepMatches[0].rationale
      : "No substantive coverage found across the " + oerSources.length + " ingested OER chapter(s).";

    const aiOverride = aiAuditMap?.[node.id];
    if (aiOverride && ["full", "partial", "uncovered"].includes(aiOverride.status)) {
      if (aiOverride.status === "uncovered" && bestStatus === "full") {
        return { status: "full", label: "Comprehensive", rationale: bestRationale, matches: topDeepMatches };
      }
      return {
        status: aiOverride.status,
        label: aiOverride.status === "full" ? "Comprehensive" : aiOverride.status === "partial" ? "Partial" : "Uncovered",
        rationale: aiOverride.rationale || bestRationale,
        matches: aiOverride.status === "uncovered" ? [] : topDeepMatches
      };
    }

    return {
      status: bestStatus,
      label: bestStatus === "full" ? "Comprehensive" : bestStatus === "partial" ? "Partial" : "Uncovered",
      rationale: bestRationale,
      matches: topDeepMatches
    };
  }

  function normalizeExternalUrl(rawUrl) {
    const trimmed = (rawUrl || "").trim();
    if (!trimmed) return "";
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return HTTPS + trimmed;
  }

  function buildModularCoursePlan(meta, laidOutGraph, oerSources = [], numModules = 8, modality = "In-Person / Hybrid", aiAuditMap = {}) {
    const ordered = [...laidOutGraph.nodes].sort((a, b) => (a.rank || 0) - (b.rank || 0));
    const count = Math.max(1, Math.min(24, Number(numModules) || 8));
    if (!ordered.length) return { numModules: count, modality, modules: [] };

    const modules = [];
    for (let m = 0; m < count; m++) {
      const startIdx = Math.floor((m * ordered.length) / count);
      const endIdx = Math.floor(((m + 1) * ordered.length) / count);
      const rawSlice = ordered.slice(startIdx, Math.max(startIdx + 1, endIdx));
      const nodesInMod = Array.from(new Map(rawSlice.map((n) => [n.id, n])).values());

      const primaryTheme = nodesInMod[0]?.module || "Unit " + (m + 1);
      const leadConcept = nodesInMod[nodesInMod.length - 1]?.label || nodesInMod[0]?.label || "Core Concepts";
      const moduleTitle =
        nodesInMod.length === 1
          ? "Module " + (m + 1) + ": " + nodesInMod[0].label
          : "Module " + (m + 1) + ": " + primaryTheme + " — " + leadConcept;

      const learningOutcomes = nodesInMod.map((n, loIdx) => {
        const verb =
          n.bloom === "Remember" ? "Identify and recall" :
          n.bloom === "Understand" ? "Explain and interpret" :
          n.bloom === "Apply" ? "Apply and execute" :
          n.bloom === "Analyze" ? "Analyze and differentiate" :
          n.bloom === "Evaluate" ? "Evaluate and justify" : "Design and synthesize";
        const cleanDesc = (n.description || n.label).replace(/\.$/, "");
        return {
          id: "mlo_" + (m + 1) + "_" + (loIdx + 1) + "_" + n.id,
          nodeId: n.id,
          origin: n.origin || "iai",
          bloom: n.bloom,
          label: n.label,
          statement: verb + " " + cleanDesc.charAt(0).toLowerCase() + cleanDesc.slice(1) + "."
        };
      });

      const readingMap = new Map();
      nodesInMod.forEach((n) => {
        const audit = auditOerCoverageForNode(n, oerSources, aiAuditMap);
        audit.matches.forEach((r) => {
          const existing = readingMap.get(r.sourceId);
          if (!existing || (r.depthScore || 0) > (existing.depthScore || 0)) {
            readingMap.set(r.sourceId, {
              sourceId: r.sourceId,
              title: r.title,
              license: r.license,
              url: r.url,
              tier: r.tier,
              depthScore: r.depthScore || 50
            });
          }
        });
      });
      const matchedReadings = Array.from(readingMap.values()).sort((a, b) => (b.depthScore || 0) - (a.depthScore || 0));

      const capstoneNode = nodesInMod[nodesInMod.length - 1];
      const suggestedActivity =
        modality === "Asynchronous Online"
          ? "Interactive OER Concept Sandbox + Threaded Peer Problem Critique on " + capstoneNode.label
          : modality === "Hybrid"
          ? "Pre-Class OER Reading Check + In-Person Think-Pair-Share Lab on " + capstoneNode.label
          : "Guided Worked-Example Workshop + 3-Minute Exit Ticket on " + capstoneNode.label;

      modules.push({
        id: "mod_" + (m + 1) + "_" + Date.now().toString(36),
        moduleNumber: m + 1,
        title: moduleTitle,
        theme: primaryTheme,
        nodes: nodesInMod,
        learningOutcomes,
        matchedReadings,
        suggestedActivity
      });
    }

    return { numModules: count, modality, modules };
  }

  function formatCoursePlanAsMarkdown(meta, plan) {
    if (!plan?.modules?.length) return "";
    const lines = [
      "# " + meta.code + ": " + meta.title + " — " + plan.modules.length + "-Module Course Plan",
      "**Modality:** " + plan.modality + " | **Total Modules:** " + plan.modules.length,
      ""
    ];
    plan.modules.forEach((mod, mIdx) => {
      const modNum = mIdx + 1;
      lines.push("## " + mod.title);
      lines.push("**Module Learning Outcomes (MLOs):**");
      mod.learningOutcomes.forEach((lo, idx) => {
        const tag = lo.origin === "subconcept" ? "[Supporting Subconcept]" : "[Official IAI Outcome]";
        lines.push("- **MLO " + modNum + "." + (idx + 1) + "** " + tag + " *(Bloom: " + lo.bloom + ")*: " + lo.statement);
      });
      const readingsStr = mod.matchedReadings.length
        ? mod.matchedReadings.map((r) => r.title + " (" + r.license + ")" + (r.url ? " — " + r.url : "")).join("; ")
        : "Assign corresponding OER chapter in Stage 3 (Align OER)";
      lines.push("**Aligned OER Readings:** " + readingsStr);
      lines.push("**Active Learning & Formative Check:** " + mod.suggestedActivity);
      lines.push("");
    });
    return lines.join("\n");
  }

  function formatCoursePlanAsSyllabusLines(plan) {
    if (!plan?.modules?.length) return "Week 1: Course Orientation";
    return plan.modules
      .map((mod, idx) => {
        const modNum = idx + 1;
        const topics = (mod.nodes || []).map((n) => n.label).join("; ");
        const loSummary = (mod.learningOutcomes || []).map((lo) => lo.label || lo.statement).join("; ");
        const reading = mod.matchedReadings?.[0] ? " [Reading: " + mod.matchedReadings[0].title + "]" : "";
        return "Module " + modNum + " (" + mod.title.replace(/^Module \d+:\s*/, "") + "): " + (topics || loSummary) + reading;
      })
      .join("\n");
  }

  function buildSyllabusFromGraph(laidOutGraph, oerSources = [], numModules = 8, aiAuditMap = {}) {
    const plan = buildModularCoursePlan({ code: "", title: "" }, laidOutGraph, oerSources, numModules, "In-Person / Hybrid", aiAuditMap);
    return formatCoursePlanAsSyllabusLines(plan);
  }

  function inferNextCourseProposal(code, title, laidOutGraph) {
    const exitNodes = laidOutGraph.nodes.filter((n) => !laidOutGraph.edges.some((e) => e.source === n.id));
    const exitNames = exitNodes.map((n) => n.label).join(", ");
    const numMatch = (code || "").match(/(\d+)/g);
    let nextCode = (code || "IAI COURSE") + " II";
    if (numMatch && numMatch.length) {
      const lastNum = numMatch[numMatch.length - 1];
      const inc = String(parseInt(lastNum, 10) + 1);
      nextCode = code.replace(new RegExp(lastNum + "$"), inc);
      if (nextCode === code) nextCode = code + "-2";
    }
    const nextTitle = /\bI\b$/.test(title || "") ? title.replace(/\bI\b$/, "II") : "Intermediate / Applied " + (title || "Course");
    const nextDescription =
      "Second-sequence course building directly upon " + (code || "the introductory course") + " (" + (title || "foundations") +
      "). Expects incoming fluency in " + (exitNames || "core foundational competencies") +
      ", extending into advanced analytical modeling, multi-step synthesis, and capstone applications.";
    return { code: nextCode, title: nextTitle, description: nextDescription };
  }

  function parseDescriptionLocally(code, title, description, viewportWidth) {
    const cleaned = description
      .replace(/Topics include\s*\(but are not limited to\)\s*the following:/gi, "")
      .replace(/Covers:/gi, ";")
      .replace(/Includes:/gi, ";");
    const rawParts = cleaned
      .split(/[;.\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 4 && !/^(an introductory|the first in a sequence|prerequisite)/i.test(s));

    const parts = rawParts.length >= 3 ? rawParts.slice(0, 12) : [
      title + " Foundations",
      "Core Principles of " + title,
      "Analytical Methods",
      "Applied Problem Solving",
      "Capstone Synthesis"
    ];

    const blooms = ["Understand", "Understand", "Apply", "Apply", "Analyze", "Evaluate", "Create"];
    const slugBase = (code || "IAI-COURSE").replace(/\s+/g, "-");
    const nodes = [];
    const edges = [];

    parts.forEach((part, idx) => {
      const label = part.length > 56 ? part.slice(0, 53) + "..." : part.charAt(0).toUpperCase() + part.slice(1);
      const modNum = Math.floor(idx / Math.max(1, Math.ceil(parts.length / 3))) + 1;
      const iaiId = "iai_" + (idx + 1);

      if (idx === 0 || idx === 2) {
        const subId = "sub_" + (idx + 1);
        nodes.push({
          id: subId,
          origin: "subconcept",
          parentIaiId: iaiId,
          label: "Core Terminology & Setup: " + label.slice(0, 32),
          module: "Module " + modNum,
          bloom: "Understand",
          skosUri: "iai:" + slugBase + "/sub-" + (idx + 1),
          description: "Foundational definitions, notation, and boundary checks required before mastering " + label + ".",
          oerIdea: "Interactive vocabulary and boundary-condition check for " + label + "."
        });
        edges.push({ source: subId, target: iaiId, label: "prerequisite" });
        if (idx > 0) edges.push({ source: "iai_" + idx, target: subId, label: "prerequisite" });
      } else if (idx > 0) {
        edges.push({ source: "iai_" + idx, target: iaiId, label: "prerequisite" });
      }

      nodes.push({
        id: iaiId,
        origin: "iai",
        label,
        module: "Module " + modNum,
        bloom: blooms[Math.min(blooms.length - 1, Math.floor((idx / parts.length) * blooms.length))],
        skosUri: "iai:" + slugBase + "/concept-" + (idx + 1),
        description: "Master " + part.toLowerCase() + " in alignment with " + (code || "IAI") + " statewide articulation standards.",
        oerIdea: "Interactive concept check and micro-simulation for " + label + "."
      });
    });

    return computeAcyclicLayout(nodes, edges, viewportWidth);
  }

  function generateLocalSubconceptsForNode(targetNode, existingEdges, code) {
    const slugBase = (code || "IAI").replace(/\s+/g, "-");
    const ts = Date.now().toString(36);
    const sub1 = {
      id: "sub_" + ts + "_1",
      origin: "subconcept",
      parentIaiId: targetNode.id,
      label: "Definitions & Boundary Conditions: " + targetNode.label.slice(0, 28),
      module: targetNode.module,
      bloom: "Understand",
      skosUri: "iai:" + slugBase + "/sub/" + targetNode.id + "-foundations",
      description: "Identify formal definitions, notation, and validity assumptions required for " + targetNode.label + ".",
      oerIdea: "Concept-check flashcards and boundary condition tester."
    };
    const sub2 = {
      id: "sub_" + ts + "_2",
      origin: "subconcept",
      parentIaiId: targetNode.id,
      label: "Guided Procedural Mechanics: " + targetNode.label.slice(0, 28),
      module: targetNode.module,
      bloom: "Apply",
      skosUri: "iai:" + slugBase + "/sub/" + targetNode.id + "-mechanics",
      description: "Execute standard step-by-step procedures and avoid common misconceptions in " + targetNode.label + ".",
      oerIdea: "Step-by-step worked example stepper."
    };

    const incoming = existingEdges.filter((e) => e.target === targetNode.id);
    const remainingEdges = existingEdges.filter((e) => e.target !== targetNode.id);
    const rewiredIncoming = incoming.map((e) => ({ source: e.source, target: sub1.id, label: "prerequisite" }));
    const chainEdges = [
      ...rewiredIncoming,
      { source: sub1.id, target: sub2.id, label: "prerequisite" },
      { source: sub2.id, target: targetNode.id, label: "prerequisite" }
    ];
    return { newNodes: [sub1, sub2], nextEdges: [...remainingEdges, ...chainEdges] };
  }

  function escapeXml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function generatePressbooksWxrXml(meta, graph, oerSources, aiAuditMap = {}) {
    const nowIso = new Date().toISOString().replace("T", " ").slice(0, 19);
    const modules = Array.from(new Set(graph.nodes.map((n) => n.module)));
    const primaryLicense = oerSources?.[0]?.license || "License not specified (check source)";
    const licenseSlug = primaryLicense.toLowerCase().includes("nc-sa") ? "cc-by-nc-sa" :
      primaryLicense.toLowerCase().includes("sa") ? "cc-by-sa" :
      primaryLicense.toLowerCase().includes("nc") ? "cc-by-nc" : "cc-by";

    let postId = 100;
    const partsXml = [];
    const chaptersXml = [];

    modules.forEach((mod, mIdx) => {
      const partId = postId++;
      const modSlug = mod.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      partsXml.push([
        "    <item>",
        "      <title>" + escapeXml(mod) + "</title>",
        "      <wp:post_id>" + partId + "</wp:post_id>",
        "      <wp:post_date>" + nowIso + "</wp:post_date>",
        "      <wp:post_name>" + escapeXml(modSlug) + "</wp:post_name>",
        "      <wp:status>publish</wp:status>",
        "      <wp:menu_order>" + (mIdx + 1) + "</wp:menu_order>",
        "      <wp:post_type>part</wp:post_type>",
        "    </item>"
      ].join("\n"));

      const modNodes = graph.nodes.filter((n) => n.module === mod);
      modNodes.forEach((n, cIdx) => {
        const chId = postId++;
        const chSlug = n.id.toLowerCase().replace(/[^a-z0-9]+/g, "-");
        const prereqs = graph.edges
          .filter((e) => e.target === n.id)
          .map((e) => graph.nodes.find((x) => x.id === e.source)?.label)
          .filter(Boolean);
        const audit = auditOerCoverageForNode(n, oerSources, aiAuditMap);
        const originBadge = n.origin === "subconcept" ? "Supporting Subconcept" : "Official IAI Outcome";

        const htmlBody = [
          '<div class="textbox learning-objectives">',
          "  <h3>" + escapeXml(originBadge) + " • Bloom Level: " + escapeXml(n.bloom) + "</h3>",
          "  <p>" + escapeXml(n.description) + "</p>",
          "  <p><strong>Prerequisites:</strong> " + escapeXml(prereqs.length ? prereqs.join(", ") : "None (Entry Concept)") + "</p>",
          "</div>",
          ...(audit.matches.length
            ? [
                "<h2>Aligned OER Reading Excerpt (" + escapeXml(audit.label) + " Coverage)</h2>",
                "<blockquote>",
                "  <p>" + escapeXml(audit.matches[0].excerpt) + "</p>",
                "  <footer>— " + escapeXml(audit.matches[0].title) + " (" + escapeXml(audit.matches[0].license) + ")" + (audit.matches[0].url ? " • " + escapeXml(audit.matches[0].url) : "") + "</footer>",
                "</blockquote>"
              ]
            : []),
          "<h2>Interactive Learning Activity</h2>",
          "<p>" + escapeXml(n.oerIdea || "Concept check and applied problem solving for " + n.label + ".") + "</p>"
        ].join("\n");

        chaptersXml.push([
          "    <item>",
          "      <title>" + escapeXml(n.label) + "</title>",
          "      <dc:creator><![CDATA[faculty]]></dc:creator>",
          "      <content:encoded><![CDATA[\n" + htmlBody + "\n]]></content:encoded>",
          "      <wp:post_id>" + chId + "</wp:post_id>",
          "      <wp:post_date>" + nowIso + "</wp:post_date>",
          "      <wp:post_name>" + escapeXml(chSlug) + "</wp:post_name>",
          "      <wp:status>publish</wp:status>",
          "      <wp:post_parent>" + partId + "</wp:post_parent>",
          "      <wp:menu_order>" + (cIdx + 1) + "</wp:menu_order>",
          "      <wp:post_type>chapter</wp:post_type>",
          "      <wp:postmeta><wp:meta_key>pb_show_title</wp:meta_key><wp:meta_value><![CDATA[on]]></wp:meta_value></wp:postmeta>",
          "      <wp:postmeta><wp:meta_key>pb_section_license</wp:meta_key><wp:meta_value><![CDATA[" + licenseSlug + "]]></wp:meta_value></wp:postmeta>",
          "    </item>"
        ].join("\n"));
      });
    });

    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<rss version="2.0"',
      '  xmlns:excerpt="[http://wordpress.org/export/1.2/excerpt/](http://wordpress.org/export/1.2/excerpt/)"',
      '  xmlns:content="[http://purl.org/rss/1.0/modules/content/](http://purl.org/rss/1.0/modules/content/)"',
      '  xmlns:dc="[http://purl.org/dc/elements/1.1/](http://purl.org/dc/elements/1.1/)"',
      '  xmlns:wp="[http://wordpress.org/export/1.2/](http://wordpress.org/export/1.2/)">',
      "  <channel>",
      "    <title>" + escapeXml(meta.code + ": " + meta.title) + "</title>",
      "    <description>" + escapeXml(meta.description) + "</description>",
      "    <language>en-US</language>",
      "    <wp:wxr_version>1.2</wp:wxr_version>",
      "    <item>",
      "      <title>Book Information</title>",
      "      <wp:post_id>1</wp:post_id>",
      "      <wp:status>publish</wp:status>",
      "      <wp:post_type>metadata</wp:post_type>",
      "      <wp:postmeta><wp:meta_key>pb_title</wp:meta_key><wp:meta_value><![CDATA[" + meta.code + ": " + meta.title + "]]></wp:meta_value></wp:postmeta>",
      "      <wp:postmeta><wp:meta_key>pb_book_license</wp:meta_key><wp:meta_value><![CDATA[" + licenseSlug + "]]></wp:meta_value></wp:postmeta>",
      "      <wp:postmeta><wp:meta_key>pb_about_50</wp:meta_key><wp:meta_value><![CDATA[" + meta.description + "]]></wp:meta_value></wp:postmeta>",
      "    </item>",
      ...partsXml,
      ...chaptersXml,
      "  </channel>",
      "</rss>"
    ].join("\n");
  }

  function generateSkosJsonLd(meta, graph) {
    const baseUri = HTTPS + "itransfer.org/skos/" + (meta.code || "iai-course").replace(/\s+/g, "-");
    return JSON.stringify(
      {
        "@context": {
          skos: "[http://www.w3.org/2004/02/skos/core#](http://www.w3.org/2004/02/skos/core#)",
          dct: "[http://purl.org/dc/terms/](http://purl.org/dc/terms/)",
          iai: HTTPS + "itransfer.org/vocab/",
          bloom: HTTPS + "purl.org/bloom/"
        },
        "@id": baseUri,
        "@type": "skos:ConceptScheme",
        "dct:identifier": meta.code,
        "dct:title": meta.title,
        "dct:description": meta.description,
        "skos:hasTopConcept": graph.nodes
          .filter((n) => !graph.edges.some((e) => e.target === n.id))
          .map((n) => ({ "@id": baseUri + "/" + n.id })),
        "@graph": graph.nodes.map((n) => {
          const prereqs = graph.edges.filter((e) => e.target === n.id).map((e) => ({ "@id": baseUri + "/" + e.source }));
          const unlocks = graph.edges.filter((e) => e.source === n.id).map((e) => ({ "@id": baseUri + "/" + e.target }));
          return {
            "@id": baseUri + "/" + n.id,
            "@type": "skos:Concept",
            "skos:prefLabel": n.label,
            "skos:definition": n.description,
            "skos:inScheme": { "@id": baseUri },
            "iai:provenance": n.origin === "subconcept" ? "Supporting Subconcept" : "Official IAI Statewide Outcome",
            "iai:module": n.module,
            "bloom:cognitiveLevel": n.bloom,
            "iai:suggestedOerActivity": n.oerIdea,
            ...(prereqs.length ? { "skos:broader": prereqs } : {}),
            ...(unlocks.length ? { "skos:narrower": unlocks } : {})
          };
        })
      },
      null,
      2
    );
  }

  function generateMermaid(meta, graph) {
    const lines = ["%% " + meta.code + ": " + meta.title + " - Acyclic Learning Graph", "flowchart LR"];
    graph.nodes.forEach((n) => {
      const safeLabel = n.label.replace(/"/g, "'");
      const tag = n.origin === "subconcept" ? "Subconcept" : "IAI Outcome";
      lines.push("  " + n.id + '["[' + tag + "] " + safeLabel + "<br/><i>(" + n.bloom + ')</i>"]');
    });
    lines.push("");
    graph.edges.forEach((e) => lines.push("  " + e.source + " --> " + e.target));
    return lines.join("\n");
  }

  function generateAgentSkillMd(meta, graph, oerSources) {
    const ordered = [...graph.nodes].sort((a, b) => (a.rank || 0) - (b.rank || 0));
    return [
      "---",
      "name: " + meta.code.toLowerCase().replace(/\s+/g, "-") + "-ground-truth",
      "description: Ground-truth learning graph and OER textbook alignment for " + meta.code + " (" + meta.title + ").",
      "---",
      "",
      "# Ground-Truth Course Skill: " + meta.code + " — " + meta.title,
      "",
      "## Strict Pedagogical Guardrails",
      "1. **No Forward References:** Never introduce or assume mastery of a concept before all listed prerequisites have been covered.",
      "2. **Provenance Awareness:** Distinguish official **IAI Outcomes** (statewide transfer requirements) from **Supporting Subconcepts** (scaffolding steps).",
      "3. **OER Source Grounding:** Anchor definitions, notation, and examples in the instructor's adopted OER texts listed below.",
      "",
      ...(oerSources?.length
        ? [
            "## Adopted OER Textbooks & Licenses",
            ...oerSources.map((s) => "- **" + s.title + "** by " + (s.author || "OER Author") + " (" + s.license + ")" + (s.url ? " — " + s.url : "")),
            ""
          ]
        : []),
      "## Topological Learning Sequence",
      ...ordered.map((n, idx) => {
        const prereqs = graph.edges
          .filter((e) => e.target === n.id)
          .map((e) => graph.nodes.find((x) => x.id === e.source)?.label)
          .filter(Boolean);
        const originTag = n.origin === "subconcept" ? "Subconcept" : "IAI Outcome";
        return (
          (idx + 1) + ". **[" + originTag + "] " + n.label + "** [" + n.module + " | Bloom: " + n.bloom + "]\n" +
          "   - *Outcome:* " + n.description + "\n" +
          "   - *Prerequisites:* " + (prereqs.length ? prereqs.join(", ") : "None (Entry Node)")
        );
      })
    ].join("\n");
  }

  function generateCanvasImsccManifest(meta, graph) {
    const modules = Array.from(new Set(graph.nodes.map((n) => n.module)));
    const orgItems = modules
      .map((mod, mIdx) => {
        const modNodes = graph.nodes.filter((n) => n.module === mod);
        const itemsXml = modNodes
          .map((n) => '        <item identifier="ITEM_' + n.id + '" identifierref="RES_' + n.id + '">\n          <title>' + n.label + " [" + n.bloom + "]</title>\n        </item>")
          .join("\n");
        return '      <item identifier="MOD_' + (mIdx + 1) + '">\n        <title>' + mod + "</title>\n" + itemsXml + "\n      </item>";
      })
      .join("\n");

    const resXml = graph.nodes
      .map((n) => '    <resource identifier="RES_' + n.id + '" type="webcontent" href="wiki_content/' + n.id + '.html">\n      <file href="wiki_content/' + n.id + '.html"/>\n    </resource>')
      .join("\n");

    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<manifest identifier="MANIFEST_' + meta.code.replace(/\s+/g, "_") + '" xmlns="[http://www.imsglobal.org/xsd/imsccv1p1/imscp_v1p1](http://www.imsglobal.org/xsd/imsccv1p1/imscp_v1p1)" xmlns:lom="[http://ltsc.ieee.org/xsd/imsccv1p1/LOM/resource](http://ltsc.ieee.org/xsd/imsccv1p1/LOM/resource)">',
      "  <metadata>",
      "    <schema>IMS Common Cartridge</schema>",
      "    <schemaversion>1.1.0</schemaversion>",
      "    <lom:lom><lom:general>",
      "      <lom:title><lom:string>" + meta.code + ": " + meta.title + "</lom:string></lom:title>",
      "    </lom:general></lom:lom>",
      "  </metadata>",
      '  <organizations default="ORG_1">',
      '    <organization identifier="ORG_1" structure="rooted-hierarchy">',
      '      <item identifier="ROOT">',
      orgItems,
      "      </item>",
      "    </organization>",
      "  </organizations>",
      "  <resources>",
      resXml,
      "  </resources>",
      "</manifest>"
    ].join("\n");
  }

  function generateXapiManifest(meta, graph) {
    return JSON.stringify(
      {
        profile: HTTPS + "w3id.org/xapi/cmi5",
        courseId: HTTPS + "itransfer.org/courses/" + meta.code.replace(/\s+/g, "-"),
        title: meta.code + ": " + meta.title,
        statementsTemplate: graph.nodes.map((n) => ({
          actor: { objectType: "Agent", mbox: "mailto:student@institution.edu" },
          verb: { id: "[http://adlnet.gov/expapi/verbs/mastered](http://adlnet.gov/expapi/verbs/mastered)", display: { "en-US": "mastered" } },
          object: {
            id: HTTPS + "itransfer.org/skos/" + meta.code.replace(/\s+/g, "-") + "/" + n.id,
            definition: {
              name: { "en-US": n.label },
              description: { "en-US": n.description },
              extensions: {
                [HTTPS + "purl.org/bloom/level"]: n.bloom,
                [HTTPS + "itransfer.org/vocab/module"]: n.module,
                [HTTPS + "itransfer.org/vocab/origin"]: n.origin
              }
            }
          }
        }))
      },
      null,
      2
    );
  }

  function generateOerCourseBundleHtml(meta, graph, oerSources, aiAuditMap = {}) {
    const ordered = [...graph.nodes].sort((a, b) => (a.rank || 0) - (b.rank || 0));
    const nodesHtml = ordered
      .map((n, idx) => {
        const audit = auditOerCoverageForNode(n, oerSources, aiAuditMap);
        const prereqs = graph.edges
          .filter((e) => e.target === n.id)
          .map((e) => graph.nodes.find((x) => x.id === e.source)?.label)
          .filter(Boolean);
        const originBadge = n.origin === "subconcept" ? "Supporting Subconcept" : "Official IAI Outcome";
        const linkHtml = audit.matches[0]?.url
          ? ' • <a href="' + audit.matches[0].url + '" target="_blank" rel="noreferrer" style="color:#4f46e5;">Open Source Chapter ↗</a>'
          : "";
        const sourceBox = audit.matches.length
          ? '<div style="background:' + (audit.status === "full" ? "#ecfdf5" : "#fffbeb") + ';border-left:3px solid ' + (audit.status === "full" ? "#059669" : "#d97706") + ';padding:10px;margin-top:8px;font-size:13px;"><strong>[' +
            audit.label + " • Depth " + (audit.matches[0].depthScore || 50) + "/100] " + audit.matches[0].title + " (" + audit.matches[0].license + ")" + linkHtml + ":</strong><p style='margin:4px 0 0;'>" + audit.matches[0].excerpt + "</p></div>"
          : "";
        return (
          '<div style="background:#fff;border:' + (n.origin === "subconcept" ? "1px dashed #94a3b8" : "1px solid #cbd5e1") + ';border-radius:10px;padding:16px;margin-bottom:14px;">' +
          '<div style="font-size:11px;font-weight:700;color:#4f46e5;text-transform:uppercase;">Unit ' + (idx + 1) + " • " + originBadge + " • " + n.module + " • Bloom: " + n.bloom + "</div>" +
          '<h3 style="margin:4px 0 6px;font-size:17px;">' + n.label + "</h3>" +
          '<p style="margin:0 0 6px;color:#334155;font-size:14px;">' + n.description + "</p>" +
          '<div style="font-size:12px;color:#64748b;"><strong>Prerequisites:</strong> ' + (prereqs.length ? prereqs.join(", ") : "None (Entry Concept)") + "</div>" +
          sourceBox +
          "</div>"
        );
      })
      .join("\n");

    const attributionHtml = oerSources?.length
      ? '<footer style="margin-top:24px;padding:14px;background:#f1f5f9;border-radius:8px;font-size:12px;color:#475569;"><strong>Open Educational Resource Attribution:</strong><ul>' +
        oerSources
          .map(
            (s) =>
              "<li>" + s.title + " — " + (s.author || "OER Contributor") + " (" + s.license + ")" +
              (s.url ? ' — <a href="' + s.url + '" target="_blank" rel="noreferrer">' + s.url + "</a>" : "") + "</li>"
          )
          .join("") +
        "</ul></footer>"
      : "";

    return [
      "<!DOCTYPE html><html lang='en'><head><meta charset='UTF-8'/><title>" + meta.code + ": " + meta.title + " — OER Course Pack</title></head>",
      "<body style='font-family:system-ui,sans-serif;max-width:860px;margin:24px auto;padding:0 16px;background:#f8fafc;color:#0f172a;'>",
      "<header style='border-bottom:2px solid #e2e8f0;padding-bottom:12px;margin-bottom:20px;'>",
      "<div style='font-size:12px;font-weight:700;color:#4f46e5;'>ILLINOIS ARTICULATION INITIATIVE • OER COURSE BUILDER</div>",
      "<h1 style='margin:4px 0;'>" + meta.code + ": " + meta.title + "</h1>",
      "<p style='color:#475569;font-size:14px;'>" + meta.description + "</p>",
      "</header>",
      nodesHtml,
      attributionHtml,
      "</body></html>"
    ].join("\n");
  }

  function buildConceptSpecificSimHtml(node, meta, prereqs) {
    const safeTitle = (node.label || "").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const safeDesc = (node.description || "").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const safeCode = (meta.code || "").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const lbl = (node.label || "").toLowerCase();
    const prereqList = prereqs.length ? prereqs.map((p) => p.label).join(", ") : "Course Entry Concept";

    let widgetBody = "";
    let widgetScript = "";

    if (/limit|continuity|derivative|slope|chain|implicit|mvt|application/.test(lbl)) {
      widgetBody = [
        '<div class="box">',
        '  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">',
        '    <label style="margin:0;">Secant Step Size (Δx): <span id="dxVal">1.50</span></label>',
        '    <span style="font-size:11px;color:#4f46e5;font-weight:700;">f(x) = 0.25x² + 1 at x = 2</span>',
        '  </div>',
        '  <input id="dxSlider" type="range" min="0.05" max="2.0" step="0.05" value="1.5" oninput="drawCalc(this.value)" />',
        '  <canvas id="calcCanvas" width="320" height="150" style="width:100%;background:#fff;border:1px solid #cbd5e1;border-radius:8px;margin-top:8px;"></canvas>',
        '  <div id="slopeReadout" style="margin-top:8px;font-size:12px;font-weight:600;color:#1e293b;"></div>',
        '</div>'
      ].join("\n");
      widgetScript = [
        "function drawCalc(dxStr) {",
        "  var dx = parseFloat(dxStr);",
        "  document.getElementById('dxVal').textContent = dx.toFixed(2);",
        "  var c = document.getElementById('calcCanvas');",
        "  var ctx = c.getContext('2d');",
        "  ctx.clearRect(0,0,c.width,c.height);",
        "  var f = function(x){ return 0.25*x*x + 1; };",
        "  var toX = function(x){ return 30 + x * 60; };",
        "  var toY = function(y){ return 135 - y * 24; };",
        "  ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1;",
        "  ctx.beginPath(); ctx.moveTo(20,135); ctx.lineTo(310,135); ctx.moveTo(30,10); ctx.lineTo(30,140); ctx.stroke();",
        "  ctx.strokeStyle = '#4f46e5'; ctx.lineWidth = 2.5;",
        "  ctx.beginPath();",
        "  for (var x=0; x<=4.4; x+=0.1) { if (x===0) ctx.moveTo(toX(x), toY(f(x))); else ctx.lineTo(toX(x), toY(f(x))); }",
        "  ctx.stroke();",
        "  var x0 = 2, y0 = f(x0), x1 = x0 + dx, y1 = f(x1);",
        "  var secSlope = (y1 - y0) / dx;",
        "  ctx.strokeStyle = '#e11d48'; ctx.lineWidth = 2;",
        "  ctx.beginPath(); ctx.moveTo(toX(0.4), toY(y0 + secSlope*(0.4 - x0))); ctx.lineTo(toX(4.3), toY(y0 + secSlope*(4.3 - x0))); ctx.stroke();",
        "  ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(toX(x0), toY(y0), 4, 0, Math.PI*2); ctx.fill();",
        "  ctx.fillStyle = '#e11d48'; ctx.beginPath(); ctx.arc(toX(x1), toY(y1), 4, 0, Math.PI*2); ctx.fill();",
        "  document.getElementById('slopeReadout').textContent = 'Secant slope = ' + secSlope.toFixed(3) + '  |  Exact tangent f\\'(2) = 1.000  |  Error = ' + Math.abs(secSlope - 1).toFixed(3);",
        "}",
        "drawCalc(1.5);"
      ].join("\n");
    } else if (/integral|antiderivative|fundamental|area|volume/.test(lbl)) {
      widgetBody = [
        '<div class="box">',
        '  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">',
        '    <label style="margin:0;">Subintervals (n): <span id="nVal">4</span></label>',
        '    <select id="ruleSel" onchange="drawRiemann()" style="font-size:11px;padding:2px 6px;border-radius:4px;border:1px solid #cbd5e1;">',
        '      <option value="left">Left Riemann Sum</option><option value="mid" selected>Midpoint Rule</option><option value="right">Right Riemann Sum</option>',
        '    </select>',
        '  </div>',
        '  <input id="nSlider" type="range" min="2" max="24" step="1" value="4" oninput="drawRiemann()" />',
        '  <canvas id="riemannCanvas" width="320" height="150" style="width:100%;background:#fff;border:1px solid #cbd5e1;border-radius:8px;margin-top:8px;"></canvas>',
        '  <div id="areaReadout" style="margin-top:8px;font-size:12px;font-weight:600;color:#1e293b;"></div>',
        '</div>'
      ].join("\n");
      widgetScript = [
        "function drawRiemann() {",
        "  var n = parseInt(document.getElementById('nSlider').value, 10);",
        "  var rule = document.getElementById('ruleSel').value;",
        "  document.getElementById('nVal').textContent = n;",
        "  var c = document.getElementById('riemannCanvas'); var ctx = c.getContext('2d'); ctx.clearRect(0,0,c.width,c.height);",
        "  var f = function(x){ return 0.5*x*x + 0.5; }; var a = 0, b = 3, dx = (b - a)/n;",
        "  var toX = function(x){ return 28 + x * 88; }; var toY = function(y){ return 135 - y * 22; }; var approx = 0;",
        "  for (var i=0; i<n; i++) {",
        "    var sampleX = rule==='left' ? a+i*dx : rule==='right' ? a+(i+1)*dx : a+(i+0.5)*dx;",
        "    var h = f(sampleX); approx += h * dx;",
        "    ctx.fillStyle = 'rgba(79,70,229,0.22)'; ctx.strokeStyle = '#4f46e5';",
        "    var rx = toX(a + i*dx), rw = dx * 88, ry = toY(h), rh = 135 - ry;",
        "    ctx.fillRect(rx, ry, rw, rh); ctx.strokeRect(rx, ry, rw, rh);",
        "  }",
        "  ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2; ctx.beginPath();",
        "  for (var x=0; x<=3.1; x+=0.08) { if (x===0) ctx.moveTo(toX(x), toY(f(x))); else ctx.lineTo(toX(x), toY(f(x))); }",
        "  ctx.stroke();",
        "  var exact = 0.5*(27/3) + 0.5*3;",
        "  document.getElementById('areaReadout').textContent = 'Approx Area = ' + approx.toFixed(3) + '  |  Exact ∫₀³ f(x)dx = ' + exact.toFixed(3);",
        "}",
        "drawRiemann();"
      ].join("\n");
    } else if (/selection|repetition|loop|array|function|algorithm|variable|record|testing|boolean/.test(lbl)) {
      widgetBody = [
        '<div class="box">',
        '  <label>Interactive Code Execution & Boundary Tester</label>',
        '  <div style="display:flex;gap:8px;margin-bottom:8px;">',
        '    <div style="flex:1;"><span style="font-size:11px;color:#475569;">Input Score (x): <strong id="scoreVal">78</strong></span><input id="scoreIn" type="range" min="0" max="105" value="78" oninput="runTrace()" /></div>',
        '    <div style="flex:1;"><span style="font-size:11px;color:#475569;">Loop Iterations (n): <strong id="loopVal">4</strong></span><input id="loopIn" type="range" min="1" max="8" value="4" oninput="runTrace()" /></div>',
        '  </div>',
        '  <pre id="traceOut" style="background:#0f172a;color:#e2e8f0;padding:10px;border-radius:8px;font-size:11.5px;line-height:1.45;margin:0;overflow-x:auto;"></pre>',
        '</div>'
      ].join("\n");
      widgetScript = [
        "function runTrace() {",
        "  var x = parseInt(document.getElementById('scoreIn').value, 10);",
        "  var n = parseInt(document.getElementById('loopIn').value, 10);",
        "  document.getElementById('scoreVal').textContent = x; document.getElementById('loopVal').textContent = n;",
        "  var branch = x > 100 ? 'INVALID_RANGE (>100)' : x >= 70 ? 'PASS_BRANCH (x >= 70)' : 'REMEDIATE_BRANCH (x < 70)';",
        "  var sum = 0, steps = []; for (var i=0; i<n; i++) { sum += (i+1); steps.push('i=' + i + '->sum=' + sum); }",
        "  document.getElementById('traceOut').textContent = '1. Selection Branch: ' + branch + '\\n2. Loop Trace (0..n-1): ' + steps.join(', ') + '\\n3. Final Postcondition: count=' + n + ', accumulator=' + sum;",
        "}",
        "runTrace();"
      ].join("\n");
    } else if (/cell|membrane|osmosis|energetic|mitosis|genetic|evolution|ecology|scientific|chemistry|phospholipid/.test(lbl)) {
      widgetBody = [
        '<div class="box">',
        '  <label>External Solute Concentration: <span id="solVal">300</span> mOsm/L</label>',
        '  <input id="solSlider" type="range" min="100" max="600" step="25" value="300" oninput="updateBio(this.value)" />',
        '  <div style="display:flex;align-items:center;justify-content:space-around;margin-top:10px;background:#fff;padding:12px;border-radius:8px;border:1px solid #cbd5e1;">',
        '    <div id="cellCircle" style="width:74px;height:74px;border-radius:999px;background:#bfdbfe;border:3px solid #2563eb;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#1e3a8a;transition:all 0.25s;">300 mOsm</div>',
        '    <div id="bioStatus" style="font-size:12px;max-width:195px;color:#1e293b;line-height:1.4;"></div>',
        '  </div>',
        '</div>'
      ].join("\n");
      widgetScript = [
        "function updateBio(vStr) {",
        "  var ext = parseInt(vStr, 10); document.getElementById('solVal').textContent = ext;",
        "  var cell = document.getElementById('cellCircle'); var st = document.getElementById('bioStatus');",
        "  if (ext < 275) { cell.style.width = '94px'; cell.style.height = '94px'; cell.style.background = '#93c5fd'; st.innerHTML = '<strong>Hypotonic Environment:</strong> Net water influx swells cell (turgor/lysis risk).'; }",
        "  else if (ext > 325) { cell.style.width = '54px'; cell.style.height = '54px'; cell.style.background = '#fecaca'; st.innerHTML = '<strong>Hypertonic Environment:</strong> Net water efflux shrinks cell (crenation/plasmolysis).'; }",
        "  else { cell.style.width = '74px'; cell.style.height = '74px'; cell.style.background = '#bbf7d0'; st.innerHTML = '<strong>Isotonic Equilibrium:</strong> Equal water flux in and out; cell volume stable.'; }",
        "}",
        "updateBio(300);"
      ].join("\n");
    } else {
      widgetBody = [
        '<div class="box">',
        '  <label>Concept Prerequisite & Application Scenario Tester</label>',
        '  <p style="font-size:12px;color:#334155;margin:4px 0 8px;"><strong>Unlocked From:</strong> ' + prereqList + '</p>',
        '  <div style="display:flex;gap:6px;flex-wrap:wrap;">',
        '    <button onclick="showStage(1)" style="margin:0;font-size:11px;padding:6px 10px;">1. Check Prerequisites</button>',
        '    <button onclick="showStage(2)" style="margin:0;font-size:11px;padding:6px 10px;background:#059669;">2. Worked Example</button>',
        '    <button onclick="showStage(3)" style="margin:0;font-size:11px;padding:6px 10px;background:#d97706;">3. Common Misconception</button>',
        '  </div>',
        '  <div id="stageBox" style="margin-top:8px;background:#fff;border:1px solid #cbd5e1;border-radius:8px;padding:10px;font-size:12px;color:#1e293b;line-height:1.45;">Click a stage above to inspect worked reasoning for <strong>' + safeTitle + '</strong>.</div>',
        '</div>'
      ].join("\n");
      widgetScript = [
        "function showStage(s) {",
        "  var b = document.getElementById('stageBox');",
        "  if (s===1) b.innerHTML = '<strong>Prerequisite Check:</strong> Before attempting " + safeTitle + ", verify mastery of <em>" + prereqList + "</em>.';",
        "  if (s===2) b.innerHTML = '<strong>Worked Strategy:</strong> Identify given conditions, map to " + safeTitle + " principles, and justify each step at the <em>" + node.bloom + "</em> level.';",
        "  if (s===3) b.innerHTML = '<strong>Watch Out:</strong> Students often skip verifying boundary conditions from <em>" + prereqList + "</em> before applying shortcuts.';",
        "}"
      ].join("\n");
    }

    const openScript = "<" + "script>";
    const closeScript = "<" + "/script>";

    return [
      "<!DOCTYPE html><html lang='en'><head><meta charset='UTF-8' /><title>" + safeTitle + " — Interactive OER Sandbox</title>",
      "<style>body{font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:12px;}.card{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:14px;}.badge{display:inline-block;background:#eef2ff;color:#4338ca;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;}h2{margin:6px 0 4px;font-size:16px;}p{color:#475569;font-size:12.5px;line-height:1.45;margin:4px 0 8px;}.box{background:#f1f5f9;border-radius:8px;padding:11px;margin-top:8px;}label{font-size:12px;font-weight:700;display:block;margin-bottom:5px;}input[type=range]{width:100%;}button{background:#4f46e5;color:#fff;border:none;padding:7px 12px;border-radius:6px;font-weight:600;cursor:pointer;}</style>",
      "</head><body><div class='card'><span class='badge'>" + safeCode + " • Bloom: " + node.bloom + "</span><h2>" + safeTitle + "</h2><p>" + safeDesc + "</p>",
      widgetBody,
      "</div>",
      openScript,
      widgetScript,
      closeScript,
      "</body></html>"
    ].join("\n");
  }

  function buildLocalClassroomResource(activityType, node, meta, prereqs, customNotes, matchedOer) {
    const prereqNames = prereqs.length ? prereqs.map((p) => p.label).join(", ") : "foundational course concepts";
    const noteLine = customNotes.trim() ? "\nInstructor Focus Note: " + customNotes.trim() + "\n" : "";
    const primaryOer = matchedOer?.[0];
    const oerCitationBlock = primaryOer
      ? ["", "---", "**Grounded OER Textbook Excerpt (" + primaryOer.title + " — " + primaryOer.license + "):**", ...(primaryOer.url ? ["**Source URL:** " + primaryOer.url] : []), '> "' + primaryOer.excerpt + '"'].join("\n")
      : "";

    if (activityType === "exit_ticket") {
      return [
        "# 3-Minute Exit Ticket: " + node.label,
        "**Course:** " + meta.code + " (" + meta.title + ") | **Target Bloom Level:** " + node.bloom,
        "**Prerequisite Check:** Links back to *" + prereqNames + "*",
        ...(primaryOer ? ["**Aligned Reading:** " + primaryOer.title + " (" + primaryOer.license + ")"] : []),
        noteLine,
        "### Student Prompt (Project on Screen or Paste in Canvas Quiz)",
        "1. **Conceptual Check (1 pt):** Using the terminology from " + (primaryOer ? "*" + primaryOer.title + "*" : "our reading") + ", explain in 1–2 sentences how **" + node.label + "** builds directly upon *" + prereqNames + "*.",
        "2. **Quick Application (2 pts):** Solve/analyze a standard case of **" + node.label + "**, showing the key intermediate step where errors usually occur.",
        "3. **Confidence & Muddiest Point (1 pt):** Circle one: [ Ready to move on | Need 1 more example | Stuck on prerequisite ] — What part needs clarification next class?",
        "",
        "---",
        "### Instructor Grading & Triage Key",
        "- **Full Credit (3/3):** Correctly verifies prerequisite conditions from *" + prereqNames + "* before executing **" + node.label + "**.",
        "- **Common Misconception:** Students jump straight to formulas without checking assumptions from *" + prereqNames + "*.",
        oerCitationBlock
      ].join("\n");
    }

    if (activityType === "worked_problems") {
      return [
        "# Classroom Problem Set & Answer Key: " + node.label,
        "**Course:** " + meta.code + " (" + meta.title + ") | **Bloom Rigor:** " + node.bloom,
        ...(primaryOer ? ["**Textbook Reference:** " + primaryOer.title + " (" + primaryOer.license + ")"] : []),
        noteLine,
        "### Part A: Guided Warm-Up (Prerequisite Bridge)",
        "**Problem 1:** Before applying **" + node.label + "**, verify the required conditions from *" + prereqNames + "*. Identify which condition would invalidate the standard approach if violated.",
        "- *Solution:* Explicitly check domain/continuity/boundary assumptions from *" + prereqNames + "*.",
        "",
        "### Part B: Core Competency Problem (" + node.bloom + " Level)",
        "**Problem 2:** Apply **" + node.label + "** (" + node.description + ") to a complete multi-step problem. Annotate each step with the rule or principle used.",
        "- *Solution Rubric:* Step 1 (Setup — 2 pts); Step 2 (Execution — 4 pts); Step 3 (Interpretation — 2 pts).",
        "",
        "### Part C: Transfer Challenge",
        "**Problem 3:** Modify one parameter in Problem 2 so that a boundary case occurs. Re-solve and compare the behavior.",
        oerCitationBlock
      ].join("\n");
    }

    if (activityType === "group_activity") {
      return [
        "# 15-Minute Think-Pair-Share Lab: " + node.label,
        "**Course:** " + meta.code + " (" + meta.title + ") | **Format:** Pairs or Groups of 3",
        ...(primaryOer ? ["**OER Reading Anchor:** " + primaryOer.title + " (" + primaryOer.license + ")"] : []),
        noteLine,
        "### 1. Think (3 Minutes — Individual)",
        "Review the core goal of **" + node.label + "**: *" + node.description + "*",
        "### 2. Pair (7 Minutes — Collaborative Whiteboard / Worksheet)",
        "- **Partner A** solves the forward problem using **" + node.label + "**.",
        "- **Partner B** acts as the *Prerequisite Auditor*, verifying every assumption back to *" + prereqNames + "*.",
        "### 3. Share (5 Minutes — Whole-Class Debrief)",
        "Instructor calls on 2–3 pairs to compare approaches and highlight how **" + node.label + "** unlocks later course modules.",
        oerCitationBlock
      ].join("\n");
    }

    return [
      "# Canvas / LMS Quiz Bank (Ready to Import): " + node.label,
      "Course: " + meta.code + " — " + meta.title + " | Bloom: " + node.bloom,
      ...(primaryOer ? ["Source: " + primaryOer.title + " (" + primaryOer.license + ")"] : []),
      noteLine,
      "1. Which prerequisite concept must be verified before applying " + node.label + "?",
      "*a) " + prereqNames + " [Correct — direct prerequisite in IAI graph]",
      "b) Unrelated downstream capstone procedures",
      "c) Skipping domain and boundary verification",
      "",
      '2. Short-Answer Prompt (Manual Grading — 4 pts): Explain in your own words how ' + node.label + ' accomplishes: "' + node.description + '"',
      oerCitationBlock
    ].join("\n");
  }

  function generateLocalAssessment(mode, targetNode, meta, graph, matchedOer, options = {}) {
    const upstream = graph.edges.filter((e) => e.target === targetNode.id).map((e) => graph.nodes.find((n) => n.id === e.source)).filter(Boolean);
    const downstream = graph.edges.filter((e) => e.source === targetNode.id).map((e) => graph.nodes.find((n) => n.id === e.target)).filter(Boolean);
    const prereqName = upstream[0]?.label || "Foundational Principles";
    const nextName = downstream[0]?.label || "Capstone Synthesis";
    const primaryOer = matchedOer?.[0];
    const strategyObj = ASSESSMENT_STRATEGIES.find((s) => s.id === mode) || ASSESSMENT_STRATEGIES[0];
    const questionCount = Math.max(1, Math.min(6, Number(options.questionCount) || 2));
    const focusNote = (options.focusNote || "").trim();

    const baseQuestions = [
      {
        id: "q1_" + Date.now().toString(36),
        stem: (primaryOer ? "Based on your assigned reading (" + primaryOer.title + "), a " : "In " + meta.title + ", a ") +
          "student is solving a problem involving " + targetNode.label + (focusNote ? " (" + focusNote + ")" : "") +
          ". Which step demonstrates genuine mastery at the " + targetNode.bloom + " level?",
        options: [
          { id: "a", text: "Verifying " + prereqName + " conditions first, then applying " + targetNode.label + " to justify the result.", isCorrect: true, diagnosis: "Mastery demonstrated." },
          { id: "b", text: "Skipping " + prereqName + " checks and applying a memorized formula blindly.", isCorrect: false, diagnosis: "Prerequisite gap detected in: " + prereqName, remediateNodeId: upstream[0]?.id || targetNode.id },
          { id: "c", text: "Confusing " + targetNode.label + " with downstream procedures from " + nextName + ".", isCorrect: false, diagnosis: "Scope boundary confusion between current and downstream nodes.", remediateNodeId: targetNode.id },
          { id: "d", text: "Restating the textbook definition without analyzing boundary conditions.", isCorrect: false, diagnosis: "Below target Bloom level (" + targetNode.bloom + ").", remediateNodeId: targetNode.id }
        ]
      },
      {
        id: "q2_" + Date.now().toString(36),
        stem: "Suppose a boundary condition in " + targetNode.label + " fails to hold. What is the most accurate conclusion?",
        options: [
          { id: "a", text: "The standard conclusion cannot be guaranteed until the foundational assumptions of " + prereqName + " are re-evaluated.", isCorrect: true, diagnosis: "Strong analytical reasoning." },
          { id: "b", text: "The result remains identical regardless of domain or prerequisite constraints.", isCorrect: false, diagnosis: "Misconception regarding boundary conditions in " + prereqName + ".", remediateNodeId: upstream[0]?.id || targetNode.id },
          { id: "c", text: "Only computational rounding changes; the conceptual structure is unaffected.", isCorrect: false, diagnosis: "Procedural over-reliance.", remediateNodeId: targetNode.id }
        ]
      },
      {
        id: "q3_" + Date.now().toString(36),
        stem: "When transitioning from " + targetNode.label + " toward " + nextName + ", what key artifact or invariant must be preserved?",
        options: [
          { id: "a", text: "The structural conditions and units established in " + targetNode.label + " that serve as inputs to " + nextName + ".", isCorrect: true, diagnosis: "Transfer readiness verified." },
          { id: "b", text: "Discarding domain constraints once an initial intermediate value is computed.", isCorrect: false, diagnosis: "Incomplete transfer reasoning.", remediateNodeId: targetNode.id }
        ]
      },
      {
        id: "q4_" + Date.now().toString(36),
        stem: "Which peer-critique feedback best corrects a classmate who misapplied " + targetNode.label + "?",
        options: [
          { id: "a", text: '"Re-check whether the prerequisites from ' + prereqName + ' hold at this boundary before applying ' + targetNode.label + '."', isCorrect: true, diagnosis: "Accurate diagnostic peer feedback." },
          { id: "b", text: '"Skip checking ' + prereqName + ' and round the final result to two decimal places."', isCorrect: false, diagnosis: "Superficial procedural fix.", remediateNodeId: upstream[0]?.id || targetNode.id }
        ]
      }
    ];

    const strategySpecificPrompt =
      mode === "oral_viva"
        ? "5-Minute Oral Defense Protocol for " + targetNode.label + ": (1) Walk through a concrete example without notes; (2) Probe: 'What breaks if " + prereqName + " fails?'; (3) Connect result to " + nextName + "."
        : mode === "authentic_lab"
        ? "Applied Lab / Project Milestone: Construct a documented model demonstrating " + targetNode.label + " in " + meta.title + ", verifying assumptions from " + prereqName + " and preparing outputs for " + nextName + "."
        : mode === "worked_problem_set"
        ? "Multi-Step Problem Prompt: Solve a 3-part problem on " + targetNode.label + " — Part A (Verify " + prereqName + " preconditions, 2 pts), Part B (Execute " + targetNode.label + ", 5 pts), Part C (Interpret boundary sensitivity toward " + nextName + ", 3 pts)."
        : "Design an applied scenario in " + meta.title + ' that requires starting from "' + prereqName + '", executing "' + targetNode.label + '", and preparing outputs needed for "' + nextName + '". Explain each transition.';

    return {
      title: strategyObj.shortLabel + ": " + targetNode.label,
      mode,
      strategyLabel: strategyObj.label,
      bloomLevel: targetNode.bloom,
      oerSourceCited: primaryOer ? primaryOer.title + " (" + primaryOer.license + ")" : null,
      oerSourceUrl: primaryOer?.url || null,
      oerExcerptUsed: primaryOer ? primaryOer.excerpt : null,
      panelJustification:
        "Strategy: " + strategyObj.label + " — Aligned to " + meta.code + " (" + meta.title + ') at the "' + targetNode.bloom + '" cognitive level. Connects prerequisite "' + prereqName + '" to downstream outcome "' + nextName + '"' +
        (primaryOer ? " and grounded in adopted OER text: " + primaryOer.title + "." : "."),
      questions: baseQuestions.slice(0, questionCount),
      synthesisPrompt: strategySpecificPrompt,
      rubric: [
        { criterion: "Prerequisite Grounding", exemplary: "Explicitly validates all conditions from " + prereqName + ".", developing: "Mentions " + prereqName + " partially without verification." },
        { criterion: targetNode.bloom + "-Level Execution", exemplary: "Accurately executes " + targetNode.label + " with clear justification.", developing: "Procedural steps contain conceptual gaps." },
        { criterion: "Downstream Transfer Readiness", exemplary: "Connects findings cleanly toward " + nextName + ".", developing: "Treats topic in isolation." }
      ]
    };
  }

  function formatAssessmentAsMarkdown(assessment, meta) {
    if (!assessment) return "";
    const lines = [
      "# " + assessment.title,
      "**Course:** " + meta.code + " (" + meta.title + ") | **Strategy:** " + (assessment.strategyLabel || assessment.mode) + " | **Target Bloom:** " + assessment.bloomLevel,
      ...(assessment.oerSourceCited ? ["**Aligned OER Source:** " + assessment.oerSourceCited + (assessment.oerSourceUrl ? " (" + assessment.oerSourceUrl + ")" : "")] : []),
      "",
      "> " + assessment.panelJustification,
      "",
      "## Diagnostic / Selected-Response Items"
    ];
    (assessment.questions || []).forEach((q, idx) => {
      lines.push("**Q" + (idx + 1) + ".** " + q.stem);
      (q.options || []).forEach((opt) => lines.push("- " + (opt.isCorrect ? "**[CORRECT]** " : "") + opt.id + ") " + opt.text + " *(" + opt.diagnosis + ")*"));
      lines.push("");
    });
    lines.push("## Performance / Synthesis Prompt", assessment.synthesisPrompt || "", "", "## Grading Rubric", "| Criterion | Exemplary | Developing |", "|---|---|---|");
    (assessment.rubric || []).forEach((r) => lines.push("| " + r.criterion + " | " + r.exemplary + " | " + r.developing + " |"));
    return lines.join("\n");
  }

  function computeAuditReport(syllabusText, graph) {
    const lines = syllabusText.split("\n").map((l) => l.trim()).filter(Boolean);
    const weekMappings = lines.map((line, idx) => {
      const lower = line.toLowerCase();
      const matchedNodes = graph.nodes.filter((n) => {
        const tokens = n.label.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 3);
        return tokens.some((tok) => lower.includes(tok));
      });
      return { weekIndex: idx + 1, rawText: line, matchedNodes };
    });

    const firstAppearance = new Map();
    weekMappings.forEach((wm) => {
      wm.matchedNodes.forEach((n) => {
        if (!firstAppearance.has(n.id)) firstAppearance.set(n.id, wm.weekIndex);
      });
    });

    const violations = [];
    graph.edges.forEach((e) => {
      const srcWeek = firstAppearance.get(e.source);
      const tgtWeek = firstAppearance.get(e.target);
      if (srcWeek && tgtWeek && srcWeek > tgtWeek) {
        const srcNode = graph.nodes.find((n) => n.id === e.source);
        const tgtNode = graph.nodes.find((n) => n.id === e.target);
        violations.push({ targetLabel: tgtNode?.label, targetWeek: tgtWeek, prereqLabel: srcNode?.label, prereqWeek: srcWeek });
      }
    });

    const missingNodes = graph.nodes.filter((n) => !firstAppearance.has(n.id));
    const coveragePct = Math.round(((graph.nodes.length - missingNodes.length) / Math.max(1, graph.nodes.length)) * 100);
    return { weekMappings, violations, missingNodes, coveragePct };
  }

  function computeArticulationReport(sourceCode, sourceTitle, targetCode, targetTitle, targetDesc, graph) {
    const exitNodes = graph.nodes.filter((n) => !graph.edges.some((e) => e.source === n.id));
    const targetLower = (targetDesc || "").toLowerCase();
    const alignedConcepts = graph.nodes.filter((n) => {
      const tokens = n.label.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 3);
      return tokens.some((tok) => targetLower.includes(tok));
    });
    const bridgeReadiness = Math.min(100, Math.round(68 + (alignedConcepts.length / Math.max(1, graph.nodes.length)) * 32));
    return {
      sourceCode,
      sourceTitle,
      targetCode,
      targetTitle,
      exitNodes,
      alignedConcepts,
      bridgeReadiness,
      recommendations: [
        "Verify student mastery of capstone exit nodes (" + exitNodes.map((n) => n.label).join(", ") + ") before advancing into " + targetCode + ".",
        "Publish the W3C SKOS JSON-LD export so receiving Illinois transfer institutions can inspect both official IAI outcomes and supporting subconcepts.",
        "Use Stage 4 (Assessments & Studio) to generate a Day-1 readiness diagnostic for " + targetCode + " anchored in these exit outcomes."
      ]
    };
  }

  function assessedPromptHeader(mode) {
    if (mode === "oral_viva") return "Oral Defense / Viva Protocol & Follow-Up Probes";
    if (mode === "authentic_lab") return "Authentic Applied Lab / Project Milestone";
    if (mode === "worked_problem_set") return "Multi-Step Scaffolded Problem Prompt";
    return "Multi-Node Synthesis & Transfer Task";
  }

  global.IAIEngine = {
    HTTPS, GEMINI_BASE_URL, AI_STUDIO_KEY_URL, STORAGE_KEY, NODE_WIDTH,
    GENERATION_STEPS, MODULE_PLAN_STEPS, ASSESSMENT_STRATEGIES, SAMPLE_OER_SOURCES,
    IAI_PRESETS, BLOOM_COLORS, MODULE_PALETTE, EXPORT_METADATA,
    computeAcyclicLayout, parsePressbooksXmlToSources, auditOerCoverageForNode,
    normalizeExternalUrl, buildModularCoursePlan, formatCoursePlanAsMarkdown,
    formatCoursePlanAsSyllabusLines, buildSyllabusFromGraph, inferNextCourseProposal,
    parseDescriptionLocally, generateLocalSubconceptsForNode, generatePressbooksWxrXml,
    generateSkosJsonLd, generateMermaid, generateAgentSkillMd, generateCanvasImsccManifest,
    generateXapiManifest, generateOerCourseBundleHtml, buildConceptSpecificSimHtml,
    buildLocalClassroomResource, generateLocalAssessment, formatAssessmentAsMarkdown,
    computeAuditReport, computeArticulationReport, assessedPromptHeader
  };
})(window);
