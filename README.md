# MyCvMaker

MyCvMaker is a frontend CV builder. Create and duplicate drafts, edit with live preview, choose from 17 templates, review formatting, and export the finished CV. The browser stores your drafts, profile photos, and job descriptions locally.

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
The build includes `third-party-licenses.md` for the app bundle and `docx-third-party-licenses.md` for the DOCX worker. Update the worker notices when its dependencies change.

- **Offline and install.** The build emits `sw.js`, a service worker generated from `src/sw.js` by the plugin in `vite.config.ts`. It caches every built file, so the app and resume import keep working offline. `public/manifest.webmanifest` and its icons let browsers install the app. A new deployment takes over once every open tab of the old version is closed. The service worker is not registered under `npm run dev`.
- **Security.** `index.html` sets a Content Security Policy that allows only the app's own files, plus `Referrer-Policy: no-referrer`, using `<meta>` tags. Amplify Gen 3 cannot send custom response headers for a static site, so the app refuses to render inside another page's frame instead of relying on `frame-ancestors`. Amplify adds `nosniff` and HSTS itself.

Run the production build through the Chromium browser tests with these commands.

```sh
npx playwright install chromium
npm run test:e2e
```

## Manage drafts and backups

- **My CVs** lets you start blank, open a fictional example with or without a photo, rename, duplicate, and import existing backups, including those from when the app was called ResumeKit. Duplicated drafts can be edited independently.
- The editor shows when changes are saved in IndexedDB. When another tab saves a newer revision, reload the saved draft or keep your current changes as a copy.
- Download a JSON backup from **Export**. Use **Import backup** on another browser, browser profile, or site address. Importing creates a new draft. JSON backups can contain personal information. Check **Include job description in JSON backup** to carry over the pasted text.
- MyCvMaker reads v1 backups from the original prototype. If both apps use the same origin, the first run automatically imports the prototype's saved draft once. If the prototype runs on a different port or site, use **File → Export JSON backup** in the prototype and import that file from **My CVs**.

## Import an existing resume

- In **My CVs**, choose **Import resume** and select a text-based PDF or a DOCX up to 10 MB. PDFs can have up to 40 pages. DOCX files can expand to up to 50 MB. PDF.js and Mammoth read the file in the browser. The source file is never sent to a server.
- Review the detected contact details, summary, experience, education, skills, projects, and certifications. Expand **Extracted text** to check the source, make corrections, then choose **Create CV draft**. Cancel to discard the import. Use **Import backup** to restore a saved MyCvMaker draft from JSON.
- Common English section headings work best. Confirm the order and placement of text from multi-column PDFs. Blank fields can be filled in manually. Scanned PDFs need a selectable text layer, so use a text-enabled PDF or DOCX if the scan has no text.

## Tailor and export

- In the **Content** panel, use **Add field** in Personal details, any section, or an individual entry to add short text, long text, or a web link. Use the minus button beside a field to remove it from the editor and CV. The **Add field** dialog can restore removed fields and their previous values. JSON backups retain those values for restoration. To discard a removed custom field and free a slot, choose **Delete saved field** beside it.
- Every section has a **Section heading** field. Rename a built-in heading, for example **Experience** to **Work History** or into another language. Clear the field to restore the default.
- In **Content → Personal details**, add or replace an optional JPEG, PNG, or WebP photo. Drag the photo or use the **Zoom** and crop sliders to frame it, then choose a circle or rounded square and a small, medium, or large size. **Show photo on CV** controls the preview and PDF. JSON backups include the saved photo, and TXT exports contain the CV text.
- **Design** has two views: **Templates** previews every template with your own CV, and **Style settings** holds the font, paper size, spacing, and accent color. The accent also tints each template's bands, sidebars, and rules. In **Design**, Horizon uses a tinted header, Ledger aligns dates to the right of entries, and Studio highlights serif headings. All templates use the same saved CV content.
- **Design → Template layout** filters the gallery by column count. Harbor Slate, Silver Grove, Marigold, and Evergreen group selected sections in a side column. Porcelain, Blue Crest, Soft Quartz, and Jade Line offer distinct one-column layouts. Section order within each column follows the editor. Your profile photo setting controls whether it appears in the live CV and PDF.
- Use the **Tailor** panel to copy a draft for a specific job. Paste a job description, add suggested terms one at a time or with **Add all**, or enter your own. Remove a term with its × chip. The comparison shows how many terms your visible sections contain.
- Undo and redo with Ctrl+Z and Ctrl+Shift+Z or Ctrl+Y (⌘Z and ⌘Shift+Z on a Mac). Removing a field, entry, or custom section shows a message with an **Undo** button.
- Use **Review** to find formatting and content issues, such as fewer than three skills or an end date before its start date. The plain-text preview reflects the visible content in reading order. The checks use local rules that help with review before applying.
- Use **Export → Download PDF** to download the preview’s layout, colors, and photo on A4 or Letter. The PDF includes selectable text and clickable web links. If the CV is longer than one page, dashed lines mark the breaks and the export dialog shows the page count. The download includes every page. TXT, JSON, and DOCX are also available. DOCX uses a single-column, text-only layout with your font, accent color, margins, and paper size.

## Project structure

- `src/domain/` owns the résumé model, backup migration, formatting findings, and job comparison.
- `src/storage/` implements the local draft library and file import and export.
- `src/features/` contains the workspace, editor panels, and draft library. `src/render/` contains the shared screen and print CV renderer.
- `dist/` holds the original static prototype and its shared v1 rules. To run the prototype on Windows, use `py -3 -m http.server 8000 --bind 127.0.0.1 --directory dist`.

## Library artwork

The built-in ImageGen tool created `src/assets/library-hero.jpg` from this prompt.

> Product-mockup asset for the right half of ResumeKit's desktop library banner, wide horizontal crop. A tactile photorealistic studio still life of a crisp white professional resume page with small abstract indigo lines and a second colored sheet, hovering at slight opposing angles above a cobalt-blue desk. Folded translucent ice-blue acrylic layered behind them. Saturated ultramarine and navy backdrop with cobalt gradients and subtle grain, sharp softbox lighting, modern professional productivity brand. The main white page and shapes fill the frame with enough padding to crop horizontally. No readable text, no logos, no people, no UI, no borders, no call-to-action. This image is for in-app decoration, the interface text is implemented separately.

The built-in ImageGen tool created `src/assets/template-portrait.jpg` for the template gallery from this prompt.

> Square professional headshot for an original fictional résumé template preview. Person is an approachable 32-year-old woman with warm medium-brown skin, dark shoulder-length softly curled hair, a crisp ivory shirt and a charcoal blazer, centered and looking directly at the camera. Head and shoulders crop with clear margin around the head for a circular crop, plain muted blue-gray studio backdrop, subtle editorial light and realistic modern photography. No text, graphics, or logos.
