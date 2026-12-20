# Jot — Product & Technical Requirements

The entry point for understanding what Jot is. It consolidates the ADRs, the design system and the decisions made since v1, and points to the companion documents for detail. Kept current with the shipped app (last brought up to date 2026-12-07). Where Jot started somewhere else, the history is in the ADRs' amendments and `docs/todo.md`.

## 1. Product overview

Jot is a personal, minimal markdown/writing editor, built by and for one person (a backend engineer) to replace stackedit.io as a daily-driver browser tab. It runs at jot.software. It needs to feel fast to open and quiet to live inside for hours. The owner writes in English and Farsi, so Farsi is first-class throughout.

## 2. Goals

- **Real editor power:** VSCode-style keybindings, a command palette and customisable shortcuts, spell-checking and fast, light performance (ADR-002, ADR-005, ADR-010 amendments).
- **A restrained shell:** no formatting toolbar, ever. Controls appear where they're needed and stay quiet otherwise.
- **Two real themes**, light and dark, with identical shapes, differing only in colour (ADR-006).
- **Farsi as naturally as English:** direction by paragraph, Farsi typography, Persian digits, right-to-left PDFs.
- **Zero backend**, fully usable offline once loaded.

## 3. Non-goals

These are explicit decisions, not gaps:

- **No AI.** The AI suite (style review, AI mode and its chat, document translation) was built in Phases 5–17 and removed on 2026-11-15 because nobody used it. Its code is parked on the `parked/ai` branch.
- **No accounts, sync, collaboration or multi-device workspace** (ADR-003, ADR-004).
- **No encryption** or "secure note" affordance.
- **No nested folders.** Six colour tags cover organisation (ADR-007).
- **No custom VSCode theme import** (ADR-006).
- **No mobile or responsive layout** (ADR-011).

## 4. Tech stack

Full reasoning lives in the ADRs; this is the summary.

| Layer | Choice | ADR |
|---|---|---|
| Framework | Vite + React + TypeScript, zustand for state | ADR-005 |
| Components | shadcn/ui (Radix), Tailwind v4 | ADR-005 |
| Editor | CodeMirror 6 + `@replit/codemirror-vscode-keymap` | ADR-002 |
| Storage | IndexedDB via Dexie | ADR-003 |
| Rendering | marked, KaTeX, Mermaid; Paged.js for PDF pagination | — |
| Spell-check | Hunspell compiled to WebAssembly, in a worker | open decision #30 |
| Network | Only Google Cloud Translation (the user's own key), Cloudflare Web Analytics, Jot's own files, and the `https` images a document links to | ADR-004 + amendments |
| Hosting | Static site on Cloudflare, with a service worker for offline use | — |
| Backend | None | ADR-003, ADR-004 |

## 5. Data model

IndexedDB tables (`src/lib/db.ts`):

- **documents:**
  - `id`, `title`, `content` (raw markdown);
  - `color`: one of 6 fixed slots, or none; assigning replaces (ADR-007);
  - `pinned`, `createdAt`, `updatedAt`;
  - `dir`: auto / ltr / rtl;
  - `autoTitle`: the title follows the first line until renamed;
  - `spellLatin`, `spellArabic`: this document's spell-check languages, or `off`.
- **settings** (one record):
  - theme, animations, the rendered view in the editor's colours (on unless turned off), minimap, and image previews in the editor (on unless turned off);
  - how Cmd/Ctrl+Shift+V opens the rendered view (the render control's half last clicked), and centred tables;
  - spell-check on/off, your words (`spellIgnore`), the Latin-script default language;
  - translation key and default languages, recent languages;
  - keyboard shortcuts;
  - PDF options (`src/lib/pdfOptions.ts`);
  - comfy-mode text size;
  - first-run and storage-warning flags.
- **workspace:** the pane layout, tabs, sidebar state, sort and filter.
- **annotations:** highlights, underlines and notes, anchored to document text.
- **comparisons:** the two sides of each open diff.
- **images:** images pasted or dropped into a document — `id` (the start of the image's SHA-256), `type`, the image itself, `createdAt`. The markdown refers to one as `![alt](img:<id>)`. Unused ones are cleared once a session.

Backups (`.zip`) hold documents with their tags, pins and dates, and the stored images they use (`images/`); never keys or settings. Language packs live in Cache Storage, outside IndexedDB and outside backups.

## 6. Feature set

A summary only; `CLAUDE.md` maps each feature to its code, and the welcome guide (`src/lib/welcome.ts`) is the user-facing tour.

| Area | What it covers |
|---|---|
| Shell | Sidebar (search, sort, colour filter, hide), tabs (double-click to close), up to 3 × 2 panes with drag and resize, the command palette, comfy mode with its text size, the status bar |
| Writing | Continuous autosave (ADR-008), list continuation (including Persian-digit lists), formatting with Prettier, wrapping a selection in backticks or «guillemets», `\newpage`, `\center` and `\blank` (offered when a line starts with a backslash, and listed in the guide), images pasted or dropped in (a web image keeps its address; anything else is stored in the browser, up to 10 MB), with a small preview under the line; sections fold by their headings (arrows on hover, ⌘K ⌘0 / ⌘J / ⌘K 1–3) |
| Rendering | Live rendered view with scroll sync, and the place kept between it and the editor; GFM, KaTeX math, Mermaid diagrams, highlighted code, web images (`https`) and images pasted or dropped in (kept in IndexedDB, `img:` references, carried by the backup); Farsi direction by block |
| Export | Markdown, plain text, PDF. The PDF card covers page, margins, font, size, look (jot: the editor's colours; monochrome; classic), justify, line spacing, page-number position, annotations, custom CSS, and showing page breaks in the editor and rendered view before printing. A workspace `.zip` backup and import |
| Annotations | Highlights, underlines and notes beside the text, each living as long as its text (undo restores both); shown in the rendered view, and made there too (a rendered selection is mapped back to its source); optional in PDF and Markdown export |
| Spelling | Suggestions in English, built in. Packs for Farsi, Arabic, French, Spanish, German and Dutch. Your words. Per-document language switches |
| Translate | A selection, through Google Cloud Translation with the user's key, with default and per-translation languages |
| Compare | A diff of two documents or pasted text, both sides editable |
| Settings | Editor, languages, appearance, keyboard shortcuts, translation, storage and backup, about |

## 7. Decisions recorded here

- **Plain-text export** is the document exactly as written, markdown included, saved as `.txt` (owner, open decision #10).
- **The minimum window width** follows the layout: 1000 / 760 / 640 px (ADR-011 amendment).
- Later decisions are banked in `docs/open-decisions.md` and `docs/todo.md`.

## 8. Non-functional requirements

- **Offline:** fully usable once the page has loaded once (service worker).
- **Browsers:** no dependency on Chromium-only APIs (ADR-003). Support is in `docs/browser-support.md`.
- **Performance:** "light", measured in `docs/performance.md`. Jot is lighter than stackedit like for like.

## 9. Companion documents

- **ADRs** (`jot-adrs.md`): architecture and rejected alternatives, with amendments as decisions changed.
- **Tickets** (`jot-tickets.md`): the original phased build plan with acceptance criteria (Phases 0–6). Every phase and round since is planned in `docs/todo.md`.
- **Design system, final round** (`docs/design/`): every token, both themes, the floating-panel shell.
- **`docs/todo.md`:** the roadmap and every round since v1. **`docs/open-decisions.md`:** decisions, with the owner's rulings.
- **AI Style Review interaction spec:** historical. The feature was removed on 2026-11-15.
