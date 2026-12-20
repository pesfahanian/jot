<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/tile-dark.svg">
    <img src="public/tile-light.svg" width="96" height="96" alt="jot">
  </picture>
</p>

<h1 align="center">jot</h1>

<p align="center">A quiet markdown editor that lives in your browser.<br><a href="https://jot.software">jot.software</a></p>

---

Open it and write. There's no account and no server. Your documents stay on your device.

## What it does

- Renders LaTeX math and Mermaid diagrams in the preview and in exported PDFs, with page, font, colour, spacing, justify and page-number options for the PDF
- Writes Farsi and mixed Farsi/English properly: right-to-left by paragraph, in the editor, preview and PDF
- Compares two documents, or pasted text, side by side
- Highlights, underlines and notes of your own, kept beside the text; they show in the preview, and print or export if you ask
- Translates a selection (English and Farsi by default, or any language Google Translate knows), and can fix clear typos as you write — in English, and in Farsi, Arabic, French, Spanish, German or Dutch with a language pack
- A command palette (Cmd/Ctrl + K) for every command and any document, with keyboard shortcuts you can change
- Comfy mode: the document alone in a calm column, at the text size you like
- Images: paste a screenshot or drop an image file into a document, or link one from the web; a small preview in the editor, full size in the preview and the PDF
- Page breaks shown in the editor before you print, so you know where each page will start
- Works offline once it has loaded

## Privacy

Everything is stored in your browser; there is no account and no server. Your writing leaves it only when you choose to translate a selection, sent to Google Translate with your own key. Images a document links to are loaded from where they live, like any web page's; images you paste or drop in stay in your browser, and the backup carries them. Language packs are downloaded from jot.software itself, only when you add one. jot.software counts visits with Cloudflare Web Analytics, which uses no cookies and sees nothing of your documents.

That also means the browser holds the only copy. Each browser (and profile, and installed app) has its own separate workspace, and clearing site data erases it. Export the whole workspace as a `.zip` now and then: it's your backup, and dropping it on jot brings everything back. Safari deletes a site's data on its own after a week without use, so jot is better in Chrome, Firefox or Edge.

## Run it yourself

```bash
pnpm install
pnpm dev
```

It's a static site: `pnpm build` and host `dist/` anywhere.

## License

[MIT](LICENSE)
