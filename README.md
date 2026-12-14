# WikiLume – a clean Wikipedia reader (browser extension, completely free)

[עברית](README.he.md) · English

Inspired by Wikiwand: WikiLume replaces Wikipedia's page chrome with a modern reading layout. **Everything is free: no account, no
subscription, no analytics, no third-party servers.** It talks only to Wikipedia's own APIs.

WikiLume is built with the help of AI and reviewed by the developer.

## Features
- Clean layout: large title, description, reading time, last-edited date; sticky table of contents with scroll-spy
- Infobox in a side column; themes (auto, light, sepia, dark); font, text size and reading width
- Hover previews for links and citations; search with suggestions (shortcut `/`), random article, language switcher
- **Multi-language search:** tick extra Wikipedias next to the search box; their results appear beside the current one
- **Bookmarks:** save articles, filter, export/import as JSON, shown in the page and in the toolbar popup
- **Summary:** written on your device by Chrome's built-in AI (asks before the one-time multi-GB model download); falls back to
  the article's opening when unavailable. English, Spanish and Japanese only, so not Hebrew
- **Timeline:** dated events picked from the article text (heuristic), plus birth/death/founding dates of the subject from Wikidata
- **Reading history:** "continue reading" chip and a History tab in the popup; local only, newest 200, can be switched off or cleared
- **Keyboard shortcuts:** `/` search, `b` bookmark, `t` theme, `o` original view, `s` summary, `?` help; `Alt+Shift+W` (rebind at `chrome://extensions/shortcuts`) switches between the reader and Wikipedia's own view
- Wide cover photo for landscape lead images, and an image lightbox with captions and keyboard navigation
- Read-aloud, full RTL support, English or Hebrew interface, "original view" per tab

## Install (developer mode)
1. Open `chrome://extensions` and turn on **Developer mode**
2. **Load unpacked** and pick this folder (the one containing `manifest.json`)
3. Open any Wikipedia article

## Store release
Screenshots, promo images, listing text (English and Hebrew), the privacy policy and a small project site are in [store/](store/PUBLISHING.md) and `site/`. `npm run screenshots` regenerates the images, `npm run site` the site, `npm run check-store` checks readiness.

The popup's Settings tab links to the Solvaris website and to optional donation pages (Ko-fi, Buy Me a Coffee, Patreon).

## Develop
Node 22+, no dependencies.

```bash
npm run verify   # static checks + unit tests
npm run e2e      # headless Chrome with the real extension against a mock site (needs Chrome; set CHROME_PATH if not found)
npm run pack     # dist/wikilume-<version>-chrome.zip and -firefox.zip
```

Contributing humans and AI agents: start with [AGENTS.md](AGENTS.md), then [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and
[docs/BACKLOG.md](docs/BACKLOG.md).

## Status
Tested on a hand-written mock Wikipedia and in a real Chrome profile; **not yet verified on real Wikipedia articles**. Firefox and
Edge are untested. The code is MIT licensed (see `LICENSE`); Wikipedia's text is CC BY-SA 4.0.

Made by Solvaris · [More games, extensions and tools](https://solvaris-website.vercel.app)
