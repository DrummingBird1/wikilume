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

### New
- **Continue reading** returns to the paragraph where you stopped, also after the article was edited.
- **Library page:** bookmarks, read-later and history with search and sorting, one backup file for everything, export as a Markdown list.
- **Wide tables** open in the full window; the header row stays in view, and where the table allows it the first column too. Formulas can be copied as LaTeX.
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
- The article's description, dates and links are read from the page itself, so opening an article normally sends no extra data request.
- Read-aloud uses only voices installed on the device; voices that send the text to a server are left out.
- Data requests to Wikimedia carry no cookies.
- Requests to Wikimedia name the extension, as Wikimedia asks, and wait when its servers ask for it.
- Three packages: Chrome, Edge and Firefox.

Bookmarks, history and settings from 1.x are kept.

## 1.1.1 – 2026-12
- Website links updated; more reliable browser checks.

## 1.1.0 – 2026-11-16
- Keyboard shortcuts and the `Alt+Shift+W` command, reading history, dates from Wikidata, a permanent Firefox add-on id.

## 1.0.0 – 2026-11-10
- First release in the Chrome Web Store.
