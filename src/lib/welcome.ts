import { createDocument, getDocument } from './documents'
import { getSettings, updateSettings } from './settings'

// The guide is a document (Phase 10): on a true first run Jot creates and
// opens "welcome to jot", a short tour that uses each feature it describes.
// It's the person's own document from then on — edit it, keep it, delete
// it. The guide card (sidebar foot "?") can bring it back.
//
// First run = no welcomedAt flag in settings and no documents. Existing
// workspaces (documents but no flag) just get the flag, and nothing else.

export const WELCOME_TITLE = 'welcome to jot'

export const WELCOME_CONTENT = String.raw`# welcome to jot

A quiet place to write markdown. This document is a short tour, and it's yours: edit it, keep it, or delete it. You can always get it back from the **?** at the bottom of the sidebar.

## writing

Everything is saved as you type. There's no save button, and Cmd/Ctrl + S does nothing on purpose.

- Lists continue when you press Enter.
  1. Numbered items count up by themselves.
  2. Enter on an empty item ends the list.
- [ ] Tasks work too.
- [x] Like this one.

Cmd/Ctrl + Shift + I tidies the whole document: bullets, emphasis and table columns. One undo reverses it.

Select some text and type a backtick to wrap it in backticks; quotes and brackets wrap the same way.

Three macros shape the page in the rendered view and the PDF. A line that starts with **\center** is centred, a heading too: **\center # title**. **\newpage** on a line of its own starts a new page, and **\blank** leaves an empty line of space. Type ` + '`\\`' + String.raw` at the start of a line to pick one; the guide (**?**) lists them too.

The icon at the far right of the bar at the bottom shows or hides the minimap.

## seeing it rendered

The render control at the top right has two halves: the eye opens the rendered view in a tab beside this one, the other half beside it in a pane of its own. The lit half closes it; the other half moves it. Cmd/Ctrl + Shift + V opens it the way you last clicked, and closes it. It scrolls along with the editor, and switching between the two keeps your place.

Math is written in LaTeX, inline like $a^2 + b^2 = c^2$ or on its own:

$$
\sum_{i=1}^{n} i = \frac{n(n+1)}{2}
$$

Diagrams are written in Mermaid:

` + '```' + String.raw`mermaid
flowchart LR
  write --> render --> export
` + '```' + String.raw`

Code is coloured by its language:

` + '```' + String.raw`py
def greet(name):
    return f"hello, {name}"
` + '```' + String.raw`

Sections fold by their headings, in the editor and the rendered view (each on its own): hover a heading and click the arrow at its start.

| shortcut | does |
|---|---|
| Cmd/Ctrl + Shift + V | rendered view |
| Cmd/Ctrl + Shift + I | format the document |
| Cmd/Ctrl + F | find and replace |
| Cmd/Ctrl + K | the command palette: every command, and any document by name |
| Cmd/Ctrl + B | hide or show the sidebar |
| Cmd/Ctrl + K, then Cmd/Ctrl + 0 / J | fold / unfold every section (Cmd/Ctrl + K, then 1–3: fold that heading level) |
| Cmd/Ctrl + Shift + Enter | comfy mode |

## comfy mode

The armchair at the top right of a document (or Cmd/Ctrl + Shift + Enter) leaves just the writing: the document alone, centred in a narrower column and a little larger, with the sidebar, tabs and status bar gone. Move the mouse and **−** and **+** appear at the top right to make the text smaller or larger; the column grows with it, so lines stay the same length. Esc, the same key, or **leave** beside them brings everything back as it was.

## organising

- The sidebar holds your documents. **+** makes a new one; beside it are search, and one button to sort and filter by colour tag. The icon before the logo (or Cmd/Ctrl + B) hides the sidebar, or brings it back; it stays in the same spot either way.
- The gear at the bottom of the sidebar (Cmd/Ctrl + ,) opens settings: the theme (and whether the rendered view takes the editor's colours), spelling and its languages, keyboard shortcuts, translation, import and your storage. Every shortcut can be changed there.
- **+** asks for a name first: type one and press Enter, or just click into the empty page to start writing. Esc, or clicking elsewhere, makes nothing. An unnamed document names itself after its first line as you write; rename it and the name stays.
- Right-click a document to tag it with a colour, rename, pin or delete it. Double-click it to rename.
- Double-click a tab to close it; the document stays in the sidebar. Drag tabs to reorder them, or onto another pane. Drop one on a pane's left or right edge for a new column, or on its top or bottom edge to stack two panes, up to three columns of two. Documents drag in from the sidebar too.
- Drag the gaps between panes to resize them. Double-click a gap to even it out.
- Drop .md files anywhere to import them, or pick files or a whole folder in settings → storage and backup, where the whole workspace exports as one .zip too. The export icon at the top right of a document saves it as Markdown, plain text or PDF (with page, font, colour, spacing, justify and page-number options). In a PDF, a line with only **\newpage** on it starts a new page; the rendered view shows it as a dashed line. Turn on **page breaks** in the PDF card (or the palette) to see where each printed page will start, in the editor and the rendered view; they clear while you type and come back when you pause. They match the print with the print dialog's margins on Default and scale at 100%.
- Images from the web show and print: **![a cat](https://…)**; **\center** before one centres it. Paste an image, or drop one on the text, and Jot keeps it in the browser: the text gets **![image](img:…)**, with a small preview under the line (settings → editor turns previews off), and the backup carries it. Local file paths aren't shown.
- The **+** at the end of the tabs makes a new document, as in a browser. So does double-clicking the empty space beside the tabs, or below the documents in the sidebar.

## marking it up

Select some text and right-click it for Jot's own menu:

- **highlight** it in highlighter yellow, green or orange, or **underline** it. These are marks on the page, like a highlighter on a printout, not part of your markdown.
- **add note** pins a note of your own to the text; it lives as long as its text, and undo brings both back. A dotted underline and a small square in the margin show where; click either to read or edit it. **notes** in the status bar lists them all.
- Cmd/Ctrl + Z undoes a highlight, an underline, or adding or deleting a note, in order with your typing; Cmd/Ctrl + Shift + Z (or Y) brings it back.
- **translate** shows the selection in another language, through Google Translate with your own key (settings → translation). Farsi goes into English and anything else into Farsi, unless you set other languages there; the popover can change both for one translation. No AI is involved, and replacing your text is a separate click.

Highlights and notes show in the rendered view too, and you can make them there: select rendered text and right-click it, or use the same keys. Click a note there to read it. In a PDF they print if you ask (the PDF card's **annotations** row), with notes as footnotes. Markdown export can keep them as ==highlights== and footnotes.

Turn on **spelling suggestions** in settings, and clear typos (teh, recieve, definately) are highlighted in red. Click one to take the best guess, or right-click it for the next guesses or to ignore that word; **fix** in the status bar takes every guess Jot is sure of. Nothing changes until you click, and a real word is never marked. Ignored words gather in **your words** (settings → editor), where you can add your own in bulk.

English is built in. Farsi, Arabic, French, Spanish, German and Dutch are packs you add in settings → languages; each downloads once. Once you have one, a small icon at the left of the bar at the bottom picks which language checks each alphabet in this document, or switches one off.

## comparing

To see what changed between two texts, right-click a document and choose **compare with…**, or right-click the tabs and choose **new comparison**. Each side can be a document or pasted text. Both sides stay editable, and the differences update as you type.

## writing in farsi

Farsi works as naturally as English. Each paragraph, list or table reads right-to-left or left-to-right by its own majority script, while code, links and formulas inside Farsi text keep reading left-to-right. When a document has Farsi in it, a small ¶ icon in the bar at the bottom shows which way the current line reads, and can set the whole document right-to-left or left-to-right instead. Lists can be numbered in Persian digits (۱. ۲.), and « or » typed over a selection wraps it in «guillemets». For a diagram that flows right-to-left, write **flowchart RL**.

## where your writing lives

Everything stays in this browser. There's no account and no server. jot.software counts visits with Cloudflare Web Analytics, which uses no cookies and sees nothing of your documents.

That makes this browser the only copy. Each browser, profile and installed app keeps its own separate workspace, and clearing site data erases it. So now and then, export the whole workspace as a .zip: it's your backup, and dropping it on jot brings everything back, alongside whatever is already here. Language packs and settings aren't in it. Safari deletes a site's data on its own after a week without use, so jot is better in Chrome, Firefox or Edge.
`

// Once per app load: guards React's double-run of effects in development.
let firstRun: Promise<void> | undefined

// Runs when the document list is first known. Creates the welcome document,
// pinned, on a true first run; marks an existing workspace as already welcomed.
export function welcomeIfFirstRun(documentCount: number): Promise<void> {
  firstRun ??= (async () => {
    const settings = await getSettings()
    if (settings.welcomedAt) return
    if (documentCount > 0) return void (await updateSettings({ welcomedAt: Date.now() }))
    // Pinned, so it stays at the top while the first documents arrive.
    const doc = await createDocument({ title: WELCOME_TITLE, content: WELCOME_CONTENT, pinned: true })
    await updateSettings({ welcomedAt: Date.now(), welcomeDocId: doc.id })
  })()
  return firstRun
}

// The guide card's "open the welcome document": the person's own copy if it
// still exists (edited or renamed, found by id), else a fresh one.
export async function welcomeDocumentId(): Promise<string> {
  const { welcomeDocId } = await getSettings()
  if (welcomeDocId && (await getDocument(welcomeDocId))) return welcomeDocId
  const doc = await createDocument({ title: WELCOME_TITLE, content: WELCOME_CONTENT })
  await updateSettings({ welcomeDocId: doc.id, welcomedAt: Date.now() })
  return doc.id
}
