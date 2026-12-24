# ResumeKit Frontend Implementation Plan

**Goal** — Help a job seeker create a CV, keep separate versions for different applications, and export a readable document entirely in the browser.

**Architecture** — Build the application shell and editor in React and TypeScript. Keep the document model, validation, text output, and review rules in plain modules. Use one semantic résumé renderer for on-screen preview and browser printing, with a versioned storage adapter for local drafts.

**Tech stack** — React, TypeScript, Vite, CSS, IndexedDB, Vitest, and Playwright. Use native forms, dialogs, print CSS, and browser file downloads where they fit the workflow. Use the existing Node test suite as the migration baseline.

**Product proposal** — The target is a general-purpose CV maker for students, early-career applicants, and experienced professionals. Start with an English interface and support Unicode CV content. Build the core editor and export loop first, then add tailoring and richer editing. The milestone order, audience, and stack are proposed defaults.

**Implementation notes** — The React app now implements the draft library, editor, design tools, review, exports, and job tailoring. Its domain tests extend the prototype's `node:test` suite, which also runs the TypeScript fixtures. Playwright verifies the production build. Firefox and Safari print checks remain part of release verification.

## 1. What the prototype already does

| Area | Current behavior | What to build on it |
| --- | --- | --- |
| Editor | Direct DOM updates from `dist/app.js`, with content, templates, style, and ATS tabs. Sections can be hidden and reordered. | Break the editor into focused React components. Keep the existing fields and interactions as the parity target. |
| Documents | `dist/core.mjs` defines a version 1 document with eight built-in sections and validation. | Preserve its data and behavior through migration. Introduce stable IDs for drafts, sections, and entries. |
| Templates | Classic, Modern, Editorial, Compact, Executive, and Minimal are six single-column layouts. | Keep the six designs and use real rendered CV thumbnails in the template picker. |
| Storage | One draft lives under `resumekit-draft-v1` in `localStorage`. Importing or starting a new draft replaces the active draft after confirmation. | Introduce a local draft library. Import a backup as a new draft so an existing CV stays intact. |
| Preview and export | The app renders a continuous HTML preview, warns on overflow, and opens the browser print dialog. JSON backup and plain-text preview already exist. | Support A4 and Letter, polish print breaks, and add a downloadable `.txt` file plus a clear print review step. |
| Review | Current checks cover things such as contact details, typography, completeness, and URLs. Some layout checks are fixed passes because the six templates share the same structure. | Report actionable, document-specific findings. Add job-description comparison after the core flow is stable. |

The existing seven domain tests passed under Node. Three files are the main references for implementation. [Document rules](../../../dist/core.mjs), [editor and export](../../../dist/app.js), [existing tests](../../../tests/core.test.mjs).

## 2. Product experience

| Screen | What the user can do |
| --- | --- |
| **My CVs** | Start blank, open a clearly labeled example, import a ResumeKit backup, and open, rename, duplicate, or delete a draft. Show title, template, and last edit time. |
| **Editor** | Edit personal details and résumé sections, manage entries, reorder or hide sections, and see changes in a live preview. Keep draft name, save status, undo and redo, and export easy to reach. |
| **Design** | Choose from the six templates, adjust font, accent, margins, line spacing, and paper size. Review a template before applying it and reset styling explicitly. |
| **Review** | See each issue, why it was flagged, and a direct link to the relevant field or setting. View the CV text in document order. |
| **Export** | Review paper size and overflow, then open the browser print dialog to save a PDF. Download TXT or a JSON backup from the same flow. |
| **Tailor to a job** | Duplicate a CV for a role, paste the job description, and compare role requirements with the text in that copy. Each draft can have its own target role. |

On desktop, keep the editing pane beside a persistent preview. On mobile, use full-width **Edit** and **Preview** views with a visible switch. Keep typing focus and scroll position when moving between views. Provide keyboard buttons for reordering even when drag and drop is available.

**Primary journey** — My CVs → create or import → edit → pick a template → review → save as PDF.

**Advanced journey** — My CVs → duplicate a master CV → paste a job description → review missing or matched terms → revise the copy → export.

## 3. Data, architecture, and compatibility

- **Source and output.** Put the Vite entry in root `index.html` and the application in `src/`. Set Vite output to `build/` so it stays separate from the prototype in `dist/`. Use hash navigation for the library and editor so opening or reloading a draft link works on ordinary static hosting and in subdirectories.
- **Document data.** A stored `ResumeDocument` has `schemaVersion`, `id`, `name`, `createdAt`, `updatedAt`, `revision`, `personal`, `sections`, `appearance`, and optional `targetJob`. Sections and entries get stable IDs. Keep ordered sections and a visibility flag. Preserve free-form dates from older records. Store entry bullets as an ordered list. Appearance stores the template, paper size, and style overrides. The target job stays in draft data and is excluded from printed CVs and TXT files.
- **Boundaries.** `src/domain/` owns document types, v1 migration, normalization, readable text, and review rules. `src/storage/` owns IndexedDB transactions and backup files. `src/features/` owns library, editor, review, and export UI. `src/render/` owns the CV renderer and print styles. Keep open panels, zoom level, selection, and undo history separate from the saved résumé.
- **Editing and saving.** Start with a React reducer and context for the active draft. Preview updates from in-memory edits. Debounce autosave, finish pending writes on in-app draft switches, and show saved status only after a successful write. Keep unsaved work editable and exportable if storage fails. Compare revisions inside the IndexedDB write transaction so a stale tab offers reload or **Save as copy** instead of overwriting a newer draft.
- **Migration.** On the same origin, look for `resumekit-draft-v1` and import it once. Commit the draft and migration marker in one transaction. Keep the original stored data available. When the new app runs on another port or domain, use the prototype’s **Export JSON backup** and import that file in the new app. Accept v1 backup files and export v2 files. Validate structure before any write and give a clear error for unsupported versions.
- **Local data.** Keep CV content, job descriptions, and settings browser-side. Bundle application assets and use system or locally bundled fonts. Treat imports and job descriptions as plain data and allow only HTTP or HTTPS for résumé web links. Explain that drafts are tied to the current browser profile and site address, and make backup export easy to find.

## 4. Build sequence

### Milestone 1 — React foundation and migration

- [ ] Add the Vite entry, TypeScript configuration, package scripts (`npm run dev`, `npm run build`, `npm test`, `npm run test:e2e`), and the library/editor shell. Document Windows setup and how to serve the production `build/` output.
- [ ] Move the reusable rules from `dist/core.mjs` into `src/domain/` incrementally. Port the existing tests for default content, template changes, input validation, text output, review rules, and URL handling.
- [ ] Implement `migrateV1(input: unknown): ResumeDocument` and `parseBackup(input: unknown): ResumeDocument`. Fixtures should exercise all eight sections, styles, hidden content, multiline bullets, Unicode, and a newer unsupported backup version.
- [ ] Connect one blank or migrated draft to the shell and a minimal preview. Keep prototype use and new app development independently runnable.

**Exit check** — The new build opens a v1 fixture and shows the same visible content, section order, chosen template, and paper size. The browser can load a production build from a static server.

### Milestone 2 — Local draft library and autosave

- [ ] Implement the storage adapter in `src/storage/` with list, read, create, update with expected revision, and delete operations. Keep import and migration writes atomic.
- [ ] Build **My CVs** and support blank drafts, sample drafts, rename, duplicate, delete with confirmation, and v1/v2 backup import. Duplicating copies document content and appearance into a new draft with its own ID.
- [ ] Add save states, first-run migration, recovery from failed writes, and stale-tab conflict handling. Opening a bad backup leaves the library intact.

**Exit check** — Two drafts persist independently across reloads. Copying and editing one preserves the other. Imported documents get fresh IDs. Reloading after migration does not create duplicates. A failed save or conflicting write is visible and gives the user a recovery action.

### Milestone 3 — Full editor and template studio

- [ ] Build forms for personal details, summary, experience, education, skills, projects, certifications, languages, and additional information. Support visible labels, grouped fields, add/remove, hide/show, section and entry reorder, and navigation from review findings.
- [ ] Add bounded per-draft undo and redo for content and layout. Group a burst of typing into one undo step and treat structural edits as individual steps. Use stable keys so the active input keeps focus when entries move.
- [ ] Implement `ResumeDocumentView` under `src/render/`. Render the same document through all six template definitions and drive the template gallery with the shared renderer and sample data.
- [ ] Add desktop and mobile split views, zoom controls, template preview, independent style overrides, and A4/Letter settings. Switching templates preserves content, hidden sections, and paper size. Applying a template’s default styles is an explicit action.

**Exit check** — A user can build a CV from scratch on desktop and mobile. Keyboard reordering and undo work. Switching templates never changes the text or section order.

### Milestone 4 — Export quality and actionable review

- [ ] Centralize print styles for page size, margins, wrapping, and page breaks. Keep a short heading with its next entry when practical and allow entries longer than a page to split so content stays printable.
- [ ] Build the export dialog for browser PDF, TXT, and JSON. Use clear paper-size labels and distinguish the continuous editor preview from final page boundaries in the browser print preview. Export TXT from visible content in the same order as the rendered CV.
- [ ] Replace fixed-pass layout rows with findings tied to actual issues, such as missing contact information, incomplete visible entries, unreadable accent colors, or invalid links. Show the rule and its source field. Describe these as formatting and content checks.
- [ ] Check one-page and multipage fixtures at A4 and Letter. Verify that generated PDF text can be selected, links are clickable, and core content is present in reading order. Check Chrome/Edge and Firefox on desktop and exercise the print dialog on Safari during release verification.

**Exit check** — A user can save a selectable-text PDF and download TXT and JSON. Long entries and URLs do not clip, hidden sections stay out of CV output, and only résumé content appears in print.

### Milestone 5 — Advanced editing and job tailoring

- [ ] Add custom sections for awards, volunteering, publications, and other user-named sections using the existing section and entry interactions. Add entry duplication and keyboard-accessible bullet editing.
- [ ] Add a **Tailor to a job** action that creates a copy and accepts a role title and pasted description. Keep the master CV untouched by subsequent edits to the copy.
- [ ] Let the user choose or edit relevant terms from the pasted description, then group the terms into matches and terms to review. Compare against visible CV text, show the section where a term matched, and handle terms such as `C++`, `C#`, and `.NET` without partial-word matches.
- [ ] Add local writing prompts for missing outcomes, long bullets, and overly dense sections. Offer a suggestion beside the original entry and let the user decide what to write.

**Exit check** — A job-specific copy can be edited and exported independently. Hidden entries do not count as matches. PDF, TXT, and JSON omit the pasted description by default. Only JSON offers an explicit **Include job description** option for a complete backup.

### Milestone 6 — Release verification and static deployment

- [ ] Add end-to-end coverage for create → edit → reload → export, v1 import, duplication, undo, mobile preview switching, and job tailoring. Keep PDF verification with long and multilingual example fixtures.
- [ ] Check keyboard navigation, visible focus, dialog focus return, form errors, screen-reader save announcements, mobile layout at 320 px, and zoomed desktop layout. Verify touch targets, readable contrast, and wrapping for long content.
- [ ] Verify the production build under a subpath and test reload from a draft URL. Confirm that saving, review, and export send no CV or job-description content in network requests. Document local storage, backup, print, restore, and migration workflows in `README.md`.

**Exit check** — A user on desktop or mobile can complete the primary journey without an account. Backups restore into a second browser profile. The static build passes its smoke checks and the behavior matches the documented workflows.

## 5. Regression cases to verify before release

| Case | Expected behavior | Milestone |
| --- | --- | --- |
| The prototype is on another port or hostname | JSON import preserves the old draft’s settings and text. The library also remains usable if no legacy draft is found on the current origin. | 1–2 |
| Storage is unavailable, full, or edited in a second tab | The editor exposes the save problem and offers export or conflict recovery. An older revision cannot overwrite a newer one. | 2 |
| One entry is taller than a printed page | Bullets and text continue onto following pages without clipping or losing content. | 4 |
| User enters CJK text, accented names, or long URLs | Preview, PDF, TXT, and backup preserve text for the tested scripts and wrap within the résumé. Include right-to-left fixtures before offering a dedicated RTL layout. | 4, 6 |
| A job term occurs only in a hidden section or as part of a different term | Review treats it as unmatched. The job description remains private draft data and is omitted from the CV itself. | 5 |

## 6. Release order

**First usable release** — Milestones 1–4 plus their verification tasks from milestone 6. This delivers a multi-draft editor, six templates, v1 compatibility, and usable exports.

**Advanced frontend release** — Milestone 5 plus final release verification. This delivers the job-specific workflow and richer section editing on top of a dependable CV builder.

**Follow-on frontend work** — Add DOCX after testing that its output preserves editable text and structure in Word and LibreOffice. Add import from arbitrary PDF or DOCX as an assisted review flow after testing representative files. Add a cover-letter workspace once the CV workflow is proven. Each can ship independently.
