# OER Course Studio

A browser-based studio for building courses around Open Educational Resources (OER): map course outcomes, plan modules, align OER, build assessments, check IAI transfer alignment, and publish a remixed course reader.

**Live site:** https://brandonboard.github.io/oer-course-studio/

## Pages

- **Course Studio** (`index.html`): course map, module plan, OER library and coverage audit, assessments, IAI transfer alignment, and LMS exports (Canvas Common Cartridge, QTI, HTML, syllabus).
  - The Canvas cartridge turns project milestones, applied cases and written assignments into gradable assignments (Common Cartridge 1.3 assignment resources, which Canvas's importer reads with their points and, if a first day of class is set, due dates). Discussion prompts become discussion topics. Assignments import unpublished. Other LMSs that don't support the assignment extension still get the project and module pages.
  - Each module's readings are on their own **Module N Readings** page. Exporting the cartridge asks **where students read**: the original sources; the course's Pressbooks book (the app reads the public book's chapter list and links each reading to its chapter; the Pressbooks export gives chapters predictable addresses such as `/chapter/m04-intro-to-modeling/`); the reader website (links to each reading's section, `module-04.html#r-…`); inside Canvas (reading text and images copied onto the readings pages, with attribution, after bringing in any assigned OpenStax sections; readings the app has no text for are listed as a warning and stay as links); or decide later. The choice is saved with the course. A **readings update** cartridge holds only the readings pages with the same identifiers, so importing it into a course already in Canvas replaces those pages and nothing else (Canvas matches imported items by identifier). Plain Common Cartridge HTML imports as Canvas pages when the institution has Canvas's Common Cartridge page conversion turned on, and as HTML files otherwise; the readings update replaces either.
- **Remix & Publish** (`remix.html`): curate readings per module from the course's OER library and imported EPUB or Word files, make light edits, check license compatibility, and export an EPUB (for Pressbooks or e-readers), a GitHub Pages website, attributions, and a remix plan.

## How data is stored

Everything stays in the user's browser; there is no server.

- Courses: `localStorage` (`iai_projects_index_v1`, `iai_project_data_<id>`), written only by the Course Studio.
- Course readers: `localStorage` (`iai_remix_v1_<id>`), written only by Remix & Publish, so both pages can be open at once.
- Imported books and edited text: IndexedDB (`iai_oer_content_v1`). Use **Backup Reader** / **Restore from Backup** on the Remix & Publish page to move a reader to another computer.

The storage keys keep their original `iai_` prefix so existing saved courses continue to load.

## Code layout

- `assets/curriculum-engine.js`: outcome parsing and the concept graph.
- `assets/oer-ingest.js`: adding a resource by link or file. Recognizes OpenStax links, reads Pressbooks books through their public REST API, and parses uploaded PDF (sections from bookmarks), EPUB and Word files. Imported text is stored in IndexedDB in the same format Remix & Publish uses.
- `assets/course-extras.js`: multi-week projects (milestones, rubric) and course materials: link types, places to look, and draft generators (slides as .pptx via PptxGenJS loaded on demand, lecture notes, study guides, flashcards; practice problems and answer keys with AI). Drafts are built from the reading's section titles, objectives, headings and glossary; AI prompts include only those, never book text.
- `assets/slide-design.js`: designed slide decks. A course slide style (presets, colors, fonts, a description, or colors and fonts read from a PowerPoint the instructor uploads), eleven slide layouts the AI chooses from (title, section, bullets, two columns, process, key term, quote, big number, comparison, question, summary), a no-AI deck built from the book's section data, PPTX rendering with PptxGenJS and an in-app HTML preview. Text colors are checked for WCAG contrast against their backgrounds.
- `assets/oer-coverage.js`: the outcome coverage check, book-grounded quiz questions, and simulation suggestions. Runs in the browser; no book text is sent anywhere.
- `assets/studio-store.js`, `assets/studio-shell.js`: Course Studio state and shared header/navigation.
- `assets/oer-remix-core.js`: license parsing, compatibility checks, attributions, reader storage (shared by both pages).
- `assets/oer-remix-publish.js`: EPUB/Word import, editing support, EPUB and website builders, backups (Remix & Publish only). Also builds the Pressbooks import file (WordPress WXR): one part per module and one chapter per reading, each with its own `pb_section_license` and `pb_section_author`, plus glossary terms. Pressbooks reads those on import (see `inc/modules/import/wordpress/class-wxr.php` in the Pressbooks source).
- `assets/openstax-content.js`: brings OpenStax section text into the reader. It fetches the CNXML source from OpenStax's public GitHub repositories (`raw.githubusercontent.com/openstax/osbooks-*`; each book's repository is recorded as `repo` in `assets/openstax/*.json`) and converts it to HTML, keeping figures, tables, math (MathML) and worked examples and leaving out end-of-section exercises and solutions. Every Remix & Publish export (EPUB, Pressbooks, website) first brings in any assigned OpenStax section that isn't in the browser yet, so readings aren't left as links when the include button wasn't used. Readings are matched to book sections by number ("2.1") or, failing that, by section title.
- `assets/a11y-cleanup.js`: accessibility cleanup applied to reading text in every Remix & Publish export (the stored text isn't changed). It turns bold-only lines that act as headings into real headings, starts headings at the right level for the destination (h2 in a Pressbooks chapter, h3 under the module and reading headings in the EPUB and website) without skipped levels, turns typed bullets and numbers into lists, adds table header cells and scope, changes underlines to emphasis, and removes empty paragraphs and inline font/color styling. Images without useful alt text, vague link text and tables without headers are listed after the export for a person to fix.

AI features are optional and use the user's own API key for the provider they choose (Google Gemini, Claude, OpenAI or OpenRouter; see `assets/ai-providers.js`). The key is stored only in their browser and sent only to that provider. Gemini has a free tier; the others are pay-as-you-go and billed separately from ChatGPT or Claude.ai subscriptions. OpenAI may refuse requests made directly from web pages; the settings dialog's Test key button shows whether it works, and OpenRouter can reach OpenAI models when it doesn't.

What AI prompts contain: course code, title and description; outcomes and module titles; the syllabus text when a syllabus is imported with AI on (first 9,000 characters); instructor notes; and, for assigned readings, the book and section titles, headings, learning objectives and key terms. Prompts never include the body text of OER books. The OER coverage check is local term matching against section data and doesn't call AI. The optional **Review with AI** on the OER Library tab sends the outcomes and each book's table of contents (section titles, learning objectives, headings and key terms), never body text, and asks the AI to judge coverage by meaning. Each resource is reviewed separately (two at a time, outcomes in batches of 10); rate limits are retried after the wait the provider asks for, and replies cut off for length are retried in smaller batches. Reading changes from either check are suggestions: module readings change only when the instructor applies them.

Long AI jobs show a checklist of steps (building one module: reading sections, writing assessments, then each chosen material) with time elapsed on the current step. Any AI request with no reply within 2 minutes is tried once more and then reported, so nothing waits forever; a **Cancel** button stops the job and leaves the course as it was. While a job runs, the browser tab's title and icon show progress (for example "⏳ 40% · OER Course Studio") and change to a check mark when it finishes, so instructors can work in another tab. An optional **Notify me when it's done** sends a browser notification if the tab is in the background.

License guidance in the app is general information based on Creative Commons license terms, not legal advice.

## Bundled data

- `assets/openstax/*.json`: section-level data (numbers, titles, links, learning objectives, key terms, glossary, headings, short excerpts, word and equation counts) for all 70 English OpenStax books, built from OpenStax's source repositories (`github.com/openstax/osbooks-*`) by `tools/build_openstax_catalog.py`; `index.json` lists them. A book's file is loaded only when a course uses it. Content © OpenStax, Rice University, under each book's license (CC BY-NC-SA 4.0 for most; CC BY 4.0 for a few); each file carries its attribution. To add or refresh books, clone the repository (sparse checkout of `collections/` and `modules/*/index.cnxml`), run the script, then `python3 tools/build_openstax_catalog.py --index assets/openstax`.
- `assets/simulations/phet.json`: published PhET simulations with the words in their interfaces, built by `tools/build_phet_catalog.py` and limited to the sims in PhET's public metadata (`tools/phet_live_sims.txt`). PhET simulations are by PhET Interactive Simulations, University of Colorado Boulder, CC BY 4.0.

## How the coverage check works

For each course outcome, the check looks for the outcome's distinctive words in every section of the attached books: section titles, learning objectives, key terms, headings and teaching text (exercises excluded). Words that are rare across the books count more. It reports the book, section and link, the words that matched and a passage, and labels the result Strong match, Partial match or No match found. It matches words, not meaning, so results are a starting point for faculty to confirm. A browser app can only read other sites that allow it: OpenStax books work from bundled data and Pressbooks books through their API; for anything else (LibreTexts, publisher sites, LMS or Drive files) the app asks for the book as a PDF, EPUB or Word file. Resources added with chapter titles only get a weak, title-only check.

Time-on-task estimates use reading and writing rates from the Rice University / Wake Forest Course Workload Estimator (cat.wfu.edu/resources/workload/estimationdetails); quiz, discussion, equation and lab times are this app's assumptions and are labeled in the interface.


## Releasing changes

Local scripts are loaded with a version tag (`assets/…js?v=YYYY-MM-DD`, currently 2026-12-26, in `index.html` and `remix.html`). Bump it whenever an asset changes, so browsers don't combine a new page with old cached scripts (GitHub Pages lets browsers cache files for about 10 minutes).
