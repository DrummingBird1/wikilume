# WikiLume – agent guide

WikiLume is a Manifest V3 browser extension (Chrome first) that replaces Wikipedia's page chrome with a clean reading layout:
table of contents, infobox column, themes, wide tables, link previews, library (bookmarks, read-later, history), reading place,
multi-language search, key points, timeline, optional on-device summary, read-aloud, cover photo, lightbox. Plain JavaScript, no build step, **no dependencies**. Reply in the language the user writes in
(the owner mostly writes Hebrew); code, comments and docs stay in English, with the README (English, `README.md`) also available in Hebrew (`docs/readme/README.he.md`).

<!-- BEGIN core-rules v2 (generated from the shared core-rules.md; do not edit by hand) -->

## Core rules (apply to every agent)

- Read this file first. If `HANDOFF.local.md` or `NOTES.local.md` exist next to it, read them too (local only, not in git).
- Never push, force-push or create remotes unless the owner explicitly asks. Work on a branch named `agent/<tool>-<topic>`; merge to `main` only through a pull request.
- Never commit or print secrets (`.env`, keys, tokens). Keep personal paths, emails and private repo names out of tracked files.
- Package managers: JavaScript uses the one the repo's lockfile shows (`npm` for `package-lock.json`, otherwise `pnpm`), Python uses `uv`. Do not switch without being asked.
- Dev servers listen on `127.0.0.1` only, unless the owner asks otherwise.
- Do not delete or overwrite user data. Move it to an archive folder or ask first, and do a dry run before bulk changes.
- Make the smallest change that solves the task. Run this project's own check and test commands (see Run and Test in this file) and say what you ran and what you could not verify.
- If you have no access to the repository (a chat-only agent), return a unified diff or complete files, and list what the owner should verify.

<!-- END core-rules -->

## Product rules (do not break these)
- **Free, no accounts, no telemetry, no third-party servers.** The only network traffic is to Wikipedia/Wikimedia APIs.
  Summaries use Chrome's on-device AI, never a paid API. Do not add analytics, remote code or tracking.
- **Keep Wikipedia's own article DOM.** We move `#mw-content-text` into our layout instead of re-rendering, so templates, math
  and gadgets keep working. Never re-implement article rendering.
- **Keep CC BY-SA attribution** (footer links to the source article and its history).
- **Least privilege.** The only permission is `storage`. Any new permission or host permission needs a written reason.
- **Interface in 8 languages, RTL must work.** Every new string goes into all files of `extension/src/strings/` (`npm run verify` enforces it).
- **Never download the AI model without an explicit click.** It is several GB (`extension/src/summary.js` asks first).

## Commands
Node 22 or newer. Nothing to install (`npm install` is not needed; `pnpm run` works the same).

| Command | What it does |
|---|---|
| `npm run verify` | **Run before saying you are done.** Static checks (`scripts/check.js`) plus all unit tests |
| `npm run check` | Syntax of every JS file, manifest and popup references, version match, no machine-specific paths |
| `npm test` | Unit tests only (`tests/*.test.js`) |
| `npm run e2e` | Starts the mock site and runs headless checks with the real extension (Chromium or Edge; set `CHROME_PATH` if it is not found, `MOCK_PORT` if 8765 is taken) |
| `npm run e2e:firefox` | Runs the Firefox package in an installed Firefox |
| `npm run canary` | By hand, needs internet: checks live articles (contrast, overflow, layout shift, fragments, requests) |
| `npm run screenshots` | By hand, needs internet: store screenshots in 8 languages, credits, promo images |
| `npm run pack` | Builds `dist/{chrome,edge,firefox}/wikilume-<version>-<browser>.zip` and prints SHA-256 (`dist/` is git-ignored) |
| `npm run icons` | Regenerates `extension/icons/` |

Load it manually: `chrome://extensions` → Developer mode → Load unpacked → the `extension/` folder (the one with `manifest.json`).

## Where things are
- The root holds only `README.md`, `LICENSE`, `CHANGELOG.md`, the agent files and `package.json` (rule R-AI-41). Everything else lives in fixed folders:
  `extension/` (what ships), `store-assets/`, `docs/` (translated READMEs in `docs/readme/`), `site/`, `scripts/`, `tests/`, and the git-ignored
  `dist/`, `archive/` and `.artifacts/` (local work files). New files go into one of these, never into the root.
- `extension/manifest.json` – the order of the content scripts matters (`i18n.js` first, `content.js` last); the module table is in `docs/ARCHITECTURE.md`
- `extension/src/content.js` – the reader: page takeover, header, search, settings, hero, panels, lightbox, previews, TTS
- `extension/src/reader.css` – all styling; scoped by `html[data-wf-theme]`, `html.wf-on`, `#wf-root`; classes start with `wf-`
- `extension/src/i18n.js` – `DEFAULTS` for settings, settings storage, search-language list; `extension/src/strings/<code>.js` – the strings
- `extension/src/wiki-dom.js` – every selector that belongs to Wikipedia; `extension/src/api.js` – every request
- `extension/src/theme.js`, `extension/src/wide.js`, `extension/src/anchor.js` – colours, wide tables, reading place
- `extension/library/` – the library page (bookmarks, read-later, history, backup)
- `extension/src/bookmarks.js` – bookmark storage, import/export, list rendering (shared with the popup)
- `extension/src/timeline.js`, `extension/src/wikidata.js`, `extension/src/keypoints.js`, `extension/src/summary.js`, `extension/src/backup.js` – pure logic, unit-tested
- `extension/popup/` – toolbar popup (bookmarks tab, settings tab)
- `tests/*.test.js` unit tests; `tests/e2e/` mock MediaWiki site + headless-Chrome checks
- `scripts/` – `check.js`, `pack.js`, `canary.js`, `make-screenshots.js`, `make-promo.js`, `make-icons.js`
- `store-assets/` – everything for the stores, in one folder (rule R-AI-40): `descriptions/<code>.txt`, `listing.<code>.md`, `screenshots/<code>/`,
  `promo/<code>/`, the store icon `icon128.png` (a copy of `extension/icons/icon128.png`, which the extension loads), the Edge logo, `PUBLISHING.md`
- `docs/ARCHITECTURE.md` – how it works and why (read before changing `content.js`); `docs/BACKLOG.md` – open work and decisions

## Conventions
- Modules are IIFEs that attach to `globalThis.WF`; no imports, no bundler. Keep new logic **pure and testable** in its own
  file when it does not need the DOM.
- Build DOM with the `h()` helper and `textContent`. Never put page or model text into `innerHTML` (the only `innerHTML` is our
  own static icon markup).
- CSS: use CSS variables for colours and logical properties (`inline-start`, `padding-inline`…) so RTL works. Wikipedia's light
  boxes are handled in dark mode by the `.wf-inv` invert trick; do not hard-code colours.
- Settings live in `chrome.storage.sync` (keys = `WF.DEFAULTS`) and apply live through `onChanged`; only `enabled` and `uiLang`
  reload the page. Bookmarks use one `chrome.storage.local` key each (`bm:<host>|<Title>`) so tabs never overwrite each other.
- Bump `extension/manifest.json` and `package.json` versions together (`npm run check` enforces it).
- No machine-specific paths, personal e-mail or private notes in tracked files (the repo may become public). Personal context
  goes in `*.local.md`, which git ignores. `npm run check` enforces the path rule.

## Testing rules
- Pure logic → add a unit test. UI behaviour → extend the matching script in `tests/e2e/` with an assertion that fails without the change.
- Tests must stay hermetic: requests to `*.wikipedia.org` are intercepted and answered locally. Never hit the real site from tests.
- The e2e mock page is hand-written to mimic MediaWiki's DOM. It does **not** replace checking real articles (other skins,
  logged-in users, odd templates); see the checklist in `docs/BACKLOG.md`.
- Some agent browsers block `wikipedia.org`. Use the mock site, and ask the owner to try real articles in their own Chrome.

## Gotchas
- `node --test <directory>` fails on Node 24; use the glob (`npm test` already does).
- Chrome 137+ only loads unpacked extensions from the command line with `--disable-features=DisableLoadExtensionCommandLineSwitch`
  (the e2e harness passes it).
- Chrome's Summarizer API writes English, Spanish, Japanese, German and French; for other languages (Hebrew too) we ask for English.
- Wikipedia's style sheets load after ours: a tie in specificity is lost. Start such rules with `#wf-root`.
- A background tab in headless Edge paints no frames, so `requestAnimationFrame` never fires there; the harness brings the tab to the front.
- Wikimedia thumbnails exist only at standard widths (500, 960, 1280, 1920) and never above the original width (`data-file-width`);
  the lightbox falls back to the small image if the large one fails.
- Wikipedia's own page-preview popups are suppressed in the capture phase on our links; do not stop other events there.

## Status
WikiLume is **published** in the Chrome Web Store (first release 2026-11-10) and the repository is **public** (MIT). Version 2.0.0 is prepared but not released.
- Store listing: https://chromewebstore.google.com/detail/wikilume-%E2%80%93-clean-wikipedi/ijfhflgjhfnjfcjhcbfhgedpmgkikdlj
- Repository and issues: https://github.com/DrummingBird1/wikilume (default branch `main`)
- Project site and privacy policy: https://drummingbird1.github.io/wikilume/ (`scripts/build-site.js` writes `site/`; `.github/workflows/pages.yml` builds and deploys it from `main`).
  Sources: the privacy policy is `docs/PRIVACY.md` and `docs/PRIVACY.he.md`, the changelog page is `CHANGELOG.md`, the pictures come from
  `store-assets/screenshots/` at build time (`site/img/` is not in git). Never rename `privacy.html`: every store links to it.
- Anything you commit is public. Keep personal notes, paths, e-mail addresses and secrets out of tracked files.
- Behaviour changes reach real users: keep permissions, `store-assets/listing.en.md`, `docs/PRIVACY.md` (and `.he.md`) and the code in step
  (`npm run check-store` guards the permission list).

## Git and releases
- Work on a branch and open a pull request into `main`; CI (`.github/workflows/ci.yml`) runs `npm run verify`. Never force-push,
  never rewrite `main`, never flip the repository between public and private.
- Pushing a branch and opening a PR for the task you were given is fine. Without the owner's explicit approval do **not** push to
  `main` directly, add or change a remote, create tags/releases, or publish a new version to the Chrome Web Store.
- Do not commit `dist/`, secrets or `.env` files. `dist/` holds only the packages to upload, one folder per browser (`dist/chrome/`,
  `dist/edge/`, `dist/firefox/`); older packages and replaced store pictures go to `archive/<version>/` (never deleted, never overwritten).
- A GitHub Pages deploy sometimes does not start after a push: `gh workflow run pages.yml --ref main` starts it by hand.
- **Store listings in 8 languages (iron rule).** The listing text exists in English, Hebrew, Spanish, French, German, Portuguese (Brazil),
  Russian and Japanese: `store-assets/descriptions/<code>.txt` (the paste-ready detailed description) and `store-assets/listing.<code>.md` (notes, short description) (`en`, `he`, `es`, `fr`, `de`, `pt-BR`, `ru`, `ja`) and the localized name/short description in
  `extension/_locales/<code>/messages.json` (`pt_BR` there). Whenever the extension changes significantly (new or removed feature, permission, network
  domain, data handling, or a big UI change), update **all eight** in the same PR; `npm run check-store` checks that they exist, fit the limits
  and still list the current permission. Keep the same structure in every language: one opening line, emoji headings with `•` bullets (reading, looks, library, tools), privacy, "new in <version>", how it works, and a links block (extension page, Solvaris site, privacy policy, support, Ko-fi, Buy Me a Coffee, Patreon). No Markdown; `tests/descriptions.test.js` checks it (rule R-AI-39).
- Definition of done: `npm run verify` passes, `npm run e2e` passes for UI changes (or say why it was not run), docs updated
  (`README.md` (English) and `docs/readme/README.he.md` (Hebrew) for user-facing changes, `docs/` for design changes), and the report states what was **not** tested.

### Releasing a new version (the upload needs the owner)
1. Bump `extension/manifest.json` and `package.json` together.
2. `npm run verify && npm run e2e && npm run pack && npm run check-store`.
3. If the UI changed, regenerate the store screenshots (`npm run screenshots`), `npm run site`, and update the listing texts and `CHANGELOG.md`.
4. Merge the PR; the owner uploads the package of each store (see `store-assets/PUBLISHING.md`).

## Working with several agents
- `CLAUDE.md`, `GEMINI.md` and `.github/copilot-instructions.md` all point back to this file; keep the real rules only here.
- Claude Code: personal permission overrides go in `.claude/settings.local.json` (git-ignored). Tell the owner which of `npm run verify` and `npm run e2e` you ran.
- Check `docs/BACKLOG.md` before starting and update it when you finish or discover something. The flow for human contributors
  is in `docs/CONTRIBUTING.md`.
- Two agents should not edit the same files at once: use a separate branch or `git worktree` per task.
- Automated e2e needs Chrome for Testing or Chromium (branded Chrome ignores `--load-extension`, and the harness stops with an
  error); set `CHROME_PATH`. The mock site leaves out its own copy of the scripts when the harness asks (a cookie), so the
  checks exercise the installed extension only. If a check fails now and then, find out why and report it. (Edge opens tabs of its own
  some seconds after its start, which hide the tested page and stop its frames; the harness closes them.)

If a `HANDOFF.local.md` exists next to this file, read it first: it is a local, untracked snapshot of the current state.
