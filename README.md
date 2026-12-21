# WikiLume – a clean Wikipedia reader (browser extension, completely free)

[עברית](docs/readme/README.he.md) · English · Website: [drummingbird1.github.io/wikilume](https://drummingbird1.github.io/wikilume/)

WikiLume replaces Wikipedia's page chrome with a calm, modern reading layout. **Everything is free: no account, no subscription, no
analytics, no third-party servers.** It talks only to Wikimedia's own servers.

WikiLume is built with the help of AI and reviewed by the developer.

![An article in WikiLume](store-assets/screenshots/en/1-reader.png)

## Features
- **Layout:** large title, description, reading time, last-edited date, contents that follow you, infobox in a side column
- **Six looks:** auto, light, sepia, dark, black and "as on Wikipedia"; font, text size, line spacing, width, focus mode
- **Wide tables** in the full window, with the header row and first column kept in view where the table allows it; copy formulas as LaTeX
- **Continue reading** at the paragraph where you stopped (stored only in your browser, newest 200 articles, can be switched off)
- **Highlights and notes:** select text to highlight it (four colours) or add a note; they stay on the same words after the article is
  edited; a list per article, a Highlights tab in the library, Markdown export
- **Library and collections:** bookmarks in collections of your own, an ordered read-later queue, read marks, history and highlights on
  one page; search, sorting, one backup file, Markdown export
- **Cite this article:** APA, MLA, Chicago, Harvard or BibTeX, pointing to the revision you read, copied in one click
- **Reading stats:** time read, articles per week, streaks, a yearly summary and an optional daily goal; local only, can be switched off
- **What's new** after every update, and a short summary in the toolbar popup until you close it
- **Key points:** sentences taken word for word from the article, each linked to its place; no AI
- **Summary (optional):** written on your device by the browser's built-in AI. It needs a recent desktop Chrome and asks before the
  one-time multi-GB model download. It is meant for articles in English, Spanish, Japanese, German and French
- **Timeline:** dated events from the text (a heuristic, so it can miss or misread some), plus dates from Wikidata
- **Previews** for links; notes that stay open when clicked
- **Search** with suggestions, and results from several Wikipedias side by side
- **Read-aloud** with pause, paragraph skipping, speed and voice, using only voices installed on your device
- Cover photo, image viewer, clean printing
- **Shortcuts:** `/` search, `b` bookmark, `t` theme, `o` original view, `f` focus, `s` key points, `c` cite, `h` highlight and `n` note
  on selected text, `?` help; `Alt+Shift+W` switches between
  WikiLume and Wikipedia's own view (rebind it on the browser's extension shortcuts page)
- Interface in English, Hebrew, Spanish, French, German, Portuguese (Brazil), Russian and Japanese; full right-to-left support

## Install
From the [Chrome Web Store](https://chromewebstore.google.com/detail/wikilume-%E2%80%93-clean-wikipedi/ijfhflgjhfnjfcjhcbfhgedpmgkikdlj),
or in developer mode: open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and pick the
`extension` folder (the one with `manifest.json`).

## Privacy
The only permission is `storage`. Bookmarks, history, reading places, highlights, notes and reading stats stay in your browser;
settings use the browser's own sync.
Details: [privacy policy](https://drummingbird1.github.io/wikilume/privacy.html).

## Develop
Node 22+, no dependencies.

```bash
npm run verify       # static checks + unit tests
npm run e2e          # the real extension in headless Chromium or Edge against a mock site (set CHROME_PATH)
npm run e2e:firefox  # the Firefox package in a real Firefox
npm run canary       # by hand, needs internet: checks live Wikipedia articles
npm run pack         # dist/{chrome,edge,firefox}/wikilume-<version>-<browser>.zip
```

Contributing humans and AI agents: start with [AGENTS.md](AGENTS.md), then [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and
[docs/BACKLOG.md](docs/BACKLOG.md). Changes are listed in [CHANGELOG.md](CHANGELOG.md); store material is in [store-assets/](store-assets/PUBLISHING.md).

## What was checked
Version 2.0.0 runs through automated checks in Chromium, Edge and Firefox against a mock Wikipedia, and through a check of live
articles in several languages in Chromium. Not covered: logged-in accounts, older Wikipedia skins in this version, a paper printer,
screen readers, and the on-device summary with the real model.

The code is MIT licensed (see `LICENSE`); Wikipedia's text is CC BY-SA 4.0. The popup, the library and the what's-new page link to
the Solvaris website and to optional donation pages (Ko-fi, Buy Me a Coffee, Patreon). The interface text added in 2.0.0 was
machine-translated from English into the seven other languages.

Made by Solvaris · [More games, extensions and tools](https://solvaris-website.pages.dev)
