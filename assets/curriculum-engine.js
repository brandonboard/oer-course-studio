(function (global) {
  const HTTPS = "https:" + "//";
  const STORAGE_KEY = "iai_oer_studio_workspace_v8";
  const NODE_WIDTH = 212;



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
        title: "OpenStax Calculus Volume 1",
        author: "Gilbert Strang & Edwin Herman (OpenStax)",
        license: "CC BY-NC-SA 4.0",
        url: HTTPS + "openstax.org/details/books/calculus-volume-1",
        catalogSlug: "calculus-volume-1",
        chapters: "Ch. 1 Functions and Graphs; Ch. 2 Limits; Ch. 3 Derivatives; Ch. 4 Applications of Derivatives; Ch. 5 Integration; Ch. 6 Applications of Integration"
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



  // Coverage results come from the evidence-based check in assets/oer-coverage.js
  // (stored per outcome in aiAuditMap with version 2). Older stored results and
  // outcomes not yet checked show as "Not checked yet" rather than a guess.
  function auditOerCoverageForNode(node, oerSources, aiAuditMap = {}) {
    if (!node || !oerSources?.length) {
      return { status: "uncovered", label: "No OER Yet", rationale: "No OER has been attached to this course yet.", matches: [] };
    }
    const checked = aiAuditMap?.[node.id];
    if (checked && checked.version === 2) return checked;
    return {
      status: "unchecked",
      label: "Not checked yet",
      rationale: "Coverage for this outcome hasn't been checked against the current OER yet.",
      matches: []
    };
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





  global.IAIEngine = {
    HTTPS, STORAGE_KEY, NODE_WIDTH,
    ASSESSMENT_STRATEGIES, SAMPLE_OER_SOURCES,
    IAI_PRESETS, BLOOM_COLORS, MODULE_PALETTE, computeAcyclicLayout, auditOerCoverageForNode,
    buildModularCoursePlan, formatCoursePlanAsSyllabusLines, buildSyllabusFromGraph, inferNextCourseProposal,
    parseDescriptionLocally, generateLocalSubconceptsForNode, generateLocalAssessment
  };
})(window);
