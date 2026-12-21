# Publishing to the stores (Chrome, Firefox, Edge)

Everything the store asks for is in this folder. What is left needs the owner (account, payment, name decision, URLs).

## What is ready
| Item | File |
|---|---|
| Extension packages | `npm run pack` → `dist/chrome/`, `dist/edge/`, `dist/firefox/`, one zip each (SHA-256 is printed) |
| Icon 128×128 | `extension/icons/icon128.png` (in the zip) |
| 5 screenshots 1280×800 per listing language | `store-assets/screenshots/<code>/` (that language's own Wikipedia and interface; regenerate with `npm run screenshots`, needs internet). Pictures come only from Wikimedia Commons; credits in `store-assets/screenshots/CREDITS.md` |
| Small promo tile 440×280 and marquee 1400×560, one pair per language | `store-assets/promo/<code>/promo-*.png` |
| Edge store logo 300×300 | `store-assets/edge-logo-300x300.png` |
| **Detailed description per language, paste-ready** (plain text, the whole file is the description) | `store-assets/descriptions/<code>.txt` for `en`, `he`, `es`, `fr`, `de`, `pt-BR`, `ru`, `ja` |
| Notes per language (name, short description, category; no description text) | `store-assets/listing.<code>.md`; name and short description also in `extension/_locales/<code>/messages.json` |
| Single purpose, permission reasons, data disclosures | `store-assets/listing.en.md` |
| Privacy policy page (EN/HE), changelog page and project site | `site/` (build with `npm run site`; the policy text is `docs/PRIVACY.md` and `docs/PRIVACY.he.md`) |
| Name research | `store-assets/NAME-CHECK.md` |

## What the owner has to do
- **Publisher name**: `Solvaris`, in every store (Chrome Web Store, Firefox, Edge). The owner changes it in the store accounts.
- **AI disclosure**: every description in `descriptions/` and both READMEs say the extension was built with the help of AI and reviewed by the developer; keep that wording (say "tested" only where real tests are documented). Do not post it to communities that ban AI-built projects.

1. **Name**: WikiLume was chosen (the old name WikiFree clashed with wikifree.com; see `NAME-CHECK.md`). Search the Web Store and a trademark registry by hand before submitting.
2. **Developer account**: the owner already has one. Open https://chrome.google.com/webstore/devconsole.
3. **Site is published** (GitHub Pages, built and deployed from `main` by `.github/workflows/pages.yml` when `site/` or one of its sources changes): https://drummingbird1.github.io/wikilume/ . Privacy policy URL for the dashboard: https://drummingbird1.github.io/wikilume/privacy.html . Repository: https://github.com/DrummingBird1/wikilume .
4. **Store URL**: done. The site's install button points at the live listing (`STORE_URL` was replaced in `scripts/build-site.js`). If the listing address ever changes, edit it there, run `npm run site` and push to `main`.
5. **License**: MIT, see `LICENSE` (done).
6. **Test by hand in a normal Chrome**: load unpacked, open real articles. See the checklist in `docs/BACKLOG.md` (automated runs need Chrome for Testing because branded Chrome ignores `--load-extension`; a hand check in the owner's own Chrome is still worth doing).
7. **Run the gate**: `npm run verify && npm run e2e && npm run pack && npm run check-store`. `check-store` fails until the placeholders are replaced.

## Dashboard walkthrough
1. Add new item → upload `dist/chrome/wikilume-<version>-chrome.zip`.
2. **Store listing**: description from `descriptions/en.txt` (default language), then add each other language (he, es, fr, de, pt-BR, ru, ja) and paste its `descriptions/<code>.txt` (name and short description are filled from the package's `_locales`); category Productivity; upload icon, screenshots, small tile and marquee; add the privacy-policy URL and the website URL.
3. **Privacy practices**: single purpose and permission reasons from `listing.en.md`; no remote code; data collected: none; tick the three certifications.
4. **Distribution**: Public, all regions, free.
5. Submit for review. First reviews of a new developer account typically take from a few days up to a few weeks; the in-page content script on `*.wikipedia.org` is a "specific host" pattern, not "all sites", which keeps review simple.

## Firefox (addons.mozilla.org)
Upload `dist/firefox/wikilume-<version>-firefox.zip` as a new version of the existing add-on (the id in the package must stay the same). No source
code upload is needed: nothing is minified or generated. Release notes: "What is new" in `listing.<code>.md`. Description and screenshots as
for Chrome. Data collection: none (the package declares it).

## Microsoft Edge (Partner Center)
Upload `dist/edge/wikilume-<version>-edge.zip`. Description from `descriptions/<code>.txt`, logo `edge-logo-300x300.png`, promo tile 440×280 of that language (`promo/<code>/`),
large tile 1400×560, screenshots 1280×800. Single purpose, permission reasons and privacy answers as for Chrome.

## Store form fields (the same addresses in every store)
The Website field is WikiLume's own site (the owner's choice); a listing in Hebrew, where the store keeps one per language (Edge), uses
https://drummingbird1.github.io/wikilume/he/ . The descriptions in `descriptions/<code>.txt` keep their own Links section (support, privacy policy,
the Solvaris page and the donation pages); `tests/descriptions.test.js` checks that every language has its file, every link, the section
order and no Markdown.

| Field | Chrome Web Store | Microsoft Edge (Partner Center) | Firefox (AMO) | Address |
|---|---|---|---|---|
| Website | Store listing → Official URL / Homepage URL | Store listings → Website | Homepage | https://drummingbird1.github.io/wikilume/ |
| Support | Store listing → Support URL | Store listings → Support contact info | Support site | https://github.com/DrummingBird1/wikilume/issues |
| Privacy policy | Privacy practices → Privacy policy URL | Properties → Privacy policy URL | Privacy policy (paste the page text, or link it in the description) | https://drummingbird1.github.io/wikilume/privacy.html |

The description files are plain text with emoji headings and `•` bullets, so they paste unchanged into all three stores (AMO keeps the line
breaks and makes the addresses links). Limits: Edge 10,000 characters, Chrome 16,000; every file stays under 10,000.

## Every later release
Bump `extension/manifest.json` and `package.json` together, `npm run verify && npm run e2e && npm run pack`, upload the new zip, add notes. Keep the privacy policy, permissions text, screenshots and **all eight listings** in step with the code (`check-store` guards the permission list and that every listing exists and matches `_locales`).
