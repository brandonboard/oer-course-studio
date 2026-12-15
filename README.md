# OER Course Studio

A browser-based studio for building courses around Open Educational Resources (OER): map course outcomes, plan modules, align OER, build assessments, check IAI transfer alignment, and publish a remixed course reader.

**Live site:** https://brandonboard.github.io/oer-course-studio/

## Pages

- **Course Studio** (`index.html`): course map, module plan, OER library and coverage audit, assessments, IAI transfer alignment, and LMS exports (Canvas Common Cartridge, QTI, HTML, syllabus).
- **Remix & Publish** (`remix.html`): curate readings per module from the course's OER library and imported EPUB or Word files, make light edits, check license compatibility, and export an EPUB (for Pressbooks or e-readers), a GitHub Pages website, attributions, and a remix plan.

## How data is stored

Everything stays in the user's browser; there is no server.

- Courses: `localStorage` (`iai_projects_index_v1`, `iai_project_data_<id>`), written only by the Course Studio.
- Course readers: `localStorage` (`iai_remix_v1_<id>`), written only by Remix & Publish, so both pages can be open at once.
- Imported books and edited text: IndexedDB (`iai_oer_content_v1`). Use **Backup Reader** / **Restore from Backup** on the Remix & Publish page to move a reader to another computer.

The storage keys keep their original `iai_` prefix so existing saved courses continue to load.

## Code layout

- `assets/curriculum-engine.js`: outcome parsing and the concept graph.
- `assets/oer-coverage.js`: the outcome coverage check, book-grounded quiz questions, and simulation suggestions. Runs in the browser; no book text is sent anywhere.
- `assets/studio-store.js`, `assets/studio-shell.js`: Course Studio state and shared header/navigation.
- `assets/oer-remix-core.js`: license parsing, compatibility checks, attributions, reader storage (shared by both pages).
- `assets/oer-remix-publish.js`: EPUB/Word import, editing support, EPUB and website builders, backups (Remix & Publish only).

AI features use a Google Gemini API key entered by the user and stored only in their browser.

License guidance in the app is general information based on Creative Commons license terms, not legal advice.

## Bundled data

- `assets/openstax/*.json`: section-level data (numbers, titles, links, learning objectives, key terms, glossary, headings, short excerpts, word and equation counts) for six OpenStax books, built from OpenStax's source repositories (`github.com/openstax/osbooks-*`) by `tools/build_openstax_catalog.py`. Content © OpenStax, Rice University, CC BY-NC-SA 4.0; each file carries its attribution. To add a book, clone its repository (sparse checkout of `collections/` and `modules/*/index.cnxml`), run the script, and add the slug to `BUNDLED_OPENSTAX` in `assets/oer-coverage.js`.
- `assets/simulations/phet.json`: published PhET simulations with the words in their interfaces, built by `tools/build_phet_catalog.py` and limited to the sims in PhET's public metadata (`tools/phet_live_sims.txt`). PhET simulations are by PhET Interactive Simulations, University of Colorado Boulder, CC BY 4.0.

## How the coverage check works

For each course outcome, the check looks for the outcome's distinctive words in every section of the attached books: section titles, learning objectives, key terms, headings and teaching text (exercises excluded). Words that are rare across the books count more. It reports the book, section and link, the words that matched and a passage, and labels the result Strong match, Partial match or No match found. It matches words, not meaning, so results are a starting point for faculty to confirm. For links without bundled data, only the chapter titles typed in can be compared.

Time-on-task estimates use reading and writing rates from the Rice University / Wake Forest Course Workload Estimator (cat.wfu.edu/resources/workload/estimationdetails); quiz, discussion, equation and lab times are this app's assumptions and are labeled in the interface.

