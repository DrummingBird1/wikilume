# Backlog

Open work, known risks and decisions waiting for the owner. Update this file when you finish or discover something. What changed in each
version is in `CHANGELOG.md`.

## Before releasing 2.0.0
- [ ] **By hand in a real browser, with the package installed** (not covered by the automated checks):
  - a logged-in session, also with an older skin (Vector legacy, Timeless, Monobook)
  - the optional on-device summary with the real model (the checks use a stand-in)
  - printing on paper; a screen reader; read-aloud with the voices of a real system
  - `Alt+Shift+W` and rebinding it; history and reading place after a browser restart
- [ ] The upgrade from 1.1.1 was checked in Chromium and Edge with a filled profile; from 1.1.0 in Firefox it was not.
- [ ] Publish the site together with the release: the privacy policy changed (reading place, backup, `Api-User-Agent`).
- [ ] Paste the eight descriptions and upload the new screenshots in each store.
- [ ] By hand: highlights on real articles with many templates, in RTL, and with a screen reader; the what's-new page after a real
  store update (the automated check installs the new files over 1.1.1 through the browser's DevTools pipe).
- [ ] The interface text added in 2.0.0 is machine-translated in seven languages.

## Open
- [ ] `tests/e2e/chrome-return.js` can fail now and then on a very busy machine (it waits for real scrolling). Rerun it alone before looking
  for a cause in the code.
- [ ] CI runs only `npm run verify`; the browser checks are run by hand.
- [ ] Ideas from the 2.0 plan that were not built: a dyslexia-friendly font, a reading ruler, the sentence being read highlighted
  during read-aloud, the same article in another language side by side.
- [ ] `extension/src/content.js` is still large. Storage, colours, requests, tables and text logic are in their own files; panels, player and lightbox
  could follow.
- [ ] Trademark registry search for "WikiLume" (USPTO, EUIPO, Israel Patent Office); see `store-assets/NAME-CHECK.md`.
- [ ] The site has only the Chrome install button: add Edge and Firefox to `STORES` in `scripts/build-site.js` once their listing addresses exist.

## Decided
- **License:** MIT (`LICENSE`), holder DrummingBird1. Wikipedia text stays CC BY-SA 4.0.
- **Hosting:** public repository https://github.com/DrummingBird1/wikilume, site on GitHub Pages.
- **Store release:** published 2026-11-10 (see `AGENTS.md` for the listing URL). Later releases: `AGENTS.md` → "Releasing a new version".

## Known limitations
- Only the article namespace is restyled, so the list pages that Spanish Wikipedia keeps under `Anexo:` look as usual.
- Key points and the timeline are heuristics: they pick sentences, they do not understand them. The timeline can miss events or pick a date
  that belongs to a book or a source.
- The on-device summary needs a recent desktop Chrome; whether it can read articles in languages it does not write (Hebrew) was not checked.
- When the browser blocks site data, the original view opens as `?action=view`; the shortcut and the pill do not lead back from there, the browser's Back does.
- Read-aloud in Firefox on Linux was not checked: voices that the browser does not mark as local are refused.
- Read-aloud needs an installed on-device voice for the language of the article; online voices are refused on purpose.
- Very colourful tables are inverted in the dark themes, so their colours shift.
- Other Wikimedia sites are excluded on purpose. The manifest still leaves `m.wikipedia.org` out, but since 2026 Wikipedia sends those
  addresses to the main one and serves phones the mobile skin (Minerva) there; the reader takes that page over too (checked with the
  canary on a phone-sized English and Hebrew page). Firefox for Android itself was not tried.
- A page left open while the extension updates cannot save any more; a click on our controls says to reload it.
- Storage use is not watched: past the 10 MB of `storage.local` (thousands of long notes), saving would fail. There is no `unlimitedStorage`, by choice (least privilege).
- Bookmarks and history do not sync between devices (`storage.sync` quotas are too small); the backup file moves them.

## Ideas
- A Hebrew summary through on-device translation (left out of 2.0.0: the quality was not checked).
- A link to Wikipedia's own notices for logged-in readers.
- "Ask about this article" via Chrome's Prompt API.
