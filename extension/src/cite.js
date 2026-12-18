/* WikiLume – "Cite this article": the article as a reference in five common styles, pointing to the exact revision that was read.
   The styles are written the way their English style guides show them (English month names), which is what most journals expect.
   Pure, see test/cite.test.js. */
(function (global) {
  'use strict';

  const STYLES = ['apa', 'mla', 'chicago', 'harvard', 'bibtex'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MLA_MONTHS = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];

  /** A date in the reader's own time zone (the access date), or a revision time stamp in UTC. null when it is no date. */
  function parts(d, utc) {
    const x = d instanceof Date ? d : new Date(d);
    if (!d || isNaN(x)) return null;
    return utc ? { y: x.getUTCFullYear(), m: x.getUTCMonth(), d: x.getUTCDate() } : { y: x.getFullYear(), m: x.getMonth(), d: x.getDate() };
  }

  /** The address of the revision when its id is known, else of the article. */
  function urlOf(info) {
    // the page's own name (info.key) when known: the shown title can differ (a script variant such as sr-el, or a display title)
    const title = String(info.key || info.title || '').replace(/ /g, '_');
    if (info.revid) return 'https://' + info.host + '/w/index.php?title=' + encodeURIComponent(title) + '&oldid=' + info.revid;
    return 'https://' + info.host + '/wiki/' + encodeURIComponent(title);
  }

  // BibTeX field text inside "…": braces, backslash and the special characters escaped, the quote mark and ~ ^ in braces
  const bib = (s) => String(s).replace(/[\\{}]/g, (c) => '\\' + c).replace(/[%&$#_]/g, (c) => '\\' + c)
    .replace(/"/g, '{"}').replace(/~/g, '{\\textasciitilde}').replace(/\^/g, '{\\textasciicircum}');

  /**
   * info: { title, host, revid?, edited? (time stamp of the revision), accessed (Date) }. Returns the citation as plain text.
   * Without a revision date the styles that need one use "n.d." (APA, Harvard) or leave it out.
   */
  function cite(info, style) {
    const title = String(info.title || '').trim();
    const url = urlOf(info);
    const ed = parts(info.edited, true);
    const ac = parts(info.accessed || new Date(), false) || parts(new Date(), false);
    const long = (p) => MONTHS[p.m] + ' ' + p.d + ', ' + p.y; // May 3, 2026
    const dmy = (p) => p.d + ' ' + MONTHS[p.m] + ' ' + p.y; // 3 May 2026
    switch (style) {
      case 'apa':
        return title + '. (' + (ed ? ed.y + ', ' + MONTHS[ed.m] + ' ' + ed.d : 'n.d.') + '). In Wikipedia. ' + url;
      case 'mla':
        return '“' + title + '.” Wikipedia, Wikimedia Foundation' + (ed ? ', ' + ed.d + ' ' + MLA_MONTHS[ed.m] + ' ' + ed.y : '') + ', ' + url + '. Accessed ' + ac.d + ' ' + MLA_MONTHS[ac.m] + ' ' + ac.y + '.';
      case 'chicago':
        return '“' + title + '.” Wikipedia.' + (ed ? ' Last modified ' + long(ed) + '.' : '') + ' Accessed ' + long(ac) + '. ' + url + '.';
      case 'harvard':
        return 'Wikipedia (' + (ed ? ed.y : 'n.d.') + ') ' + title + '. Available at: ' + url + ' (Accessed: ' + dmy(ac) + ').';
      case 'bibtex': {
        const key = 'wiki:' + (title.replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '').slice(0, 40) || 'article') + (info.revid ? '_' + info.revid : '');
        return '@misc{' + key + ',\n'
          + '  author = "{Wikipedia contributors}",\n'
          + '  title = "' + bib(title) + ' --- {Wikipedia}{,} The Free Encyclopedia",\n'
          + (ed ? '  year = "' + ed.y + '",\n' : '')
          + '  url = "' + url + '",\n'
          + '  note = "[Online; accessed ' + dmy(ac) + ']"\n'
          + '}';
      }
      default:
        return '';
    }
  }

  global.WF = global.WF || {};
  global.WF.cite = { STYLES, urlOf, cite };
})(typeof globalThis !== 'undefined' ? globalThis : window);
