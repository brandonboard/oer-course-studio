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

- `assets/curriculum-engine.js`: outcome parsing, concept graph, OER coverage audit.
- `assets/studio-store.js`, `assets/studio-shell.js`: Course Studio state and shared header/navigation.
- `assets/oer-remix-core.js`: license parsing, compatibility checks, attributions, reader storage (shared by both pages).
- `assets/oer-remix-publish.js`: EPUB/Word import, editing support, EPUB and website builders, backups (Remix & Publish only).

AI features use a Google Gemini API key entered by the user and stored only in their browser.

License guidance in the app is general information based on Creative Commons license terms, not legal advice.
