/* WikiLume – the contract with Wikipedia's HTML: every fact the reader takes from the page, in one place.
   When Wikipedia changes its markup, this is the file to fix; `npm run canary` checks it against live articles.
   Last checked against live pages (en, he, de, fr, ja, ar, zh, sr): 2026-12-16.
   The string parsers are pure (test/wiki-dom.test.js); facts() is the only part that reads the document. */
(function (global) {
  'use strict';

  const SEL = {
    content: '#mw-content-text',
    heading: '#firstHeading',
    output: '.mw-parser-output',
    categories: '#catlinks',
    infobox: 'table.infobox, .infobox',
    fileLink: 'a.mw-file-description',
    citation: 'sup.reference',
    citationText: '.reference-text, .mw-reference-text',
    math: 'math, .mwe-math-element',
    languages: '.interlanguage-link a[hreflang]',
    indicators: '.mw-indicators .mw-indicator',
    mainPageLink: '#n-mainpage-description a, #n-mainpage a',
    talk: '#ca-talk a',
    watch: '#ca-watch a, #ca-unwatch a',
    siteNotice: '#siteNotice',
    structuredData: 'script[type="application/ld+json"]',
  };

  // language variants that replace "wiki" in the path (zh.wikipedia.org/zh-cn/…, sr.wikipedia.org/sr-el/…)
  const VARIANT = /^(zh(-(hans|hant|cn|hk|mo|my|sg|tw))?|sr(-(ec|el|cyrl|latn))?|(kk|ku|uz|tg|iu|shi|crh|gan|ban|sh|en-x-piglatin|wuu|zgh)(-[a-z]{2,6})?)$/;

  /** "/wiki/Berlin" → { title, variant: null }; "/zh-cn/北京" → { title, variant: "zh-cn" }; anything else → null. */
  function parsePath(pathname) {
    const m = String(pathname || '').match(/^\/([^/]+)\/(.+)$/);
    if (!m) return null;
    const variant = m[1] === 'wiki' ? null : VARIANT.test(m[1]) ? m[1] : undefined;
    if (variant === undefined) return null;
    try {
      return { title: decodeURIComponent(m[2]), variant };
    } catch (e) {
      return { title: m[2], variant };
    }
  }

  /** The schema.org block Wikipedia prints into every article: description, last edit, Wikidata item. null when missing or broken. */
  function parseStructured(text) {
    let d;
    try {
      d = JSON.parse(text);
    } catch (e) {
      return null;
    }
    if (!d || typeof d !== 'object') return null;
    const q = String(d.mainEntity || d.sameAs || '').match(/\/(Q[1-9]\d*)$/);
    return {
      description: typeof d.headline === 'string' ? d.headline : '',
      modified: typeof d.dateModified === 'string' && !Number.isNaN(Date.parse(d.dateModified)) ? d.dateModified : '',
      qid: q ? q[1] : '',
    };
  }

  const cleanUrl = (src) => String(src || '').replace(/^\/\//, 'https://').replace(/\?utm_[^#]*$/, '');
  const isPhoto = (src) => /^https:\/\/(upload|thumb)\.wikimedia\.org\/.+\.jpe?g$/i.test(cleanUrl(src));

  /** The article's lead picture { src, width, height, kind } from its og:image. kind: 'cover' (a landscape photo) or 'portrait'.
      Flags, seals, maps and charts are SVG or PNG files and never become a picture above the article. */
  function leadImage(src, width, height) {
    const url = cleanUrl(src).replace(/(\/thumb\/.+\/)1280px-/, '$1960px-');
    const w = Number(width);
    const ht = Number(height);
    if (!isPhoto(url) || !(w > 0) || !(ht > 0)) return null;
    return { src: url, width: w, height: ht, kind: w / ht >= 1.25 ? 'cover' : 'portrait' };
  }

  /** Everything the reader needs about the article that is already in the page, so opening one costs no request. */
  function facts(doc) {
    const one = (sel) => doc.querySelector(sel);
    const prop = (name) => (one('meta[property="' + name + '"]') || { content: '' }).content;
    const ld = one(SEL.structuredData);
    const perm = /[?&]oldid=(\d{1,12})(&|$)/.exec((one('#t-permalink a') || { getAttribute: () => '' }).getAttribute('href') || '');
    const meta = (ld && parseStructured(ld.textContent)) || null;
    return {
      complete: !!meta,
      description: meta ? meta.description : '',
      modified: meta ? meta.modified : '',
      qid: meta ? meta.qid : '',
      revid: perm ? perm[1] : '', // the revision on screen, from the "Permanent link" in Wikipedia's tools menu
      thumb: /^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(cleanUrl(prop('og:image'))) ? cleanUrl(prop('og:image')) : '',
      image: leadImage(prop('og:image'), prop('og:image:width'), prop('og:image:height')),
      langs: Array.from(doc.querySelectorAll(SEL.languages)).map((a) => ({
        lang: a.getAttribute('hreflang'),
        url: a.href,
        title: a.dataset.title || a.title || '',
        autonym: a.dataset.languageAutonym || a.textContent.trim(),
        langname: a.dataset.languageLocalName || '',
      })),
    };
  }

  global.WF = global.WF || {};
  global.WF.wiki = { SEL, VARIANT, parsePath, parseStructured, cleanUrl, isPhoto, leadImage, facts };
})(typeof globalThis !== 'undefined' ? globalThis : window);
