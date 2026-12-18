/* WikiLume – what is new in each version, for the what's-new page (opened after every update) and the summary in the toolbar popup.
   The texts themselves are interface strings (src/strings/<code>.js): here are only the keys, so every language has the same notes.
   Pure, see test/releases.test.js. */
(function (global) {
  'use strict';

  /** Newest first. `summary`: 3 to 5 short lines for the popup. `added`, `changed`, `fixed`: the lines of the what's-new page. */
  const RELEASES = [
    {
      version: '2.0.0',
      name: 'Clearlight',
      summary: ['rnSumHighlights', 'rnSumCollections', 'rnSumCite', 'rnSumStats', 'rnSumDark'],
      added: ['rnHighlights', 'rnCollections', 'rnCite', 'rnStats', 'rnContinue', 'rnLibrary', 'rnTables', 'rnKeyPoints', 'rnThemes', 'rnPlayer', 'rnLanguages', 'rnWhatsNew'],
      changed: ['rnVoices', 'rnCookies', 'rnPackages'],
      fixed: ['rnFixDark', 'rnFixPlace', 'rnFixNotes', 'rnFixThumbs'],
    },
  ];

  const CHANGELOG_URL = 'https://github.com/DrummingBird1/wikilume/blob/main/CHANGELOG.md';
  const SITE_URL = 'https://solvaris-website.pages.dev/';
  const DONATE = [
    ['Ko-fi', 'https://ko-fi.com/idanlights'],
    ['Buy Me a Coffee', 'https://buymeacoffee.com/solvaris'],
    ['Patreon', 'https://www.patreon.com/c/Solvaris'],
  ];
  /** The extension's page on the Solvaris site, in the interface language when the site has it. */
  const siteFor = (lang) => SITE_URL + (lang === 'he' ? 'he/' : '') + 'projects/wikilume/';

  /** "2.0.10" → [2, 0, 10]; anything else → null. */
  function parse(v) {
    const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(v || ''));
    return m ? m.slice(1).map(Number) : null;
  }

  /** -1, 0 or 1. Versions that cannot be read count as older than any real one. */
  function compare(a, b) {
    const x = parse(a);
    const y = parse(b);
    if (!x || !y) return x ? 1 : y ? -1 : 0;
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
    return 0;
  }

  /** The notes for `version`, or for the newest release before it (a patch without its own notes shows the last ones). */
  function forVersion(version) {
    return RELEASES.find((r) => compare(r.version, version) <= 0) || RELEASES[RELEASES.length - 1];
  }

  /** What the background page does when the browser reports an install or update. Pure, so the rule is tested without a browser.
      Returns null (nothing to do) or { page: 'welcome' | 'update', version, from }. A reload in development (same version) opens nothing. */
  function onInstalled(details, current) {
    if (!details) return null;
    if (details.reason === 'install') return { page: 'welcome', version: current, from: '' };
    // only a move to a newer version (patches included); a downgrade or a reload of the same version opens nothing
    if (details.reason === 'update' && details.previousVersion && compare(String(details.previousVersion), current) < 0) {
      return { page: 'update', version: current, from: String(details.previousVersion) };
    }
    return null;
  }

  global.WF = global.WF || {};
  global.WF.releases = { RELEASES, CHANGELOG_URL, DONATE, siteFor, parse, compare, forVersion, onInstalled };
})(typeof globalThis !== 'undefined' ? globalThis : self);
