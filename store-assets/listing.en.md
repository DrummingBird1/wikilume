# Chrome Web Store listing – English (default language)

Paste these into the Developer Dashboard → Store listing. Limits are the store's.

## Name (max 75; comes from `extension/_locales/en/messages.json`)
WikiLume – Clean Wikipedia Reader

> Name chosen: WikiLume (2026-11-09). Before submitting, search the Web Store and trademark registries by hand (see `NAME-CHECK.md`).

## Short description (max 132; comes from `extension/_locales/en/messages.json`, must match)
A clean, modern reading layout for Wikipedia: themes, contents, bookmarks, multi-language search. Free, no accounts.

## Category
Productivity (alternative: Accessibility). Languages: English (default), Hebrew, Spanish, French, German, Portuguese (Brazil), Russian, Japanese. One listing file per language: `listing.<code>.md`; all eight must be updated on every significant change (see `AGENTS.md`).

## Detailed description
Moved out so it can be pasted whole: [`descriptions/en.txt`](descriptions/en.txt) (plain text, nothing else in the file).

## Single purpose (dashboard → Privacy practices)
Restyles Wikipedia article pages into a clean reading layout (table of contents, themes, previews, bookmarks and collections, reading history, highlights and notes, reading stats) without changing the article text.

## Permission justification
- `storage`: saves your reading settings (theme, font, language), your bookmarks, collections and read-later list, your reading history with the place where you stopped, your highlights and notes, and your reading stats, in the browser. Nothing is sent to us or to any third party.
- Content script on `*://*.wikipedia.org/*`: this is the single purpose – it reads the Wikipedia article already on the page and re-lays it out. No other sites. Dates of the article's subject are read from `www.wikidata.org` with an anonymous cross-origin request (no host permission needed). When you cite an article, its revision number may be read from the same Wikipedia site.
- No remote code, no host permissions beyond that match pattern.

## Data usage disclosures (dashboard → Privacy practices)
Collected data: none of the listed categories. Tick all three certifications (no selling, no use unrelated to the single purpose, no creditworthiness use).
Note for the "Website content" category: the extension reads the page you are on locally to lay it out; it does not collect or transmit it.
Highlights, notes and reading stats stay on the device (browser storage); they are never sent anywhere.

## Privacy policy URL
Use the published `privacy.html` of the site (see `PUBLISHING.md`).

## Images
- Icon 128×128: `extension/icons/icon128.png` (inside the zip)
- Screenshots (1280×800): `store-assets/screenshots/<code>/1…5-*.png`, one set per listing language (picture credits: `store-assets/screenshots/CREDITS.md`)
- Small promo tile (440×280): `store-assets/promo/en/promo-small-440x280.png` (each language has its own in `store-assets/promo/<code>/`)
- Marquee (1400×560): `store-assets/promo/en/promo-marquee-1400x560.png`
- Microsoft Edge logo (300×300): `store-assets/edge-logo-300x300.png`
- Microsoft Edge logo (300×300): `store-assets/edge-logo-300x300.png`

## Screenshot captions
1. A clean layout with contents and infobox
2. Dark theme, tables included
3. Wide tables in the full window
4. Key points, word for word from the article
5. Your library: bookmarks, read-later, history

## What is new in 2.0.0
- Highlight text and add notes; they stay in place when the article changes
- Collections, a read-later queue you can order, and “read” marks
- Cite any article in APA, MLA, Chicago, Harvard or BibTeX
- Reading stats and a daily goal, kept only on your device
- Dark mode rebuilt: headings, tables and templates are readable on every Wikipedia colour setting
- Continue reading returns to the exact paragraph
- Library page with read-later lists and one backup file
- Wide tables in the full window, key points, black theme, new read-aloud player, clean printing
- Interface in 8 languages
