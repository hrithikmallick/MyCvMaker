# ResumeKit

ResumeKit is a frontend CV builder. Create and duplicate drafts, edit with live preview, choose from nine templates, review formatting, and export the finished CV. The browser stores your drafts, profile photos, and job descriptions locally.

## Run locally

Use Node.js 24 or newer. From the project folder in PowerShell or a terminal, run the following commands.

```sh
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. Use a stable site address and browser profile to reopen your saved drafts.

## Build and verify

```sh
npm test
npm run build
npm run preview
```

Deploy the contents of `build/` to a static host. The app uses hash navigation, so editor links can be opened or reloaded without server rewrites. Serve the build over HTTP or HTTPS.

Run the production build through the Chromium browser tests with these commands.

```sh
npx playwright install chromium
npm run test:e2e
```

## Manage drafts and backups

- **My CVs** lets you start blank, open a fictional example, rename, duplicate, and import existing ResumeKit backups. Duplicated drafts can be edited independently.
- The editor shows when changes are saved in IndexedDB. When another tab saves a newer revision, reload the saved draft or keep your current changes as a copy.
- Download a JSON backup from **Export**. Use **Import backup** on another browser, browser profile, or site address. Importing creates a new draft. JSON backups can contain personal information. Check **Include job description in JSON backup** to carry over the pasted text.
- ResumeKit reads v1 backups from the original prototype. If both apps use the same origin, the first run automatically imports the prototype's saved draft once. If the prototype runs on a different port or site, use **File → Export JSON backup** in the prototype and import that file from **My CVs**.

## Tailor and export

- In the **Content** panel, use **Add field** in Personal details, any section, or an individual entry to add short text, long text, or a web link. Use the minus button beside a field to remove it from the editor and CV. The **Add field** dialog can restore removed fields and their previous values. JSON backups retain those values for restoration. To discard a removed custom field and free a slot, choose **Delete saved field** beside it.
- In **Content → Personal details**, add or replace an optional JPEG, PNG, or WebP photo. Adjust the crop and choose a circle or rounded square. **Show photo on CV** controls the preview and PDF. JSON backups include the saved photo, and TXT exports contain the CV text.
- In **Design**, Horizon uses a tinted header, Ledger aligns dates to the right of entries, and Studio highlights serif headings. All templates use the same saved CV content.
- Use the **Tailor** panel to copy a draft for a specific job. Paste a job description, select suggested terms or enter your own terms, and review which visible sections contain them.
- Use **Review** to find formatting and content issues. The plain-text preview reflects the visible content in reading order. The checks use local rules that help with review before applying.
- Use **Export → Save as PDF** to open the browser print dialog. Select **Save as PDF**, confirm A4 or Letter, turn off browser-added headers and footers if shown, and review every page. Print layout can vary by browser. TXT and JSON are downloadable directly from the export dialog.

## Project structure

- `src/domain/` owns the résumé model, backup migration, formatting findings, and job comparison.
- `src/storage/` implements the local draft library and file import and export.
- `src/features/` contains the workspace, editor panels, and draft library. `src/render/` contains the shared screen and print CV renderer.
- `dist/` holds the original static prototype and its shared v1 rules. To run the prototype on Windows, use `py -3 -m http.server 8000 --bind 127.0.0.1 --directory dist`.

## Library artwork

The built-in ImageGen tool created `src/assets/library-hero.jpg` from this prompt.

> Product-mockup asset for the right half of ResumeKit's desktop library banner, wide horizontal crop. A tactile photorealistic studio still life of a crisp white professional resume page with small abstract indigo lines and a second colored sheet, hovering at slight opposing angles above a cobalt-blue desk. Folded translucent ice-blue acrylic layered behind them. Saturated ultramarine and navy backdrop with cobalt gradients and subtle grain, sharp softbox lighting, modern professional productivity brand. The main white page and shapes fill the frame with enough padding to crop horizontally. No readable text, no logos, no people, no UI, no borders, no call-to-action. This image is for in-app decoration, the interface text is implemented separately.
