# Jot — roadmap and to-do

Decisions still open live in `open-decisions.md`.

## Roadmap (agreed with the owner)

Done: Phases 0–10 (v1.0.0 plus polish, editor power, render & export, first impressions), Phase 12 (AI providers), Phase 13 (Layout 2.0).

| Phase | Contents |
|---|---|
| 12: AI providers ✓ | OpenAI and Anthropic alongside OpenRouter and Google; provider dropdown; model picker suggesting from the provider's model list; per-provider fallback chain; new hosts in `public/_headers` connect-src |
| 13: Layout 2.0 ✓ | Tab drag part B: top/bottom splits, up to a 2×3 grid, resizable dividers; the status bar stays global |
| Diff / Farsi / PDF options ✓ | Shipped in PR #4 (2026-10-08) |

### Phased plan for the next round (agreed with the owner, 2026-10-14)

Phase 14 runs as two parallel tracks — building the quick items while the design round runs in Claude Design. Phases 15–17 build what the design round settles, in order, each its own PR. Items are detailed under "Next round" below.

| Phase | Contents | Needs |
|---|---|---|
| **14a: Bugs and quick wins** ✓ (built 2026-10-14, branch `phase-14a`) | PDF filename; Farsi in the review view (then a look at the Farsi flag counts); sidebar collapse with Cmd+B (button placed provisionally — design may move it); double-click empty space → new document; bulk import (multi-file and folder pickers, entry placed provisionally); diff overview ruler; auto-title for new documents; writing suggestions (done). Owner: Cloudflare's challenge setting | Nothing |
| **14b: Design round** ✓ (accepted 2026-10-19 — `docs/design/round-4/`, rulings below) | One round on the app's shape: shell layout (sidebar collapse, where every control lives); Settings modal; motion spec; AI mode — entry and its animation, chat area, AI notes vs personal notes, the results screen with its review / diff switch, the translation flow; the right-click menu on selected text; highlights, underline and notes in the editor; the PDF options "annotations" row and the markdown export choice; **command palette and the shortcut editor** (owner, 2026-10-14: in this round — the palette lets some controls drop their buttons and gives AI mode's actions a home) | A brief (I write it) |
| **15: Shell** ✓ (built 2026-10-19, branch `phase-15`) | Settings modal (AI provider moves in; theme, motion, editor, storage and backup, about); motion as designed, off in Settings and under reduced motion; the controls moved to their designed places; **command palette** (every action registered as a command; later phases add theirs); **shortcut editor** in Settings (remaps checked live against the vscode keymap and browser shortcuts — `scripts/keymap-collisions.mjs`'s logic) | 14b |
| **16: Annotations and writing help** ✓ (built 2026-10-20, branch `phase-16`) (normal mode, no AI; research done 2026-10-20 — `docs/research/phase-16-2026-10.md`; owner: Google Translate for selections, and a bundled dictionary for auto-fix — the browser's spellchecker can't be read by a page, and Chrome's on-device proofreader is Chrome-only and multi-GB) | Annotations stored beside the document (new table, re-anchored as text changes), shown in the editor and rendered view; the right-click menu (highlight, underline, translate, note); translate a selection via Google Translate (own key, kept in Settings; new `connect-src` host); annotation exports (zip always, PDF row, markdown choice); auto-fix spelling, off by default, English first | 14b; small research: dictionary (licence, size), Google Translate from the browser (key restrictions, CORS, pricing) |
| **17: AI mode** ✓ (built 2026-10-20, branch `phase-17`; prompts tested against a stubbed provider only — live tuning with a real key still open) | The mode and its transition; chat with local per-document history (deleted with the document, kept through undo; in the zip — lean yes); AI notes queued and sent Claude Design style, personal notes by switch; a proposals prompt (edits anchored like review flags) and one results screen for every run, the style review folded in, with the review / diff switch (as decided / all accepted); full translation to a new side-by-side document | 14b, 16 (notes); prompt work: proposals and translation (Farsi ↔ English), token budgets for document + history |
| **Later** | ~~Telemetry~~ done 2026-11-16 (Cloudflare Web Analytics, polish round 3); premium tier (own big decision — needs a backend; its AI premise went with the AI suite on 2026-11-15); Jot's own autocomplete | — |

## Round 8: folding, annotating from the rendered view, keys, images, spelling (owner, 2026-12-19 – 20; branch `round-8`)

- **Key check page (dev only):** `/?specimen=keys` lists every default shortcut, app and editor, and ticks each one the browser delivers to the page, with a copyable report. For finding the keys Firefox and Safari keep (the owner saw ⌘⇧I fail in Firefox).
- **Firefox keys (owner's report, Firefox 162 on a Mac):** 81 of 93 default keys reach the page. ⇧⌘I does arrive, so its failure is after the key (being looked into). The one key Firefox keeps is ⇧⌘P (private window): it's now browser-owned in Firefox, so the shortcut editor flags it there, and the palette keeps ⌘K. The other misses are macOS's (⌃Space, ⌃↑ / ⌃↓, likely ⌥⌘↑ / ⌥⌘↓) or keys a MacBook has no key for (Home / End, forward Delete), each with a working alternative.
- **Sections fold in the editor.** Headings only (lang-markdown's parser would also fold paragraphs, code and tables). An arrow in the margin left of the heading text (in the line's own padding, so nothing moves) shows on hover and stays while folded. ⌘K ⌘0 folds all, ⌘K ⌘J unfolds all, and ⌘K then 1–3 folds that heading level: ⌘K still opens the palette at once, and the very next key closes it and folds. The digit works with or without ⌘, since browsers keep ⌘1–⌘9 for tabs. Palette: fold all / unfold all / fold level 1–3. Folds live with the open editor, gone on reload, separate from the rendered view's (owner).
- **Sections fold in the rendered view too**, on their own (owner): the same arrow at a heading's start (the right, in a right-to-left heading) and "…" after a folded one; the same commands and ⌘K chords act on the rendered view when it's the focused pane's tab. A fold is kept by the heading's level, text and occurrence (`lib/renderFolds.ts`), so typing elsewhere doesn't move it; a folded section's blocks aren't rendered, so scroll sync passes over them.
- **Annotating from the rendered view** (owner): select rendered text and right-click it, or press ⌘⇧H / ⌘⇧U / ⌥⌘M / ⌥⌘T — the same menu and keys as the editor (copy only, no cut or paste); click a note there to read it. The selection is mapped back to the source block by block: the source's text-showing characters (no markup, link targets, maths or macros) are lined up against the rendered text (`lib/renderedSelection.ts`, unit-tested); maths, diagrams and missing images' alt text can't be annotated there. Nothing is mapped while the rendered view is behind the text (it re-renders 120 ms after typing).
- **The palette hands focus back** to the focused pane's editor when it closes. Esc used to leave focus on the page, so typing went nowhere.

### Images: paste, drop and preview (owner, 2026-12-20)

- **Paste an image, or drop an image file on the editor**, and it goes into the text where the cursor is (or where it's dropped). Copied from a web page, it keeps its address: `![alt](https://…)`, nothing stored. Anything else (a screenshot, an image from Preview or Finder) is kept in the browser, in a new `images` table, and the text gets a short reference: `![alt](img:<id>)`, the id the start of the image's SHA-256, so the same image pasted twice is stored once. A paste that carries text as well (spreadsheet cells, a word processor's passage) pastes the text, as before.
- **Shown** in the rendered view and the PDF; one not in this browser's storage is the dashed placeholder, saying so. **Dimmed** in the editor, as the macros are.
- **Backup** carries them: `images/<id>.<ext>` in the .zip, restored with the documents. **Markdown export** keeps the reference as it is (owner: link only).
- **Up to 10 MB** an image; larger ones aren't added, with a notice. **Clean-up:** once a session, 20 s after Jot opens, images no document refers to go — only ones stored before the session began, so undo within a session always gets its image back.
- **Previews in the editor** (owner, the same day, reversing the first call): a small preview, at most 160px tall, under each line with an image in it, stored or web, side by side when a line has several, on the right in a right-to-left line. The reference above it is unchanged; the cursor goes round the preview, and copy, search and counts don't see it; a click on it puts the cursor at the end of its line. A missing or broken image shows nothing there. Settings → editor → "image previews", on by default. Scroll sync checked with previews in a long document. Once merged with `round-8`, check an image on a folded section's last line stays hidden.
- Dropping several .md files already made one document each (owner checked: it works).

### Spelling run-in (owner, 2026-12-19, "آب بندی": English false alarms, and misses like "immedietly"; branch `spelling-run-in`)

Measured first, then changed, every change checked against the numbers (`src/lib/spelling-fixtures/eval-report.md`): the 499 real misspellings of `en-typos.tsv`, 3,000 seeded keyboard slips of common words, and every word of the repo's English docs as a false-alarm test.

- **Long typos reached:** Hunspell's own suggestions for English too, after Jot's candidates (the packs had them already). "immedietly", "proffesional", "maintainance" are now found; "accidently" and "incidently" get the right word (they got "anciently", "indigently"). Two-slip typos found: 79% → 81%.
- **"fix" never guesses wrong on real misspellings** (4 before: abnd, abd, frim, persue): a fix isn't sure when a commoner word is as near (a band of the ~250 commonest words breaks SCOWL's top-level ties: "the" beats "ten", "and" beats "bad"). Sure fixes on real typos: 66% → 64%.
- **False alarms in correct prose:** about 176 → 51 marks (82 → 24 distinct words, now almost all product names and abbreviations), and "fix" changes none (13 before: minimap → minimal, debounce → denounce, txt → text, pdf → PDF…). The dictionary gains the endings of words it knows from SCOWL's larger lists (durations, dialogs, workspaces — the rest of those lists also accepted real typos, so not taken) and modern words written out (`scripts/en-extra.txt`); lower-case acronyms and vowel-less abbreviations are left alone; a capital alone onto a rare name (dir → Dir) and a known word behind a prefix are never sure.
- **Words no longer split:** a curly apostrophe or an accent ended an English word, so "doesn’t" was checked as "doesn" and "café" as "caf".
- **The gate** (`gate.test.ts`, every `pnpm test`, ~15 s) holds these numbers, in place of matching nspell's old answers; nspell is gone.
- **Spelling hammer (2026-12-20, branch `spelling-hammer`):** thousands of generated misspellings (phonetic, vowel, long, short, first-letter, capitalised) and correct technical, casual and source-comment prose thrown at it. Fixed: one vowel for another is now the nearest wrong letter (vowel and spelling-rule typos: top-1 83% → 87%, sure-wrong 32 → 7); words with an apostrophe are checked (does'nt, freind's) and contractions rank as their word (theres → there's, not threes); "fix" no longer changes regular forms of known verbs (formatter) or 130 developer words and acronyms now in `en-extra.txt` (deps, avif, json); a $ no longer hides the rest of its line and $$ blocks aren't checked; NFD accents and soft hyphens stay inside a word; capitalised words after task boxes, nested markers and opening quotes or emphasis are checked; an edit during a check no longer loses its marks; a long document's marks no longer freeze the page (5 s → 31 ms); runs of letters longer than any word are left alone. Left for the owner's decision: dev words one slip from a common word (util/until, mixin/mixing), "definatly" surely "defiantly" (one swap away), and the worker's speed on documents with thousands of unknown words (about 12 ms each).

## Round 7: features (owner, 2026-12-09; branch `round-7`)

- **The sidebar toggle sits before the wordmark**, laid out exactly as it starts the first pane's tab strip while the sidebar is hidden, so toggle and wordmark stay on the same pixels when it hides or comes back.
- **Render in two halves, and its setting gone.** The eye became one control split in two: render in a tab (beside the document's own) or render beside (a pane of its own, where split would put one; with no room, a tab in the neighbouring pane). A document has one rendered view. "Tab" means it shares a pane with its document; anywhere else is "beside", a pane it was dragged to included. The lit half closes it (on the rendered tab itself, the document's tab takes its place, as before). The other half moves it: into the document's pane, or out to its own. Cmd/Ctrl+Shift+V closes it, or opens it the way the control was last clicked; that memory starts from the old "rendered view" setting, now removed. The palette has "render in a tab" and "render beside" as well, for keys of your own. Narrow panes' ⋯ menu has both.
- **`\blank`**, alone on a line: one empty line of space, the text's own line height, in the rendered view and the PDF; several stack. Dimmed in the editor like the others (all three now line by line, so a macro right under a paragraph's text is dimmed too, as the renderer already treated it).
- **Where the macros are listed:** the guide card (sidebar "?") has them, one line each, and a backslash at the start of a line opens a small list of them, narrowed as you type (Enter or Tab takes one, Esc closes; `\center` comes with its space). Nothing pops up anywhere else. One list, `lib/macros.ts`, feeds both.
- **Colours.** The looks did reach the print (checked in the print frame: classic's light headings and italic second level came through), but "jot" had no colour beyond links and code, so on prose it matched monochrome but for `#25292F` against black. Now jot is the editor's colours on paper: headings red, links blue, inline code green, quotes grey; bold, italic and code blocks stay ink (owner). Monochrome and classic are unchanged. The rendered view takes the editor's colours too, in either theme, unless settings → appearance → "colours in the rendered view" turns them off (on by default, owner).

## Round 6: bugs and features (owner, 2026-12-06 – 07; branch `round-6`; docs brought up to date 2026-12-07: CLAUDE.md, README, PRD, ADR-004 amendment 3 (web images), the welcome guide)

- **Fix: dragging a file in also pasted it into the open document.** CodeMirror reads files dropped on an editor and inserts them. Document and comparison editors now decline file drops, leaving them to the import.
- **Notes live as long as their text.** All of a note's text deleted (deleted, typed over or cut) removes the note in the same step; part of it deleted shrinks it. Undo brings the text and note back together, and the same now holds for highlights and underlines, which an undone deletion used to lose. Notes already orphaned by the old rule are left alone.
- **Double-click a tab to close it**, any tab.
- **Images from the web:**
  - https and `data:` images show and print; export waits up to 15 s for each one.
  - Local paths, http, and images that fail to load show as a dashed alt-text placeholder.
  - Fetched with no referrer, and never stored in Jot.
- **Page breaks:**
  - Off unless turned on, from the PDF card or the palette.
  - Laid out exactly as the PDF will be (shared `layOutPages`), recomputed once typing pauses, and live with the card's unsaved choices.
  - Shown as a hairline with "page N" in the editor (no text moves) and in the rendered view.
  - Measured in a visible Brave: about 0.2 s for the 11-page benchmark, 4 s on the very first run while Mermaid, KaTeX and Paged.js load.
  - It can't see margins or scale changed in the browser's print dialog.
  - After testing (owner, 2026-12-07): the lines clear the moment the text changes and come back, recomputed, once typing pauses. The rendered view keeps them alive too, so they show while its editor tab isn't on screen, and they're kept a few seconds after the last view closes, so switching tabs doesn't blank them.
- **Keeping your place:** the editor and the rendered view each remember the line at their top, and the other opens there. Closing a rendered tab half-way down leaves the document half-way down, and the other way round.
- **`\center` centres images:** images in the rendered view are inline, as in the PDF (Tailwind's base had made them blocks), so a `\center` line centres one and two on a line sit side by side.

## Round 5: feedback (owner, 2026-11-27 – 28; branch `round-5`; docs brought fully up to date 2026-11-28: PRD rewritten to the current app, ADR-004/009/010/011 status and amendments, the AI spec and the tickets marked historical / done, browser support)

- **Un-render.** In tab mode, the eye on a rendered tab gives way to the document's own tab, reopened in place if it was closed. It used to close like any tab, handing focus to its right-hand neighbour. Split mode is unchanged.
- **« or » wraps a selection** as «text», as the backtick does.
- **Status bar:** the spell-check icon comes first, its typo count beside it, then direction and notes. Direction is now an icon (owner, 2026-11-28): a pilcrow pointing the way the cursor's line reads, quiet when automatic and ink when forced, with the details in its tooltip and menu.
- **Your words:** the ignored-word list is editable in settings → editor, one word per line, pasted in bulk.
- **`\center`** at the start of a line centres it (a paragraph or a heading) in the rendered view and the PDF. The "centre top-level headings" setting is removed (owner's call).
- **PDF justify** switch: paragraphs and list items, any look, either direction, Latin text hyphenated.
- **Comfy mode text size:** − / + beside "leave", 16.5–23 px, remembered. The column widens with the text.
- **Docs refreshed:** the welcome guide, guide card, README and CLAUDE.md. Existing workspaces keep their own copy of the welcome document; deleting it and choosing "?" → open the welcome document brings the new one.
- **Settings text** rewritten shorter, as approved by the owner from a before/after list (the spelling line keeps the "fix" sentence).
- **Print: table columns no longer squeezed mid-word** (اطلاعا|ت in the owner's PDF). Cells use `overflow-wrap: break-word`, so columns are sized by whole words; only links and code in a cell may break anywhere, so a long URL still fits the page. Checked on the owner's table at A4 width in sans, serif and mono: before, اطلاعات, مرسوله ×2 and مقصد were split; after, nothing is. The same rule applies in the rendered view.
- **PDF page numbers placement** (owner, 2026-11-28): off, or one of six margin spots: top or bottom, left, centre or right, on physical sides. Picked on a small page in the card.
- **PDF line spacing:** compact / regular / relaxed, at 0.9× / 1× / 1.15× of line height and block gaps.
- **PDF card:** choices never wrap, and the card is 16 px wider ("+ notes" had broken onto two lines).
- **Minimum window width follows the layout:** 1000 px for the full shell, 760 with the sidebar hidden, 640 in comfy mode. The notice covers a still-mounted app, and ⌘B works from behind it (ADR-011 amendment).
- **Print: uneven word gaps in Farsi (the owner's second report).**
  - Cause: Vazirmatn covers Arabic script only, so the spaces in Farsi text came from the PDF's Latin font. The reporter's PDF was set in mono, where a Source Code Pro space is 0.60 em, against Vazirmatn's ~0.25. Tight joins inside words and wide gaps between them looked uneven.
  - Fix: a space-only Vazirmatn face ("Vazirmatn Spaces", `index.css`), first in the PDF's right-to-left font stack. Farsi word gaps are now 0.29 em in every PDF font, and English text keeps its own spacing.
  - The editor, mono by design, is unchanged.

## Stage 1: languages (owner's staged plan, 2026-11-21; shipped in PR #11)

The owner's rule for this stage: Jot must behave and feel exactly as it does now. The tag `snapshot-2026-11-21` is the state to go back to.

- **Spell engine: Hunspell-WASM in a worker** (#30). The English gate passed as an exact match: all 499 fixture cases give the same fixes, in the same order, with the same sure status.
  - How: Jot generates the candidates the way nspell did (`lib/candidates.ts`), and Hunspell only looks words up.
  - Hunspell's own extra suggestions would fix 4 known-wrong English cases, but would change the right-click lists on 144 cases. So they're off for English (#31).
- **Language packs: Farsi, Arabic, French, Spanish, German, Dutch** (Hebrew dropped, #28).
  - Served from `/packs/` and added or removed in settings → languages, which shows each pack's size and licence.
  - Kept in Cache Storage, not in the offline copy or the backup.
  - Each licence ships beside its pack, and settings → about lists them.
- **Which language checks a word:**
  - Latin words: a default set in settings, which a document can override from the status bar's spell-check icon. The icon appears only once a pack is installed; a language code shows beside it only when the document isn't on English / Farsi (owner, 2026-11-21: calm in the bar, everything in the menu). Its menu works as switches (owner): the tick means "checked here"; clicking the ticked language turns that alphabet off for this document (stored as `'off'`), and clicking a language turns it on in that language.
  - Farsi and Arabic words: Farsi unless the document picks Arabic.
  - English words on right-to-left lines are still skipped, as before.
- **Ranking for packs:**
  - each language's keyboard for neighbouring keys;
  - a wrong accent counts as a small slip;
  - Hunspell's own suggestions are added after Jot's candidates;
  - no all-caps guesses;
  - no frequency lists yet (English only).
- **Translate:**
  - settings → translation sets from (detect), into (Farsi), and the language for text already in it (English). These defaults reproduce the old behaviour.
  - The popover can change both ends, from Google's full list, with recent languages first.
  - If Google reports the text is already in the target language, the popover switches to the other language.
- **Security policy:** `script-src` gains `'wasm-unsafe-eval'`. It allows compiling WebAssembly only.
- **Known limits, for the vibe-test:**
  - The Farsi dictionary (Lilak) is formal Persian. Colloquial forms are marked (میخوام → میخوارم). Farsi fixes are never sure, so "fix all" skips them (#32).
  - The Arabic ranking doesn't treat ه and ة as a near slip.
  - German doesn't treat ss and ß as a near slip.
  - With one Latin language per document, English words in a French document are marked.

## Small fix: numbered lists written with Persian digits (friend's feedback, 2026-11-21; shipped in PR #10)

`۱. … ۲. …` at the start of lines isn't a list. Markdown only treats ASCII digits (`1.`) as list numbers, so the rendered view, and the PDF, join the lines into one run-on paragraph. The friend read it as "something's wrong with new lines".

Fix: treat Persian (`۰–۹`) and Arabic-Indic (`٠–٩`) digits followed by `.` or `)` at the start of a line as list numbers.
- **Renderer** (`src/lib/render.ts`): map the marker's digits to ASCII before parsing. They're the same length, so line positions and scroll sync are unaffected. The start number is kept, and right-to-left lists already count in Persian digits.
- **Editor:** the marker is coloured like `1.`, and Enter continues the list in the same digits (`۳.` → `۴.`), using the same list continuation as `1.`. Built as `pnpm patch` files for `@lezer/markdown` and `@codemirror/lang-markdown` (`patches/`).
- **The document text is never changed.** Markdown export keeps it as written, so other markdown apps still won't see a list. That's expected.
- **Tests:** unit-test the marker mapping. Then re-export `farsi-benchmark.md`.

## Memory and responsiveness (investigation 2026-11-21; items 1–5 shipped in PR #11; new baseline in `docs/performance.md`)

Report: `docs/research/memory-2026-11.md` on branch `perf-investigation` (commit 66b1e02, off `main` at 57f60dd, not pushed). Read it with `git show perf-investigation:docs/research/memory-2026-11.md`. To get it onto main: cherry-pick 66b1e02 onto a docs branch and open a PR when the owner wants it. Never push `perf-investigation` itself.

Headline: like for like, Jot is lighter than stackedit (69 vs 110 MB with 50 documents; 51 vs 76 MB empty). The owner's 143 MB was `pnpm dev`. The 104 MB was a reading taken right after load (it settles ~30 MB lower over 30 s), plus the leak below. Typing is already smooth: no long tasks in 5 minutes at 200 documents. Items in the report's ranked order:

1. **Editor leak: build first, alone, on its own branch and PR.** It is the only item that makes a long session grow without limit.
   - Saving: ~1.7 MB tab + ~4 MB GPU per document opened. After 160 opens: 341 → 103 MB. Risk: none.
   - Cause: `@replit/codemirror-minimap` 0.5.2 adds window `mouseup` / `mousemove` listeners with `.bind()` and removes the unbound functions, so every editor ever opened is retained. It leaks with the minimap off too, because `src/editor/Editor.tsx:64` starts it on (`?? true`) until settings load.
   - Fix: `pnpm patch @replit/codemirror-minimap`: bind the three handlers once in `create()`, and add and remove those same functions. Also, `Editor.tsx` shouldn't create the minimap before the setting is known. Consider reporting the bug upstream.
   - Verify by hand on the production build (`pnpm build` + `jot-preview`): open ~40 documents and close their tabs, force a GC, then check that DOM nodes and JS heap in DevTools come back to near the start. As shipped they grow ~240 nodes per document opened.
2. **Mermaid / KaTeX stay loaded after any render or PDF.**
   - Saving: +14 to +60 MB.
   - Fix, in two small parts, built together (risk: none):
     - Bound the SVG cache in `src/lib/diagrams.ts`; it never evicts today.
     - Give the print frame in `src/lib/export.ts` a fallback removal. Today it goes only on `afterprint`, and costs +27 MB if that never fires.
   - Bigger part: draw Mermaid in a disposable iframe (open decision #29).
3. **Spell-check frequency map** (`src/lib/spelling.ts` `levels`, a `Map` of 63k words).
   - Saving: 3.5 MB → ~0.5 MB. Risk: none, same suggestions in the same order.
   - Fix: store it compactly (sorted strings + binary search, or a `Uint8Array`). Unit-test the lookup.
4. **Sidebar re-renders on every autosave.**
   - Saving: ~35–47 KB heap per row, and ~0.6 s of main thread per minute of typing at 200 documents. Risk: none.
   - Cause: a Radix context menu and 5 store subscriptions per row; rows aren't memoised; the whole list is re-read and re-rendered after every autosave; `setCursor` on every keystroke runs every row's selectors.
   - Fix, in `src/components/shell/Sidebar.tsx`, `DocumentMenu.tsx`, `src/state/hooks.ts`, `src/state/workspace.ts` and `Editor.tsx`:
     - one shared context menu for the list;
     - `memo(FileRow)`;
     - the cursor in its own small store.
   - Only after that, consider a metadata-only document table. It needs a Dexie version bump, and search must keep reading live text.
5. **Bundle: lang-html in the main chunk.**
   - Saving: −139 KB minified / −56 KB gzip of initial JS. Memory and load time are within noise. Risk: none found.
   - Cause: `@codemirror/lang-markdown` imports `@codemirror/lang-html` statically.
   - Fix: a resolver stub in `vite.config.ts` (the report's appendix). Fences still highlight.

Later / optional:
- Redraw the minimap on idle. It's ~17% of main-thread time while typing; headroom, not jank.
- Dedupe Mermaid's KaTeX 0.16 (`pnpm.overrides`).
- Prune `src/state/annotations.ts` `byDoc`: it keeps an entry for every document ever opened (the small residual per-open growth).

Not to do:
- drop the bundled fonts;
- drop the minimap or turn it off by default;
- virtualise the sidebar;
- disable the service worker;
- take text out of the list without moving search to on-demand reads.

How to build it:
- Item 1 first, on its own PR.
- Then item 2's two small parts together. Build the Mermaid iframe only if the owner accepts the slower first diagram (#29).
- Items 3, 4 and 5 are independent small PRs.
- Unit-test pure logic only (the compact frequency lookup, the diagram cache's eviction). Verify memory and leaks by hand on the production build, never against `pnpm dev`, which reads ~2×.
- After items 1 and 4, re-measure the 50- and 200-document rows of the report's "Jot versus stackedit" table, and record a new baseline in `docs/performance.md`.

Language packs (the next track): the report recommends Hunspell compiled to WebAssembly (`hunspell-wasm`) in one dedicated speller Web Worker, with Jot's ranking layer on top. It costs ~20–40 MB per pack. nspell needs 44–295 MB per pack and can't load Hebrew at all. Licences and the English engine are open decisions #28 and #30.

## Polish from use after Phases 14a–17 (owner, 2026-10-31; built on branch `polish-1`, over `phase-17`)

AI mode itself wasn't tested yet; these came first.

- Settings: every item in the left bar has its own view; the minimap row goes (the status bar has it); about loses "the guide" (the sidebar's ? has it).
- Import only in settings (the sidebar foot's import… goes); "whole workspace" leaves the export menu (settings has it).
- The "double-click for a new document" hint goes.
- New document as a draft: a name field (sidebar, or the tab while the sidebar is hidden) over an empty page; ↩ creates it named (untitled if empty), a click into the page creates it untitled, esc or anything else drops it — nothing written. Keys typed straight after ↩ are held for the new editor.
- Icons over labels: settings, ai mode, split, export (named on hover). No key hints on buttons or in tooltips.
- Rendered view: a new tab by default; settings → editor → rendered view can make it a split.
- The welcome document is pinned on a true first run.
- ⌘↵ is the editor's (a new line below, as VSCode) — it was opening find.
- Other places the selected text appears get a faint grey wash, as VSCode.
- ⌘X on an empty last line removes it.
- H1 headings and tables centred in the rendered view and the PDF.

## Polish round 3 (owner, 2026-11-16; branch polish-3)

- Fixes: "add note" from the right-click menu (the menu's closing took focus from the new note's box, which dropped the empty note); a correct capitalised word starting a line ("Tuesday") was marked with itself as the fix.
- **Spelling makes its best guess** (owner chose option B): any unknown word with a near fix is marked. Fixes are ranked by the kind of slip, then commonness (`public/dict/en.freq`, SCOWL levels via `wordlist-english`), then the dictionary's order. A click takes the best guess, the right-click menu lists the next ones, and the status bar's "fix" takes only sure ones. Expect more marks on jargon ("minimap", "renderer"): ignore handles them. Known limit: the dictionary never suggests some fixes ("tounge" → "lounge", never "tongue").
- **Neon highlights:** yellow, green and orange, outside the design system on purpose, the same in both themes and the PDF, with dark ink. Drawn under the selection in the editor.
- **Telemetry: Cloudflare only** (owner's first choice; no own tracking code, no consent banner). Zone traffic analytics already works but is mostly bots on the free plan. Web Analytics was set up but collected nothing: the CSP blocked its script, and it was set to exclude EU visitors, which includes VPN users exiting in Germany. Fix: the CSP allows `static.cloudflareinsights.com` (script) and `cloudflareinsights.com` (counts); Web Analytics is set to manual snippet installation and the snippet is built into the page (`vite.config.ts`): Cloudflare's injection only reached browsers whose saved copy was kept after it was turned on, since the service worker serves the kept page. Disclosed in README and the guide. The service worker's version now includes `_headers`, so a policy change reaches people who already have Jot saved.

## Polish round 2 (owner, daily driving, 2026-11-15; branch polish-2)

- **The AI suite is gone** (owner: nobody used it): AI mode, its chat, AI notes, document translation, and the style review with its providers and rule sets. Parked whole on the `parked/ai` branch (main as merged in PR #5). Kept: translating a selection (Google, no AI) and the diff checker. The upgrade drops review sessions, chats, AI notes and stored provider keys; the CSP allows only Google's Translation API.
- Centring top-level headings and tables: two switches in settings → editor, both on by default.
- A backtick typed over a selection wraps it (wrap only; with nothing selected it's a plain backtick, so fences type as before).
- The selection shows inside inline code (its ground is drawn under the selection, as code blocks').
- A copy button on code blocks in the rendered view, on hover; never in the PDF.
- **Offline:** a service worker keeps the whole app after one good load, so Jot opens, renders and prints without reaching Cloudflare (owner: unreliable from Iran without a VPN). No hosting change. New versions wait; the status bar offers "updated · reload". Production builds only.
- **Spelling suggestions replace auto-fix** (owner: fixes behind the cursor changed names): a wavy amber underline, nothing changes until a click; "typos N · fix all" in the status bar; right-click to ignore a word (listed in settings). A capitalised word is checked only at a sentence start.
- Undo and redo for highlights, underlines, and adding or deleting a note, in the editor's own history. No setting (owner).
- `\newpage` alone on a line: a page break in the PDF, a dashed line in the rendered view, dimmed in the editor. Only that macro for now (owner).
- **Comfy mode**, designed here (owner preferred no Claude Design round): the armchair in the pane controls, ⌘⇧↩, or the palette. One document, a ~72-character column, 16.5px, no sidebar, tabs, gutter, minimap or status bar; the other panes parked. Esc, the key, or a faint "leave" on mouse move. Works on a rendered tab too.

## Done from testing after Phases 12–13

- Style review can decline text there's nothing to judge in (open-decisions #27).
- "saves as <title>.*" dropped from the export menu.
- AI Provider panel footer moved into a "?" tooltip in the panel header.

## Checks

All run by the owner (2026-10-08): the live model decline, a live Farsi review, Farsi PDFs in Firefox and Safari, and the cross-browser pass. One finding came out of them: the review view lays Farsi out left-to-right (next round, A). Calibrating the Farsi thresholds waits on that fix.

## Later (owner: its own fresh chat)

- **Telemetry — done 2026-11-16:** Cloudflare Web Analytics, no cookies, no own tracking code (polish round 3). (Was "visitor counter"; widened by the owner 2026-10-11.) Any tracking that shows how the app is doing — from Cloudflare's own analytics up to usage events. Touches the privacy promise (README, ADR-004) and the CSP; how much to measure is the chat's main question.

## Round 4 design accepted (owner, 2026-10-19)

Claude Design canvas `docs/design/round-4/Jot Round 4.dc.html` (18 frames; the `Jot R4 *` files are its components). Built in Phases 15–17. Everything the designer settled is accepted:

- **Shell:**
  - Sidebar header: wordmark · new document · search · sort-and-filter (one menu) · hide sidebar.
  - Sidebar foot: settings · import… · ?.
  - Collapsed: the toggle and the wordmark sit at the start of the first pane's tab strip.
  - Status bar: ai mode on the left (replacing review style); dir, cursor, counts, a "notes N" count and the minimap toggle on the right.
  - The theme icon and AI Provider leave the sidebar for Settings.
- **Settings** modal 780 × 540, grouped ai / app / data. **Palette** 560 wide, 80px from the tray top; documents and commands in one list; ↵ opens here, ⌘↵ beside.
- **Highlights:** three washes from tag green, clay and indigo (`--hl-1…3`), never yellow (that's selection and search). **Underline:** 1.5px solid secondary ink, 3px offset.
- **Personal notes:** dotted underline and a gutter square; a popover to read, edit and delete. **AI notes:** a numbered inverted pill and a 1px outline — they differ by shape, not colour, and never print or export.
- **AI mode:** the sidebar hides, other panes are parked and come back as they were, the chat takes the sidebar's slot at 360px. The results bar has review | diff, and in diff "as decided / if all accepted". Chat and note proposals carry no kind colour.
- **Motion:** `--motion-fast` 100 / `-base` 160 / `-mode` 240 ms, `--ease-enter` / `--ease-exit`, plus the never-animates list. Reduced motion zeroes everything except the auto-fix flash (a static 1 s wash).
- **Accepted pushbacks:** "notes" everywhere (PDF row "off / highlights / + notes"); translation falls back to batches of paragraphs when there are no headings; auto-fix off on right-to-left lines until tested, each fix its own undo step.

**Owner's rulings on the open points:**
1. The tab strip's **+** stays "new document" (browser habit), not a menu. Comparisons: right-click the strip, the palette, a shortcut.
2. **Palette on ⌘K** (⇧⌘P as an alias where the browser allows). The vscode keymap's ⌘K chords give way (fold all, unfold all, and the chord forms of comment / uncomment); **⌘/ stays the comment toggle**.
3. **Theme:** no shortcut (Settings and the palette); ⇧⌘L stays "select all occurrences".
4. **Minimap:** no default shortcut (⌘M minimises the window on a Mac); the status-bar toggle stays.
5. **New document ⌥⌘N; new comparison ⇧⌥⌘N** — never ⌥N (on a Mac it types ñ).
6. **Settings ⌘,** where the browser allows (to test in Safari and Chrome); the sidebar foot and the palette cover it regardless.
7. **Review kind colours:** keep the shipped `--flag-quick / -check / -call` tokens (decision #24) — the designer worked from v3, which predates them.

Also test ⌘J (ai mode), ⌘O (import) and ⇧⌘E (export PDF) in all three browsers during the build.

## Next round: ideas from use (owner and friends, collected 2026-10-11)

Friends are using Jot heavily; feedback so far all positive. Grouped and discussed with the owner; implementation detail, design / research needs and a phased plan still to come. The AI suite and translation wait on the owner's thinking.

**A. Bugs**
- **PDF saves as `jot.pdf`.** Chrome names the PDF after the top page's title, not the print frame's. Swap `document.title` to the document's name while printing, restore after.
- **Flag counts (found 2026-10-14; owner's call 2026-10-19, built):** on the Farsi benchmark Jot's own rules raised 95 flags, 50 of them FA-T1-21 (sentence-length variance flagged every sentence in each run). Now, in English (T1-09) and Farsi alike, only paragraph sentences count, and a monotonous stretch is one flag over the whole stretch, with no generated fix. Farsi benchmark 95 → 48 flags (variance 50 → 3); pdf-benchmark variance 1, welcome document 1.
- **Farsi in the review view** (owner's screenshot, 2026-10-11) — fixed in 14a: the locked original and the preview lay every line out left-to-right — `#` / `**` on the wrong end, full stops at line starts, struck / inserted fix text scrambled. Wire them to `lib/direction.ts` like the editor, rendered view and PDF; bubbles anchor to a right-to-left span's start (Farsi design). Then look at what the flags are (127 on one document, 85 quick fixes) before calling the Farsi thresholds calibrated.
- **Cloudflare's "not a robot" page.** A Cloudflare dashboard setting (Bot Fight Mode / security level / a challenge rule), not code; a static site doesn't need it. Owner changes it, guided.

**B. Small, no design**
- **Close the sidebar:** a collapse button and Cmd+B (VS Code's toggle), state remembered. Today it only resizes.
- **Double-click empty space → new document**, in the tab strip and below the sidebar rows (observed habit).
- **Bulk import:** an "import…" entry with a multi-file picker (.md / .txt / .zip) and a folder picker (`webkitdirectory` — every browser; not the File System Access API). Imports alongside, as drop does.
- **Diff overview ruler** (VS Code's name): a strip beside each side's scrollbar with a tick per change in the diff colours; click to jump.
- **Auto-title, like Apple Notes:** the title follows the first line (markdown marks stripped) until the person renames it. **New documents only** (owner) — existing ones keep their titles.

**C. Needs design** (one round together, after the AI suite is shaped — it decides where things go)
- **Settings modal:** AI provider moves here; theme, animations, auto-fix, autocomplete, editor (minimap…), storage and backup, about; room for the future shortcut editor.
- **Animations:** restrained (diff checker opening, review entering, panes and tabs); a short motion spec; off via Settings, and always off under `prefers-reduced-motion`.
- **UI reshuffle:** where the diff checker, style review and other controls live — one AI entry point.

**D. Writing assistance**
- **Auto-fix spelling behind the cursor** (owner: as recommended). A bundled dictionary (Hunspell via e.g. nspell, ~1 MB English) since pages can't read the browser's spellchecker. Off by default; only unambiguous typos (one clear suggestion); acts once the cursor is a couple of words past; skips code, URLs and capitalised names; each fix flashes briefly and is its own undo step. English first. The first feature that changes text without a decision — opt-in, so ADR-009's review rule isn't touched.
- **Autocomplete — done (2026-10-14):** CodeMirror set `writingsuggestions="false"`; now on in every browser. Owner tested: **Safari only** shows suggestions (the Mac's inline predictions); Chrome and Firefox show nothing. Autocomplete everywhere would mean Jot's own: AI ghost text with the person's key (cost, latency, text sent on every pause — an AI mode or Settings option), or local word completion (weak). Not decided; later.

**E. Annotations and AI mode** (shaped with the owner step by step, 2026-10-14)
- **Right-click on selected text:** highlight, underline, translate, add a note. Owner: fine to replace the browser's menu there (loses its spelling suggestions, Look Up and services on selected text).
- **Annotations** (highlights and comments) stored beside the document, not in the markdown, re-anchored as the text changes (the review's mechanism). **Exports (owner, 2026-10-14):** the workspace .zip always keeps them (in `jot-workspace.json`); the PDF options card gets "annotations: off / highlights / highlights + comments" (highlights marked through the renderer — split per block, whole-block inside code / math / diagrams; comments as Paged.js page footnotes, no margin balloons); markdown export offers clean (default) or with annotations (`==highlight==`, comments as `[^n]` footnotes); plain text stays text only. The rendered view shows highlights through the same path.
- **Two planes:**
  - **Normal mode** (no AI): writing as today; personal notes and highlights; right-click translate of a selection — machine translation via Google Translate's API (its own Google Cloud key, not the AI Studio key; another `connect-src` host); exports as above.
  - **AI mode** — the AI suite's evolution, not a review button. A distinct state of the screen, entered with its own small animation, with a chat area on the left (like Claude Design). Works on **one document**, the one in front of you. Every AI feature lives here:
    - **AI notes:** instructions pinned to text ("shorter", "change it like this"). They queue and go out together with the next message, Claude Design style — sending right away is a batch of one. A per-run switch also sends the personal notes as context.
    - **Chat:** acts unless asked not to (Claude Design's behaviour) — asking for a change gives proposals; asking a question, or "don't change anything", gives an answer only.
    - **The style review:** one of the things done in AI mode.
    - **Full translation:** the one action whose result is a new document, not proposals. Its own prompt; markdown, code, maths and links kept; long documents translated section by section; the new document ("title (فارسی)") opens side by side with the original. No decisions (a fresh draft — polish it in AI mode with that language's style review); no syncing (translate again); never in place.
    - **One results screen** for every run: the review view to decide (nothing auto-applies — "acts" always means proposes), and a switch to the diff view to look — showing the result as decided so far, or with everything accepted (both; owner: intuitive and easy).
- **Later: a premium tier** with AI mode's full force behind it (owner). Its own big decision: Jot supplying the AI means a backend, accounts and payments, against ADR-004 and the zero-backend rule. Nothing designed now should make it harder.
- **Owner, 2026-10-14:** AI notes and personal notes look different (how: design). Chats and their history are local, attached to their document, and deleted with it (they come back if the delete is undone; gone once the undo window passes); whether the workspace .zip carries them — lean yes. Where AI mode's entry, the sidebar's collapse button and the rest live: the design round, which now covers Settings, motion, AI mode and its entry, the shell's layout and the two kinds of notes.

**Dropped:** SVG in markdown (owner, 2026-10-14).

## Built: diff checker, Farsi, PDF options (owner's design round, built 2026-10-07)

**Built 2026-10-07, shipped in PR #4** (merged and deployed; the owner ran the open checks): the new-tab +, Farsi in the editor / rendered view / PDF with the dir cell, PDF options, the diff checker, the Farsi style review, and the README / welcome updates. Designs, decisions and hand-offs for each stay below for reference.

**Also in this build round (owner, 2026-10-06):** a **+** at the end of each pane's tab strip, as in a browser's tab bar, doing exactly what "new document" does, in that pane. (Seen in testing: a friend reached for it out of browser habit.)

**Sequence (owner, 2026-10-04):** finish all the open design work for the three — diff checker, PDF options, Farsi — first, then build all three together. Not design → build one at a time. (The palette and shortcut editor are not among the three.)

These four touch each other, so they get a design round together before any build — building PDF options now would mean redoing them for Farsi.

- **PDF options** (was Phase 11). A small card behind export → PDF, remembered between exports: page size (A4 / Letter / A5) and orientation, margins (narrow / normal / wide), font (Jot sans, a serif, mono — bundled, loaded when chosen) and body size, colour presets (Jot, monochrome, classic), an optional custom-CSS box applied last, page numbers on/off. Depends on Farsi: fonts, direction and the renderer's typography.
  - **Decided (owner, 2026-10-05):** the card opens on every PDF export (export → PDF), filled with the last choices, with an export button that goes on to the print dialog; no live preview in the card (the print dialog previews). One remembered set for all documents. Fonts: Jot sans = Public Sans, serif = **Source Serif 4** (OFL), mono = Source Code Pro; Farsi always uses Vazirmatn whichever is chosen. The custom-CSS box stays, collapsed under "advanced", applied last. Next: Claude Design brief (its own chat).
  - **Design accepted (owner, 2026-10-05)** — Claude Design canvas, frames in `docs/design/pdf-options/`. The card replaces the export menu in place: a 320px popover, right edge on the export button; header "pdf options" + the document name; rows page (A4 / Letter / A5 + portrait / landscape icon buttons 24×22), margins, font (each choice set in its own face), size (9 / 10 / 11 / 12 / 13 pt, default 11), colours, page numbers; collapsed "advanced" with the custom-CSS box (Source Code Pro 11.5, accent border on focus, "applied last" note, clear); cancel + "continue to print" (the one accent); Esc / click outside cancels, Enter continues; the expanded state is remembered. Sizes scale by ratio (h1 1.52em, h2 1.22em, tables 0.9em, code 0.86em; code always Source Code Pro); line height sans 1.55, serif 1.5, mono 1.6. Margins narrow 12.7mm, normal 20mm, wide 30mm, equal on all sides. Page number: bare, Source Code Pro 8pt, preset grey, centred horizontally and in the bottom margin; off keeps the margin; first page numbered. Presets (colour, rules, block styling — never the font): **jot** = today's tokens; **monochrome** = print black #000, greys #555 / #808080 / #A4A4A4, no fills (code: 0.25mm outline; syntax as weight and italic), links black underlined; **classic** = justified and hyphenated, following paragraphs indented 1.5em with no gap, headings 400 with h2 italic, quote italic inset 2em with no rule, three-rule tables (0.4mm ink above and below, 0.2mm under the header, header italic), code unfilled and indented, links ink with a dim underline.
  - **Pushbacks / adjustments (owner):** fonts and presets stay independent (classic + sans allowed); collapsed "advanced" shows "custom css · N lines" when the box isn't empty; custom CSS containing `@page` is honoured and the page and margins rows grey out with "set by your custom css"; margins scale with paper size (A5 at ×0.7, so wide = 21mm on A5); monochrome drops code fills. **Farsi:** classic justifies left-to-right paragraphs only — right-to-left paragraphs stay start-aligned — and Farsi headings never go italic (h2 italic applies to Latin only).
- **Full Farsi support** (below).
- **Diff checker** (below).
- **Command palette and customisable shortcuts** (below).

## Far future

### Full Farsi support
- **Research done** (2026-10-05): `docs/research/farsi-2026-10.md`. Feasible on the current stack; the core work is one shared per-block direction function for editor, preview and PDF.
- **Decided (owner, 2026-10-05):**
  1. **No UI translation for now** — Farsi documents get full support; the interface stays English. Still build the language-pack structure (data-only, lazy-loaded: detection, fonts, typography, counting, review rules and prompt, reserved keys, UI strings later) so a UI translation or another language needs no rework.
  2. **Editor font:** Farsi falls back to Vazirmatn (proportional) behind Source Code Pro; no monospace Farsi font. Farsi pipe tables won't align in source.
  3. **Emphasis in Farsi:** upright and bolder (no synthetic slant); English keeps real italics; same in editor, preview, PDF.
  4. **Direction:** per block (paragraph, list item, heading) by majority script, not first letter; tables take one direction for the whole table; fenced code, inline code, URLs, math and diagrams stay LTR; plus a per-document override (auto / rtl / ltr) — where it lives is a design item.
  5. **Normalisation** (ي/ك → ی/ک, digits, half-spaces): review suggestions only, never automatic.
- **Farsi style review (owner, 2026-10-05): in this build round, both halves** — fixed rules (Virastar-style: half-spaces, ی/ک, digits, «» quotes, punctuation spacing, kashida, curated loanwords) and an AI Farsi style guide. Writing the Farsi guide gets its own session, possibly with its own research. Until it exists, a Farsi document's review shows the "skipped" chip ("style review isn't available for Farsi yet"). **Routing:** the suitability gate (`review/suitability.ts`) also decides the document's language by counting scripts, before any call: mostly English → English guide, mostly Farsi → Farsi guide, genuinely mixed → the majority language's guide on the whole document, with a high bar for "mixed" (a Farsi essay with English terms and code is Farsi).
- **Design accepted (owner, 2026-10-05)** — Claude Design canvas, frames in `docs/design/farsi/`. Vazirmatn as `--font-farsi` (variable, Arabic-script `unicode-range`, `size-adjust: 108%`), appended to both font stacks; editor line height unchanged (1.65); rendered and PDF right-to-left blocks at line height 1.8, Farsi headings 1.5. Emphasis by the script of the run: Farsi `*em*` upright 600, `**strong**` 800 (new weight; English strong stays 600, English em keeps italics). Farsi headings: same sizes and weight 600, letter-spacing 0. Direction override: a `dir` status-bar cell (before cursor) — `dir auto · rtl` shows the resolved direction of the cursor's block; click opens a menu (auto / right-to-left / left-to-right), stored per document. Review bubbles: chrome stays left-to-right, quoted before/after text mirrors, the bubble anchors to the span's start (right edge on RTL); wavy proofing underlines 5px below the baseline (clear of Farsi dots). PDF: page number centred, Persian digits for a right-to-left document; symmetric margins. Farsi document names isolated in sidebar rows. Mermaid's dark figure ground is new (`#18181B`).
- **Designer pushbacks, all accepted:** lists and blockquotes resolve direction once for the whole block (like tables); a block with no majority script (e.g. "API", numbers, a lone link) inherits the previous block's direction; word counts don't split on ZWNJ; Mermaid stays left-to-right — Farsi readers write `flowchart RL` (mention in the welcome document).
- **Adjustments (owner):** the review frame shows an outdated review screen (tier labels, old toolbar) — build on the current review UI (kind names, no "tier"), taking only the RTL rules; the `dir` cell shows only when the document contains Arabic-script text or its override isn't auto — an English document's status bar is unchanged.
- **Farsi style guide written (owner session, 2026-10-06):** `src/review/ruleset/fa/` (README Rev 1, RULES — 46 rules: 17 orthography, 12 Tier 1 style, 6 Tier 1b, 12 Tier 2; checks with exact client patterns and ~140 tested rows; banned-vocabulary with parser notes; modes; output-schema; tier1/tier2 examples). Sources: the Academy's Dastur-e Khatt-e Farsi (1401), Virastar (MIT), Medadian 2025. **Build needs** (from the session's hand-off): strip `client:start…client:end` blocks from `fa/checks.md` before sending, don't send `fa/banned-vocabulary.md`, no proofing task and no dash/semicolon steps for Farsi; Farsi text helpers (ZWNJ-joined word count, sentence split on `. ! ? ؟ …`, Farsi word-boundary constants — JS `\b` doesn't see Arabic script — and discard matches that span masked code/URLs); Pass A for FA-T1-01…25 and FA-T1b-01…08 incl. a verb-form generator from the verb-stems table; parser extensions per the Parser notes; Pass B for FA-T1-20/23/25 and the triplet cap; **tolerant anchoring** of model quotes (ignore U+200C/E/F, normalise ي/ك, with an offset map) or many Farsi model flags fall back to notes. Turn `checks.md`'s must-match / must-not-match tables into vitest tests. Provisional and to calibrate on real writing: sentence caps 25/30/40, variance floor 4, hedge cap 2; vocabulary lists untested against real LLM Farsi; the Academy's ~40 fused compounds deliberately not flagged; colloquial verb forms not caught; no spelling check beyond listed slips (the model's proofing pass is off for Farsi).
- From the research, no decision needed: Vazirmatn arabic subset via `@fontsource-variable/vazirmatn` loaded by `unicode-range`; letter-spacing 0 on RTL; no justify; Segmenter-based word counts (ZWNJ joins words); one shortcut matcher that falls back to `e.code` on non-Latin layouts; never bind Shift+Space (it types ZWNJ); check `highlightSpecialChars` doesn't mark ZWNJ; AI review for fluency only, orthography by fixed rules (Virastar, MIT). PDF (Paged.js) and Mermaid with Farsi need testing during the build.
- **Writing:** right-to-left text in the editor, per line (CodeMirror can set direction line by line, so mixed Farsi/English documents work); a proper Farsi font (e.g. Vazirmatn, open licence), bundled for offline use.
- **Rendered view and PDF:** RTL blocks with correct bidirectional handling of mixed text, lists, tables and code.
- **AI style review in Farsi:** its own rule set and examples, curated by the owner. The client-side checks (Pass A) are English-specific and need Farsi counterparts or to be skipped for Farsi text.
- Open question: does the app chrome (menus, labels) also need a Farsi translation, or only the content?

### Command palette and customisable keyboard shortcuts
- **Started by the owner, 2026-10-14:** designed in the 14b round, built in Phase 15 (see the phased plan).
- A full command palette plus user-remappable shortcuts.
- ADR-010's removal was a planning expedient, not the owner's position (see its amendment). Wanted; just not yet.

### Built-in diff checker (like diffchecker.com)
- **Decided (owner, 2026-10-04):** comparable: document vs document, document vs pasted text, and two pasted texts (blank comparison). Both sides editable — a document side edits the real document (autosaved), a pasted side is scratch; the diff updates live. No version snapshots for now. Design: heavily modelled on diffchecker.com's UX (a reference, not copied — as ADR-001 treats stackedit), redrawn in Jot's design system via Claude Design. How a comparison opens (owner, from diffchecker screenshots): a **diff tab** in the pane grid, movable like a rendered tab, in two stages in the same tab. **Input:** two panes, "original" and "changed", each filled by "open document" (pick one of yours) or pasting; then "find difference". **Result:** line-numbered diff, removed in red (destructive), added in teal (the quick-fix hue), changed characters highlighted within a line; split or unified. A slim options strip at the top of the tab (not a second left rail — the documents sidebar is there): split / unified, hide unchanged lines, ignore whitespace, word / character precision, go to first change, edit input, clear. Real-time editing always on. Dropped (need a server, or out of scope): save, share, history, explain, export, syntax choice, transform text. Entry points: right-click a document → "compare with…" (opens with it on the left), and a blank comparison from somewhere global (to design). - **Design accepted (owner, 2026-10-05)** — Claude Design canvas, frames in `docs/design/diff-checker/` (9a–9z). Below 560px pane width the result shows unified (split preference kept); the input stage stacks. Entry points: "compare with…" in the document right-click menu (opens with the picker on "changed"), a new-comparison icon in the sidebar header (beside **+** in the current header), and right-clicking empty tab-strip space (new document / new comparison). Tab label `original ↔ changed`, "new comparison" while empty, two-panel icon, 220px cap. Filter-first picker; the other side's document listed but disabled. Unchanged stretches of 3+ lines fold into a band (expand all, or 20 at a time). "find difference" disabled (dashed) until both sides have text; ⌘↵. Removed text not struck through. New tokens `--diff-del/-add`, `-line`, `-char` washes mixed onto `--document`.
- **Adjustments to the canvas (owner):** "added" is built from the review's quick-fix teal (`--flag-quick`), not tag 4; "first change" becomes ↑ / ↓ previous / next change; clear uses the undo toast; the first edit to a document side shows a toast without undo ("editing <name>: changes save to the document"; ⌘Z reverses edits); the frames' shell is outdated (old status bar, sidebar header without **+**) — build against the current app.
- Compare two documents, or a document against pasted text: side by side and unified, with word-level highlighting.
- CodeMirror has an official merge/diff view (`@codemirror/merge`), which makes this far more tractable than building from scratch.
- Open UX questions: how a comparison opens (from the sidebar? a pane mode?), whether one side is editable, and whether Jot keeps document snapshots to diff against.

### One-click PDF (Typst)
- A direct `.pdf` download, no print dialog, identical in every browser: markdown converted to Typst and typeset by Typst compiled to WebAssembly, in the browser. Native math, themeable. Costs a few MB loaded on first export and a markdown→Typst converter to maintain. Revisit after Phase 10's options on the print pipeline.
- **Leaning parked (discussed 2026-10-08):** the print dialog's preview is worth keeping (owner), and Typst would mean a second layout engine beside the shared renderer, losing the custom-CSS box. Cheaper alternatives if cross-browser printing disappoints: a one-time hint about the browser's headers / footers, and PDF bookmarks from headings if Paged.js can produce them.
