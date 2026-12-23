<p align="center"><img src="extension/icons/icon128.png" width="96" height="96" alt="WikiLume"></p>

<h1 align="center">WikiLume</h1>

<p align="center"><b>Wikipedia, calm and easy to read.</b></p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/wikilume-%E2%80%93-clean-wikipedi/ijfhflgjhfnjfcjhcbfhgedpmgkikdlj"><img src="https://img.shields.io/badge/Add_to_browser-Chrome_Web_Store-3B7DDD?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Chrome Web Store"></a>
  <a href="https://drummingbird1.github.io/wikilume/"><img src="https://img.shields.io/badge/Website-wikilume-1F2937?style=for-the-badge" alt="Website"></a>
</p>

<p align="center">
  <a href="https://github.com/DrummingBird1/wikilume/actions/workflows/ci.yml"><img src="https://github.com/DrummingBird1/wikilume/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FDrummingBird1%2Fwikilume%2Fmain%2Fextension%2Fmanifest.json&query=%24.version&label=version&color=blue" alt="Version">
  <img src="https://img.shields.io/badge/languages-8-orange" alt="8 languages">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT license"></a>
</p>

<p align="center"><b>English</b> · <a href="docs/readme/README.he.md">עברית</a> · <a href="docs/readme/README.ru.md">Русский</a> · <a href="docs/readme/README.de.md">Deutsch</a> · <a href="docs/readme/README.fr.md">Français</a> · <a href="docs/readme/README.es.md">Español</a> · <a href="docs/readme/README.pt-BR.md">Português (Brasil)</a> · <a href="docs/readme/README.ja.md">日本語</a></p>

<p align="center"><a href="https://www.youtube.com/watch?v=A-qjMQcIrfQ"><img src="docs/images/demo.webp" width="800" alt="An article, switching from light to dark"></a></p>

<p align="center">
  <img src="store-assets/screenshots/en/2-dark.png" width="49%" alt="An article in the dark look">
  <img src="store-assets/screenshots/en/3-table.png" width="49%" alt="A wide table in the full window">
</p>
<p align="center">
  <img src="store-assets/screenshots/en/4-key-points.png" width="49%" alt="The key points of an article">
  <img src="store-assets/screenshots/en/5-library.png" width="49%" alt="The library">
</p>

WikiLume replaces Wikipedia's page chrome with a calm, modern reading layout. **Everything is free: no account, no subscription, no
analytics, no third-party servers.** It talks only to Wikimedia's own servers.

WikiLume is built with the help of AI and reviewed by the developer.

## What it does

- **A calm page:** a large title, reading time, contents that follow you, and the infobox at the side.
- **Six looks**, with your own font, text size, width and a focus mode.
- **Continue where you stopped**, with highlights, notes and a reading list of your own.
- **Key points** taken word for word from the article, each linked to its place, and a timeline of its dates.
- **Wide tables** in the full window, link previews and read-aloud.
- **Cite in one click:** APA, MLA, Chicago, Harvard or BibTeX.
- **Free and private:** no account and no analytics. It talks only to Wikimedia's own servers.

<details>
<summary><b>Every feature</b></summary>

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

</details>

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

<!-- solvaris-links:start -->

---

<p align="center">
  <b>Made by Solvaris</b><br>
  <a href="https://solvaris-website.pages.dev/projects/wikilume/">Project page</a> · <a href="https://solvaris-website.pages.dev/">More apps, games and extensions</a>
</p>

<p align="center">
  <a href="https://www.youtube.com/@solvaris-studio"><img src="https://img.shields.io/badge/YouTube-FF0000?logo=youtube&amp;logoColor=white" alt="YouTube"></a>
  <a href="https://www.instagram.com/sol.varis/"><img src="https://img.shields.io/badge/Instagram-E4405F?logo=instagram&amp;logoColor=white" alt="Instagram"></a>
  <a href="https://www.tiktok.com/@solvaris1"><img src="https://img.shields.io/badge/TikTok-000000?logo=tiktok&amp;logoColor=white" alt="TikTok"></a>
</p>

<p align="center">
  This project is free. If it helps you, you can support its development:
</p>

<p align="center">
  <a href="https://ko-fi.com/solvaris1"><img src="https://img.shields.io/badge/Ko--fi-FF5E5B?logo=kofi&amp;logoColor=white" alt="Ko-fi"></a>
  <a href="https://buymeacoffee.com/solvaris"><img src="https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?logo=buymeacoffee&amp;logoColor=black" alt="Buy Me a Coffee"></a>
  <a href="https://www.patreon.com/c/Solvaris"><img src="https://img.shields.io/badge/Patreon-FF424D?logo=patreon&amp;logoColor=white" alt="Patreon"></a>
</p>

<!-- solvaris-links:end -->
