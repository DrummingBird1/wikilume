# Changelog

## 2.0.0 – Clearlight (not released yet)

### Fixed
- Headings could not be read in the dark theme on live articles: Wikipedia's own heading colour won over ours. They also get our size and spacing back.
- Tables, templates and notes with their own light colours are readable in the dark themes, whatever colour setting the reader has on Wikipedia.
- Links to a section or a note stop below the header instead of under it or well above it.
- Bookmarks made from pages that use Wikimedia's new thumbnail address keep their picture.
- Changing the font, the size or the window width keeps the line you were reading in place.
- A reload keeps the reading position, also when the address names a section.
- Centuries BCE are no longer read as years in the timeline.
- The toolbar popup's tabs are announced as tabs to screen readers (they said "pressed").
- Exported files are named with your own date, not the UTC date.
- The button back to the reader floats in the corner of the original view again. On live articles it was an unstyled button below the end of the page.

### New
- **Highlights and notes:** select text to highlight it in four colours or add a note. They are found again on the same words after the article is edited. A list per article, a Highlights tab in the library with search, and export as Markdown. Single keys: `h` highlights the selection, `n` adds a note.
- **Collections:** bookmarks in collections of your own, a read-later queue with its own order, and "read" marks.
- **Cite this article:** APA, MLA, Chicago, Harvard and BibTeX, pointing to the exact revision you read, with today's date, copied in one click (`c`).
- **Reading stats:** time read (only while an article is in front and in use), articles per week, streaks, a yearly summary and an optional daily goal. Kept on your device only; it can be switched off and cleared.
- **What's new:** every update opens a page that says what changed, in the interface language, and the toolbar popup shows a short summary until you close it. A first install opens a welcome page. The popup, the library and that page link to the developer's website and donation pages (plain links, opened only on click).
- The backup file also holds highlights, notes and reading stats. Restoring it adds collections, the read-later place and read marks to bookmarks you already have, and leaves history and stats out while you have them switched off.
- **Continue reading** returns to the paragraph where you stopped, also after the article was edited.
- **Library page:** bookmarks, read-later and history with search and sorting, one backup file for everything, export as a Markdown list.
- **Wide tables** open in the full window; where the table allows it, the header row and the first column stay in view. Formulas can be copied as LaTeX.
- **Key points:** sentences taken word for word from the article, each linked to its place. No AI.
- **Themes** "Black" and "As on Wikipedia"; line spacing, justified text and a focus mode.
- **Read-aloud player:** pause, previous and next paragraph, speed, voice.
- **Notes** stay open when clicked, with a link to the note itself.
- **Printing** gives a clean black-on-white page.
- **Interface in 8 languages:** English, Hebrew, Spanish, French, German, Portuguese (Brazil), Russian, Japanese.
- Timeline: decades, ranges and years BCE; one value for each Wikidata fact.
- The optional on-device summary can also be written in German and French.
- Single-key shortcuts can be switched off.

### Changed
- A new icon: the W, bolder and rounder, with a point of light above it. The header logo, the store pictures and the site use it too.
- The article's description, dates and links are read from the page itself, so opening an article normally sends no extra data request.
- Read-aloud uses only voices installed on the device; voices that send the text to a server are left out.
- Data requests to Wikimedia carry no cookies.
- Requests to Wikimedia name the extension, as Wikimedia asks, and wait when its servers ask for it.
- Three packages: Chrome, Edge and Firefox.
- The store descriptions in all eight languages follow one layout, with links to the WikiLume page, the Solvaris site, the privacy policy, support and the donation pages.

Bookmarks, history and settings from 1.x are kept. The interface strings added in this version were machine-translated from English for the seven other languages.

## 1.1.1 – 2026-12
- Website links updated; more reliable browser checks.

## 1.1.0 – 2026-11-16
- Keyboard shortcuts and the `Alt+Shift+W` command, reading history, dates from Wikidata, a permanent Firefox add-on id.

## 1.0.0 – 2026-11-10
- First release in the Chrome Web Store.
