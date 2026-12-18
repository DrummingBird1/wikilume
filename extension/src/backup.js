/* WikiLume – one file with everything the extension keeps: bookmarks, reading history, highlights and notes, reading stats and settings. Used by the library page.
   Nothing is uploaded; the file goes where the reader saves it. A file is untrusted input: every entry is validated on the way in. */
(function (global) {
  'use strict';

  const WF = global.WF;

  async function exportAll() {
    const [bookmarks, history, notes, stats, settings] = await Promise.all([WF.bookmarks.list(), WF.history.list(), WF.notes.list(), WF.stats.all(), WF.loadSettings()]);
    return JSON.stringify({ app: 'WikiLume', version: 2, exported: new Date().toISOString(), bookmarks, history, notes, stats, settings }, null, 2);
  }

  /** Reads version 1 (bookmarks only) and version 2 files. Adds what is missing and never removes anything. Settings are left alone
      unless `withSettings`. History and stats are skipped while
      the reader has them switched off. Resolves with { added, skipped, updated, history, notes }. Reading stats are merged day by day (the longer time wins). */
  async function importAll(text, withSettings) {
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      throw new Error('invalid');
    }
    const result = await WF.bookmarks.importJSON(text); // rejects what is not ours
    if (withSettings && data && data.settings) await WF.saveSettings(WF.cleanSettings(data.settings));
    const on = await WF.loadSettings(); // history or stats the reader switched off stay off: the file does not bring them back
    result.history = on.history !== false && data && Array.isArray(data.history) ? await WF.history.merge(data.history) : 0;
    result.notes = data && Array.isArray(data.notes) ? await WF.notes.merge(data.notes) : 0;
    if (on.stats !== false && data && data.stats && typeof data.stats === 'object' && !Array.isArray(data.stats)) await WF.stats.merge(data.stats);
    return result;
  }

  const esc = (s) => String(s).replace(/([\\`*_[\]<>])/g, '\\$1').replace(/\s+/g, ' ');

  /** A reading list as Markdown, with the licence line Wikipedia's text asks for. */
  function toMarkdown(entries, heading) {
    const rows = entries.map((e) => '- [' + esc(e.title) + '](' + WF.bookmarks.urlFor(e).replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29')) + ') (' + e.host.split('.')[0] + ')' + (e.desc ? ': ' + esc(e.desc) : ''));
    return '# ' + esc(heading) + '\n\n' + rows.join('\n') + '\n\nText of the articles: Wikipedia, CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Authors: the history page of each article.\n';
  }

  WF.backup = { exportAll, importAll, toMarkdown };
})(typeof globalThis !== 'undefined' ? globalThis : window);
