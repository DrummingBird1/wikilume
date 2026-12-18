# Roadmap

Source of truth for where WikiLume stands and what is next. Details live in `docs/BACKLOG.md` (open work, risks), `docs/ARCHITECTURE.md` and
`CHANGELOG.md`. This file only lists what is known; anything not decided is written as an open question, not as a plan.

Last updated: 2026-12-16.

## Current state
- **1.1.1** is the released version in the Chrome Web Store, **1.1.0** on addons.mozilla.org. The repository is public (MIT); the project site
  and privacy policy are on GitHub Pages.
- **2.0.0 "Clearlight"** is built, tested and packaged for Chrome, Edge and Firefox, and not released. What is in it: `CHANGELOG.md`.
- Store texts and screenshots exist in 8 languages, and so does the interface.

## Next
1. Manual checks before the release (`docs/BACKLOG.md`).
2. Release 2.0.0: merge, tag, upload to the stores, publish the site.
3. Watch reviews and issues; a 2.0.1 for what real use turns up.

## Ideas (not committed, no date)
- Highlights and notes on the anchors that "continue reading" uses.
- A Hebrew summary on the device, if its quality can be shown.
- "Ask about this article" via Chrome's Prompt API.

## Rules that shape any plan
Free, no accounts, no telemetry, only Wikipedia/Wikimedia traffic, only the `storage` permission, Wikipedia's own article DOM kept, an interface in 8 languages with RTL, CC BY-SA attribution. Every significant change updates all 8 store listings (`AGENTS.md`).

## Open questions
- Is a listing in the Microsoft Edge store wanted together with 2.0.0?
- Which of the ideas above should come next?

## Tracking
- A private Artifact mirrors this file. No Trello board was created for this project (the workspace is at its open-board limit).
