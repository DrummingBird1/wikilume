# Architecture

How WikiLume works and why it is built this way. Read this before changing `extension/src/content.js`.

## Page takeover (the core idea)
WikiLume does **not** re-fetch or re-render the article. The content script runs at `document_start`, and when the page is a normal
article it keeps Wikipedia's rendered DOM and swaps only the surroundings:

1. **URL gate** (`quickGate`): `/wiki/<Title>` or `/w/index.php?title=…` without `action`, `oldid`, `diff`, `printable`, `redirect`,
   `search`… Otherwise the script exits and the page is untouched.
2. `html.wf-pending` hides `<body>` so there is no flash of the old skin (a 6 s safety timer always removes it).
3. Settings are loaded (`chrome.storage.sync`), `data-wf-theme` etc. are set on `<html>`, then we wait for DOM ready.
4. `init()` verifies this really is an article (`body.ns-0`, `#mw-content-text` with `.mw-parser-output`, `#firstHeading`, not the main
   page) and builds our layout. If anything fails it returns false and the original page stays.
5. **Point of no return:** existing `<body>` children get class `wf-hide` (hidden, never removed, so MediaWiki scripts do not throw),
   `html.wf-on` is set, `#wf-root` is appended, and `#mw-content-text`, the lead infobox and `#catlinks` are **moved** into it.
   Moving `#mw-content-text` itself (not a copy) keeps MediaWiki's `wikipage.content` hooks, collapsibles and gadgets working.
   If this step throws, we set a bypass flag and reload.
6. **Bypass:** "Original view" sets `sessionStorage['wf-bypass']` and reloads; a floating pill brings the reader back.

## Modules
The content scripts load in the order of `extension/manifest.json`. Everything attaches to `globalThis.WF`.

| File | Job | DOM |
|---|---|---|
| `extension/src/i18n.js`, `extension/src/strings/<code>.js` | settings, defaults, language choice; one file of strings per interface language | no |
| `extension/src/bookmarks.js`, `extension/src/history.js`, `extension/src/backup.js` | stored data, import checks, one backup file | list rendering only |
| `extension/src/theme.js` | which theme applies, Wikipedia's own colour classes, contrast repair | yes |
| `extension/src/wiki-dom.js` | **the only place that knows Wikipedia's selectors**; facts read from the page (title, description, dates, languages, lead image) | reads |
| `extension/src/api.js` | every request: allowed hosts, at most 3 at a time, cache, abort, `Retry-After`, `Api-User-Agent` | no |
| `extension/src/anchor.js` | describes a place in an article and finds it again | `collect` only |
| `extension/src/wide.js` | wide tables and formulas | yes |
| `extension/src/timeline.js`, `extension/src/wikidata.js`, `extension/src/keypoints.js`, `extension/src/summary.js` | text in, data out | no |
| `extension/src/voices.js` | which voices may read aloud: on-device ones only | no |
| `extension/src/notes.js` | highlights and notes: storage, matching a saved quote in the text again, Markdown | no |
| `extension/src/highlights.js` | the selection toolbar, `<mark>` elements over Wikipedia's own text nodes, the note editor and panel | yes |
| `extension/src/cite.js` | citations in five styles from title, host, revision and dates | no |
| `extension/src/stats.js` | reading time per day, streaks, weeks, the year, the daily goal | no |
| `extension/src/releases.js` | release notes, when the what's-new page opens, the developer's and donation links | no |
| `extension/src/content.js` | the reader itself: puts the above together | yes |
| `extension/src/background.js` | the keyboard command, opening the library, opening the what's-new page on install and update, writing the reading-time ticks of all tabs one at a time | no |

`extension/library/` and `extension/whatsnew/` are extension pages, `extension/popup/` the toolbar popup; they use the storage modules above.

## Layout
`#wf-root` contains the sticky header, a CSS grid (`.wf-layout`: TOC, hero, article, aside, footer) and floating UI (back-to-top,
hover card, lightbox). Grid areas change at 1280px (infobox moves under the title as a collapsible "quick facts" card) and 1000px
(TOC becomes a drawer). Direction follows the page (`html[dir]`); UI text follows the UI language, so popovers keep the page
direction for placement and set `dir` on their content.

## Data and storage
| What | Where | Notes |
|---|---|---|
| Settings | `chrome.storage.sync`, keys = `WF.DEFAULTS` | live via `onChanged`; `enabled`/`uiLang` reload the page |
| Bookmarks | `chrome.storage.local`, one key per bookmark `bm:<host>|<Title>` | no read-modify-write races between tabs; imports are re-validated (only `*.wikipedia.org`, only thumbnails from Wikimedia's image hosts) |
| Read later | the same bookmark, with `lists: ['later']` | 1.x ignores the field |
| Reading history | `chrome.storage.local`, one key per article `hist:<host>|<Title>` = `{title, ts, pct, anchor}` | newest 200 kept; setting `history` turns it off; entries are re-validated before anything links to them |
| Reading place | `anchor` in the history entry: section id, number of the block, FNV hash of its first 48 characters, fraction | no article text is stored; after an edit the hash is looked for nearby, then the section, then the percentage |
| Collections, read marks, queue | the same bookmark: other names in `lists`, `done` (time), `order` (place in the read-later queue) | 1.x ignores the fields |
| Highlights and notes | `chrome.storage.local`, one key each `hl:<host>|<Title>|<id>` = `{quote ≤600, prefix ≤32, suffix ≤32, note ≤2000, color, anchor}` | the quote with a few characters around it is what finds it again; the anchor (as for the reading place) only says where to look first. Not stored when highlighting is off |
| Reading stats | `chrome.storage.local`, one key per day `stat:YYYY-MM-DD` = `{ms, a: [host|Title…]}` | about 400 days kept; time counts only while the tab is visible and was used in the last 90 s (or reads aloud); setting `stats` turns it off; tabs send their ticks to the background script, which writes them one after another (a read-add-write from two tabs at once would lose one) |
| Update note | `chrome.storage.local` `whatsNew` = `{version, from, open}` | written on update by the background script; the popup shows the summary while `open` |
| Bypass flag | `sessionStorage` | per tab, per wiki origin |

Outside the extension (mock page tests) `i18n.js` and `bookmarks.js` fall back to `localStorage` or memory.

## Network
- Opening an article sends **no** request of ours: title, description, last edit, languages and lead image are read from the page.
- On demand, same wiki: `/w/rest.php/v1/search/title` (search), `/api/rest_v1/page/summary/<Title>` (hover cards). Same-origin, so no
  CORS and no host permissions.
- Wikidata, when the timeline opens: `wbgetentities` with `origin=*` for the article's item id. Only the id is sent. Failures leave the
  text timeline as it is.
- Other wikis (multi-language search): action API with `origin=*` (anonymous CORS).
- Citing: the revision id is read from the page's "Permanent link"; only if it is missing, one action API query (`prop=revisions`,
  same wiki) when the cite panel opens.
- The what's-new page, the popup and the library link to the developer's website and three donation pages. They are plain links
  without parameters, opened only by a click; nothing is fetched from them.
- Every request goes through `extension/src/api.js`, which refuses other hosts, sends no cookies and sends `Api-User-Agent: WikiLume/<version> (<repository>)`, as
  Wikimedia's policy asks.

## Decisions worth knowing
- **Own i18n dictionary, not `chrome.i18n`:** the UI language is user-selectable and independent of the browser locale.
- **Dark mode:** Vector 2022 has its own night mode (`skin-theme-clientpref-*` on `<html>` and Codex colour variables). For the dark
  themes we set the night class, so templates that know night mode colour themselves, and put the reader's own class back when we let go of
  the page. Boxes with fixed light colours get `.wf-inv` (`filter: invert(1) hue-rotate(180deg)`, pictures inverted back). Last,
  `WF.theme.repair` measures the remaining text in idle time and gives unreadable text a readable ink.
- **Specificity:** Wikipedia's style sheets load after ours. A rule that must win over a Wikipedia selector of the same weight starts with
  `#wf-root`. This is how dark headings were lost in 1.x: `.mw-heading h2 { color: inherit }` tied with ours and came later.
- **Fragments:** Vector's `scroll-padding-top` is reset; every target has a `scroll-margin-top` of the header's height (`HEAD_OFFSET`).
- **Reading place:** found by binary search over the article's blocks, skipping hidden ones (`WF.anchor.firstBelow`). The same place is
  restored after a change of font, size or width.
- **Printing:** `beforeprint` switches to light, opens Quick facts and closed boxes; `@media print` removes the interface.
- **Hover previews:** our `mouseover` listener runs in the capture phase on `#wf-root` and calls `stopPropagation` on article links
  so Wikipedia's own page-preview popups (bound on the link) do not appear twice. The link's `title` is stripped while our card is
  open and restored afterwards.
- **Lightbox:** image links (`a.image`, `a.mw-file-description`) are intercepted in the capture phase. The large URL is the largest
  standard Wikimedia width (1920/1280/960/500) not exceeding `data-file-width`; on error it falls back to the thumbnail.
  Ctrl/Cmd/Shift/middle clicks are left alone.
- **Key points:** `extension/src/keypoints.js` scores whole sentences (position, the article's frequent words, words of the title; one per section) and shows them
  unchanged, each with a link to its block. No model is involved.
- **Summary:** optional extra in the same panel. `extension/src/summary.js` wraps Chrome's `Summarizer` API (on-device, free): `check()` first, then
  an explicit click when the model has to be downloaded, then streaming. Output is rendered as text only. It writes en, es, ja, de and fr;
  for other languages it is asked for English.
- **Timeline:** `extension/src/timeline.js` splits prose into sentences, finds the first plausible date (a year 1000–2099, a decade, a range, a year BCE), scores it (position,
  preceding preposition, quantity words such as "more than"), caps events per section, and sorts chronologically. Pure functions.
- **Timeline + Wikidata:** `extension/src/wikidata.js` turns birth/death/founding/start/end/point-in-time claims into events marked `source: 'wikidata'`, one value for each property; `mergeEvents` puts them in front of text events of the same year.
- **Shortcuts:** in-page keys live in `wireKeys()`; the `toggle-reader` command (Alt+Shift+W) goes through `extension/src/background.js`, a stateless service worker that only messages the active tab. Firefox gets it as an event page (`background.scripts`, see `scripts/pack.js`).
- **Cover photo:** shown only when the article's lead image is a landscape photo (width/height ≥ 1.25); portrait lead images stay a small
  picture beside the title (when there is no infobox).
- **Search languages:** chosen in a popover on the search box (`searchLangs`), merged round-robin after this wiki's results.

## Testing strategy
1. `npm run check` – static checks (syntax, references, strings, shipped files known to git, no HTML writing).
2. `npm test` – unit tests of the pure modules.
3. `npm run e2e` – headless Chromium or Edge with the unpacked extension against the mock site: `chrome-fidelity` (colours, fragments,
   tables, printing), `chrome-features`, `chrome-bookmarks`, `chrome-return` (reading place, library, backup), `chrome-access` (keyboard,
   focus, languages), `chrome-upgrade` (a profile from 1.1.1 opened with this version; needs that commit in the clone).
4. `npm run e2e:firefox` – the Firefox package in a real Firefox over WebDriver BiDi.
5. `npm run canary` – by hand: live articles; contrast, overflow, layout shift, fragments, requests.
6. By hand before a release: checklist in `docs/BACKLOG.md`.

## Highlights
A highlight is stored as the quoted text plus up to 32 characters before and after it, and the anchor of its paragraph. To draw it
again, `notes.locate()` searches the paragraphs nearest the anchored one first, and within a paragraph takes the occurrence whose
surroundings match best, so an edit elsewhere in the article does not move it. Words that are gone are listed as lost in the panel, never guessed. The
marks are `<mark class="wf-hl">` elements around Wikipedia's own text nodes (split where needed); the text and the article DOM
otherwise stay as they were. All marks are removed and drawn again when the stored highlights change.

## What's new
`chrome.runtime.onInstalled` decides through `WF.releases.onInstalled()`: an install opens `extension/whatsnew/whatsnew.html?welcome=1`, an
update from another version opens `whatsnew.html?from=<old>` and sets `whatsNew` for the popup; the same version (a development
reload) opens nothing. Every release adds an entry to `RELEASES` in `extension/src/releases.js` with string keys for the summary (3 to 5
lines), what was added, changed and fixed; a patch without its own entry shows the notes of its minor version.
