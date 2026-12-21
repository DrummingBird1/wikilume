# Privacy policy

Last updated: 2026-12-18

## Summary

WikiLume does not collect, store on a server, sell or share any personal data. It has no account system, no analytics and no advertising. It talks only to Wikimedia's own servers.

## What the extension does with your data

- **Pages you read.** WikiLume runs on Wikipedia article pages (`*.wikipedia.org`) and re-lays out the article that your browser already loaded. The page content is processed locally in your browser and is not sent to us or to anyone else.
- **Settings.** Your choices (theme, font, text size, spacing, width, reading voice and speed, interface language, extra search languages) are stored with the browser's `storage.sync`, so your browser may sync them between your own devices through your browser account. We never receive them.
- **Bookmarks.** Saved articles and your read-later list are stored with `storage.local` on your device only.
- **Reading history.** The titles of articles you open, how far you read and the place where you stopped (the section, the paragraph number and a short checksum of its text, not the text itself), for the newest 200 articles, are stored with `storage.local` on your device only, to offer "continue reading". You can switch it off or clear it at any time. It is never sent anywhere.
- **Highlights and notes.** The words you highlight (with a few words around them, to find them again), the notes you write and where they are in the article are stored with `storage.local` on your device only. You can switch highlighting off and remove highlights at any time.
- **Reading stats.** For each day: how long you read (counted only while an article is in front and in use) and which articles you opened, for about 400 days, stored with `storage.local` on your device only. You can switch it off or clear it at any time.
- **Collections and citations.** The names of your collections and your read marks are stored with your bookmarks. A citation is made on your device; to name the revision it may read the revision number from Wikipedia.
- **After an update.** WikiLume opens a page from inside the extension that says what changed, and remembers until you close it that the popup should show a short summary. Links to the developer's website and donation pages are ordinary links that open only when you click them.
- **Backup.** When you ask for it, WikiLume writes a file with your bookmarks, reading history, highlights and notes, reading stats and settings to your computer, and reads a file you choose. The file goes nowhere else.

## Network requests

The only requests made are to Wikimedia's own servers: Wikipedia (`*.wikipedia.org`) for search suggestions, link previews, article metadata (including the revision number used in citations) and images (in the article, search results, previews, the cover, the image viewer and the small pictures beside your bookmarks, from `upload.wikimedia.org` or `thumb.wikimedia.org`), and Wikidata (`www.wikidata.org`) for the dates of the article's subject shown in the timeline (only the article's item id is sent). As Wikimedia asks of programs that use its services, requests to its data interface name the program and its version ("WikiLume/" and the version number, with the project's address); these data requests carry no cookies and no account. These requests go straight from your browser to Wikimedia, which receives them as it would from any reader and handles them under the [Wikimedia Foundation privacy policy](https://foundation.wikimedia.org/wiki/Policy:Privacy_policy). WikiLume contacts no other server.

## On-device summary

The optional summary uses the AI built into Chrome (the Summarizer API), which runs on your device. The article text is not sent to us. Chrome downloads its model once, only after you click to agree, and Chrome's own terms and privacy notice apply to that model.

## Read-aloud

Articles are read aloud by voices installed on your device. Voices that work by sending the text to a server are not offered.

## Permissions

- `storage`: to keep your settings, bookmarks, reading history, highlights and notes, and reading stats.
- Content script on `*://*.wikipedia.org/*`: to re-lay out Wikipedia articles. The extension requests no other site access.

## What we do not do

- No analytics, telemetry, crash reporting, advertising or tracking of any kind.
- No remote code: everything that runs is inside the extension package.
- No selling or transferring of user data to third parties.

## Children

The extension collects no data from anyone, including children.

## Changes

If this policy changes, the new version will be published at this address with a new date.

## Contact

Questions: [https://github.com/DrummingBird1/wikilume/issues](https://github.com/DrummingBird1/wikilume/issues)

## Not affiliated

WikiLume is an independent project. It is not affiliated with or endorsed by the Wikimedia Foundation. Wikipedia is a trademark of the Wikimedia Foundation. Article text is available under CC BY-SA 4.0.
