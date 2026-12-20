// Local test harness: serves synthetic MediaWiki-shaped article pages (hand-written, not copied from Wikipedia),
// mock API endpoints, and the extension files, so the content script can be exercised in a normal browser tab.
const http = require('http');
const fs = require('fs');
const path = require('path');
const EXT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'extension'));
const PORT = Number(process.env.MOCK_PORT) || 8767;

const para = (s) => `<p>${s}</p>`;
const LOREM = [
  'The early work of the subject concerned <a href="/wiki/Charles_Example" title="Charles Example">Charles Example</a> and the design of the <a href="/wiki/Analytical_Engine" title="Analytical Engine">Analytical Engine</a>, a mechanical general-purpose computer.<sup id="cite_ref-1" class="reference"><a href="#cite_note-1">[1]</a></sup>',
  'Later writings explored how such machines might be applied to music, graphics and general symbolic manipulation, a notion that was unusually far-sighted for its day.<sup id="cite_ref-2" class="reference"><a href="#cite_note-2">[2]</a></sup> A red link to <a href="/w/index.php?title=Missing_Page&amp;action=edit&amp;redlink=1" class="new" title="Missing Page (page does not exist)">a missing page</a> appears here.',
  'Contemporaries described the notes as the most complete account of the engine then available, running to several times the length of the original memoir they annotated, and containing what is often cited as the first published algorithm intended for a machine.',
  'The correspondence that survives shows steady collaboration over a number of years, interrupted by illness, and a shared interest in applying mathematics to practical problems of the age.',
];
const longText = () => LOREM.map(para).join('\n') + LOREM.map(para).join('\n');

function sections(prefix, count) {
  let out = '';
  for (let i = 1; i <= count; i++) {
    out += `<div class="mw-heading mw-heading2"><h2 id="${prefix}_${i}">${prefix} section ${i}</h2><span class="mw-editsection"><span class="mw-editsection-bracket">[</span><a href="/w/index.php?action=edit&amp;section=${i}">edit</a><span class="mw-editsection-bracket">]</span></span></div>`;
    out += longText();
    out += para(`In ${1830 + i * 3} the subject published a notable work on topic ${i}, which was widely read in the following years. A later reprint appeared in ${1860 + i * 5} to renewed interest.`);
    if (i === 3) {
      out += `<figure class="mw-default-size"><div class="thumb tleft"><div class="thumbinner" style="width:222px;"><a href="/wiki/File:Wide.jpg" class="mw-file-description"><img class="thumbimage" src="/img/thumb/a/ab/Wide.jpg/220px-Wide.jpg" data-file-width="3000" data-file-height="2000" width="220" height="147" alt="Wide test"></a><div class="thumbcaption">A second picture for the lightbox gallery.</div></div></div></figure>`;
    }
    if (i % 2 === 1) {
      out += `<div class="mw-heading mw-heading3"><h3 id="${prefix}_${i}_sub">Subsection ${i}.1</h3><span class="mw-editsection">[edit]</span></div>` + para(LOREM[0]);
    }
    if (i === 1) {
      out += `<figure class="mw-default-size" typeof="mw:File/Thumb"><div class="thumb tright"><div class="thumbinner" style="width:222px;"><a href="/wiki/File:Portrait.svg" class="mw-file-description"><img class="thumbimage" src="/img/portrait.svg" width="220" height="220" alt=""></a><div class="thumbcaption">A portrait used as a test image with a fairly long caption to see wrapping.</div></div></div></figure>`;
    }
    if (i === 2) {
      out += `<table class="wikitable"><caption>Test table</caption><tbody><tr><th>Year</th><th>Event</th><th>Place</th><th>Notes</th><th>More notes</th><th>Even more notes</th><th>Wide column wide column</th></tr>` +
        `<tr><td>1833</td><td>Meeting</td><td>London</td><td style="background:#ffdddd">Red cell</td><td>text</td><td>text</td><td>some long content in this cell to force the table wider than the column</td></tr>` +
        `<tr><td>1843</td><td>Publication</td><td>London</td><td style="background:#ddffdd">Green cell</td><td>text</td><td>text</td><td>some long content in this cell to force the table wider than the column</td></tr></tbody></table>`;
      // current MediaWiki thumbnail markup: a bare <figure> with a <figcaption>, light colours from Wikipedia's own CSS
      out += `<figure class="mw-default-size" typeof="mw:File/Thumb" id="modern-thumb" style="background:#f8f9fa;border:1px solid #c8ccd1;padding:3px"><a href="/wiki/File:Portrait.svg" class="mw-file-description"><img src="/img/portrait.svg" width="220" height="220" alt=""></a><figcaption style="color:#202122;background:#f8f9fa">A modern figure caption.</figcaption></figure>`;
      out += `<table id="wide-bracket" style="white-space:nowrap;border-collapse:separate"><tbody><tr><td>Round of 16 bracket cell one</td><td>Quarter-finals bracket cell two</td><td>Semi-finals bracket cell three</td><td>Final bracket cell four</td><td>Third place bracket cell five</td><td>Trailing cell six</td></tr></tbody></table>`;
      out += `<p>Inline formula: <math class="mwe-math-element mwe-math-element-inline" xmlns="http://www.w3.org/1998/Math/MathML" alttext="{\\displaystyle x^{2}+1}"><semantics><mrow><msup><mi>x</mi><mn>2</mn></msup><mo>+</mo><mn>1</mn></mrow><annotation encoding="application/x-tex">{\\displaystyle x^{2}+1}</annotation></semantics></math> and a wide one:</p>`;
      out += `<dl><dd><math id="wide-math" class="mwe-math-element mwe-math-element-block" xmlns="http://www.w3.org/1998/Math/MathML" display="block" alttext="{\\displaystyle S}"><semantics><mrow>${'<mi>a</mi><mo>+</mo><mi>b</mi><mo>+</mo>'.repeat(40)}<mi>c</mi></mrow><annotation encoding="application/x-tex">{\\displaystyle S}</annotation></semantics></math></dd></dl>`;
      out += `<p id="navy"><b style="color:#00008B">Navy text an editor hard-coded</b></p>`;
      out += `<table class="wikitable" id="pastel"><tbody><tr><td style="background:#80ffff">7.4</td><td style="background:#80ffff"><a href="/wiki/Charles_Example">Link in a pastel cell</a></td></tr></tbody></table>`;
      out += `<div style="background:#eaf3ff;border:1px solid #99b;padding:8px">A light blue note box with inline background.</div>`;
      out += `<table class="box-Unreferenced plainlinks metadata ambox ambox-content"><tbody><tr><td class="mbox-text">This article needs additional citations. (ambox)</td></tr></tbody></table>`;
    }
  }
  return out;
}

function articleBody(lang, edited) {
  const he = lang === 'he';
  const infobox = `<table class="infobox biography vcard"><tbody>` +
    `<tr><th colspan="2" class="infobox-above" style="background:#cfe2f3;font-size:125%">${he ? 'עדה דוגמה' : 'Ada Example'}</th></tr>` +
    `<tr><td colspan="2" class="infobox-image"><a href="/wiki/File:Portrait.svg" class="mw-file-description"><img src="/img/portrait.svg" width="220" height="220" alt=""></a></td></tr>` +
    `<tr><th scope="row" class="infobox-label">Born</th><td class="infobox-data">10 December 1815<br>London</td></tr>` +
    `<tr><th scope="row" class="infobox-label">Died</th><td class="infobox-data">27 November 1852</td></tr>` +
    `<tr><th scope="row" class="infobox-label">Known for</th><td class="infobox-data"><a href="/wiki/Analytical_Engine">Analytical Engine</a> notes</td></tr>` +
    `</tbody></table>`;
  const navbox = `<div class="navbox" style="border:1px solid #a2a9b1;background:#fdfdfd;padding:3px"><table class="nowraplinks" style="background:#fdfdfd;width:100%"><tbody><tr><th class="navbox-title" style="background:#ccccff;text-align:center">Navigation box</th></tr><tr><td class="navbox-list" style="background:#f8f9fa"><a href="/wiki/Charles_Example">Charles Example</a> · <a href="/wiki/Analytical_Engine">Analytical Engine</a></td></tr></tbody></table></div>`;
  const refs = `<div class="mw-heading mw-heading2"><h2 id="References">References</h2><span class="mw-editsection">[edit]</span></div>` +
    `<div class="reflist"><ol class="references"><li id="cite_note-1"><span class="mw-cite-backlink"><a href="#cite_ref-1">↑</a></span> <span class="reference-text">Example, Charles (1840). <i>Memoir on the engine</i>. London: Fictional Press.</span></li>` +
    `<li id="cite_note-2"><span class="mw-cite-backlink"><a href="#cite_ref-2">↑</a></span> <span class="reference-text">Notes upon the memoir (1843). <a class="external text" href="https://example.org/">Example.org</a>.</span></li></ol></div>`;
  return `<div class="mw-content-${he ? 'rtl' : 'ltr'} mw-parser-output" lang="${lang}" dir="${he ? 'rtl' : 'ltr'}">` +
    `<div class="hatnote navigation-not-searchable">${he ? 'הערך הזה עוסק בדמות בדיונית.' : 'This article is about a fictional person. For other uses, see <a href="/wiki/Example_(disambiguation)">Example</a>.'}</div>` +
    infobox +
    (edited ? para('A paragraph added in a later edit, so that every block after it moves down by one.') : '') +
    `<p><b>${he ? 'עדה דוגמה' : 'Ada Example'}</b> ${he ? 'הייתה מתמטיקאית וסופרת בדיונית שכתבה על מכונות חישוב.' : 'was a fictional mathematician and writer, known for her notes on a proposed mechanical computer.'}<sup id="cite_ref-1b" class="reference"><a href="#cite_note-1">[1]</a></sup></p>` +
    para(LOREM[2]) +
    sections(he ? 'Heb' : 'History', 6) + refs + navbox + `</div>`;
}

const LANGS = [['he', 'עברית', 'Hebrew', 'עדה דוגמה'], ['fr', 'français', 'French', 'Ada Exemple'], ['de', 'Deutsch', 'German', 'Ada Beispiel'], ['es', 'español', 'Spanish', 'Ada Ejemplo']];

// `standalone` pages load the extension's files themselves, so the reader can be tried in a normal tab. The e2e checks run the
// real extension and ask for a page without them (two copies of the reader would hide a broken extension).
function page(name, lang, standalone, edited) {
  const legacy = name.startsWith('Legacy'); // a skin without night mode or colour preference
  const wide = name.startsWith('Wide');
  const ld = { '@type': 'Article', name: 'Ada Example', headline: 'Fictional mathematician and writer', dateModified: '2026-10-03T10:20:00Z', mainEntity: 'http://www.wikidata.org/entity/Q9999999' };
  const he = lang === 'he';
  const dir = he ? 'rtl' : 'ltr';
  const title = he ? 'עדה דוגמה' : 'Ada Example';
  return `<!DOCTYPE html>
<html class="client-nojs${legacy ? '' : ' skin-theme-clientpref-day'}" lang="${lang}" dir="${dir}">
<head><meta charset="UTF-8"><title>${title} - Wikipedia</title>
<link rel="canonical" href="http://127.0.0.1:${PORT}/wiki/${name}">
${wide ? `<meta property="og:image" content="https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Wide.jpg/1280px-Wide.jpg?utm_source=en.wikipedia.org&amp;utm_campaign=index">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="500">` : `<meta property="og:image" content="https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cd/Flag.svg/1280px-Flag.svg.png">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="720">`}
<script>/* as on Wikipedia: an inline script replaces the whole class list (also classes that others added) and writes the reader's saved preference into it */
(function(){var m=document.cookie.match(/wikimwclientpreferences=(skin-theme-clientpref-\\w+)/);document.documentElement.className='client-js${legacy ? '' : ' skin-theme-clientpref-day'}'.replace(/skin-theme-clientpref-\\w+/,m?m[1]:'$&')})();</script>
<script>(RLCONF={"wgNamespaceNumber":0,"wgAction":"view","wgIsMainPage":${name.startsWith('Declined')}});</script>
<style>
/* a rough imitation of Wikipedia's own CSS (Vector 2022, December 2026), to check that our overrides win */
html{--color-base:#202122;--color-emphasized:#101418;--color-subtle:#54595d;--background-color-base:#fff;--background-color-neutral-subtle:#f8f9fa;--border-color-base:#a2a9b1}
${legacy ? '' : `@media screen{html.skin-theme-clientpref-night{color-scheme:dark;--color-base:#eaecf0;--color-emphasized:#f8f9fa;--color-subtle:#a2a9b1;--background-color-base:#101418;--background-color-neutral-subtle:#202122;--border-color-base:#72777d}
html.skin-theme-clientpref-night .infobox-above{background:#1f3a52 !important}html.skin-theme-clientpref-night .navbox-title{background:#2a2a55 !important}}
@media screen and (prefers-color-scheme:dark){html.skin-theme-clientpref-os{color-scheme:dark;--color-base:#eaecf0;--color-emphasized:#f8f9fa;--background-color-base:#101418;--background-color-neutral-subtle:#202122}}`}
.mw-heading,h1,h2,h3,h4,h5,h6{color:var(--color-emphasized,#101418)}
.mw-heading h1,.mw-heading h2,.mw-heading h3,.mw-heading h4{color:inherit;font-size:inherit;margin:0;padding:0;border:0;scroll-margin-top:75px}
html{scroll-padding-top:50px}
body{margin:0;background:#f6f6f6;font-family:sans-serif;color:var(--color-base)}
.mw-page-container{background:#fff;max-width:960px;margin:0 auto;padding:16px}
h1,h2{font-family:'Linux Libertine',Georgia,'Times',serif;font-weight:normal}
.mw-heading2{border-bottom:1px solid #a2a9b1;margin-bottom:.5em}
.mw-body-content{font-size:.875em;line-height:1.6}
.mw-body-content p{margin:.5em 0}
a{color:#0645ad;text-decoration:none} a.new{color:#ba0000}
.infobox{float:right;clear:right;width:22em;margin:.5em 0 1em 1em;border:1px solid #a2a9b1;background:var(--background-color-neutral-subtle);font-size:88%;line-height:1.5em;border-spacing:3px;padding:.2em}
.infobox th,.infobox td{vertical-align:top;padding:.2em}
.thumb.tright{float:right;clear:right;margin:.5em 0 1.3em 1.4em}
.thumbinner{border:1px solid #c8ccd1;background:#f8f9fa;font-size:94%;overflow:hidden;padding:3px}
.wikitable{background:var(--background-color-neutral-subtle);color:var(--color-base);border:1px solid #a2a9b1;border-collapse:collapse;margin:1em 0}
.wikitable th,.wikitable td{border:1px solid #a2a9b1;padding:.2em .4em}.wikitable th{background:var(--background-color-neutral,#eaecf0);text-align:center}
.ambox{border:1px solid #a2a9b1;border-inline-start:10px solid #36c;background:#fbfbfb;margin:0 10%;width:80%}
.navbox{clear:both;margin-top:1em;font-size:88%}
.hatnote{font-style:italic;padding-left:1.6em;margin-bottom:.5em}
.reference{line-height:1}
.catlinks{border:1px solid #a2a9b1;background:#f8f9fa;padding:5px;margin-top:1em;clear:both}
.mw-editsection{font-size:small;margin-left:1em}
#footer{color:#54595d;font-size:.75em;padding:2em 0}
</style>
${standalone ? `<link rel="stylesheet" href="/ext/src/reader.css">
${JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8')).content_scripts[0].js.map((f) => `<script src="/ext/${f}"></script>`).join('\n')}` : ''}
</head>
<body class="${legacy ? 'skin-monobook' : 'skin-vector-2022'} ns-0 ns-subject page-${name} mw-editable action-view">
<div class="vector-header-container" style="background:#eee;padding:10px">ORIGINAL WIKIPEDIA HEADER (should be hidden)</div>
<div class="mw-page-container">
<nav id="mw-panel">ORIGINAL SIDEBAR (should be hidden) <ul><li id="n-mainpage-description"><a href="/wiki/Main_Page">Main page</a></li><li id="t-permalink"><a href="/w/index.php?title=${name}&amp;oldid=123456789">Permanent link</a></li></ul></nav>
<main id="content" class="mw-body">
<ul id="p-talk"><li id="ca-talk"><a href="/wiki/Talk:${name}">Talk</a></li></ul>
<ul id="p-lang">${LANGS.map(([lang, autonym, langname, title]) => `<li class="interlanguage-link interwiki-${lang}"><a href="https://${lang}.example.org/wiki/${encodeURIComponent(title)}" hreflang="${lang}" data-title="${title}" data-language-autonym="${autonym}" data-language-local-name="${langname}" class="interlanguage-link-target"><span>${autonym}</span></a></li>`).join('')}</ul>
<div class="mw-indicators"><div id="mw-indicator-good-star" class="mw-indicator"><a href="/wiki/Good_articles" title="This is a good article"><img src="/img/portrait.svg" width="19" height="20" alt="This is a good article"></a></div></div>
<header class="mw-body-header"><h1 id="firstHeading" class="firstHeading mw-first-heading"><span class="mw-page-title-main">${title}</span></h1></header>
<div id="bodyContent" class="vector-body">
<div id="contentSub"><div id="mw-content-subtitle"></div></div>
<div id="mw-content-text" class="mw-body-content">${articleBody(lang, edited)}</div>
<div id="catlinks" class="catlinks"><div id="mw-normal-catlinks" class="mw-normal-catlinks"><a href="/wiki/Special:Categories">Categories</a>: <ul><li><a href="/wiki/Category:Fictional_people">Fictional people</a></li><li><a href="/wiki/Category:Test_pages">Test pages</a></li></ul></div></div>
</div></main>
<footer id="footer">ORIGINAL FOOTER (should be hidden)</footer>
</div>
${legacy ? '' : `<script type="application/ld+json">${JSON.stringify(ld)}</script>`}
</body></html>`;
}

const svg = {
  'portrait.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f59e0b"/><stop offset="1" stop-color="#be185d"/></linearGradient></defs><rect width="220" height="220" fill="url(#g)"/><circle cx="110" cy="85" r="38" fill="#fff" opacity=".9"/><path d="M40 220c0-48 31-80 70-80s70 32 70 80z" fill="#fff" opacity=".9"/></svg>',
  'wide.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="400" viewBox="0 0 960 400"><defs><linearGradient id="w" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0ea5e9"/><stop offset="1" stop-color="#6366f1"/></linearGradient></defs><rect width="960" height="400" fill="url(#w)"/><circle cx="700" cy="120" r="60" fill="#fde68a"/><path d="M0 400 L260 180 L420 330 L600 210 L960 400Z" fill="#0f172a" opacity=".55"/></svg>',
};

const SUMMARY = {
  title: 'Charles Example', description: 'Fictional inventor of mechanical engines', lang: 'en', dir: 'ltr',
  extract: 'Charles Example was a fictional polymath and inventor who designed an early mechanical computer. His designs were never fully built in his lifetime, but later reconstructions demonstrated that they would have worked as intended.',
  thumbnail: { source: '/img/portrait.svg', width: 220, height: 220 },
};

const json = (res, o) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const p = decodeURIComponent(u.pathname);
  if (p.startsWith('/ext/')) {
    const f = path.resolve(EXT, p.slice(5));
    if (!f.startsWith(EXT)) { res.writeHead(403); return res.end(); }
    return fs.readFile(f, (e, d) => {
      if (e) { res.writeHead(404); return res.end('nf'); }
      const t = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' }[path.extname(f)] || 'text/plain';
      res.writeHead(200, { 'Content-Type': t, 'Cache-Control': 'no-store' }); res.end(d);
    });
  }
  if (p.startsWith('/img/thumb/')) { res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); return res.end(svg['portrait.svg']); }
  if (p.startsWith('/img/')) { const s = svg[p.slice(5)]; if (s) { res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); return res.end(s); } }
  if (p === '/w/api.php') {
    return json(res, { query: { pages: [{ pageid: 1, title: 'Ada Example', description: 'Fictional mathematician and writer (from the API)',
      thumbnail: { source: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cd/Face.jpg/960px-Face.jpg', width: 700, height: 960 },
      pageprops: { wikibase_item: 'Q9999999' }, revisions: [{ timestamp: '2026-10-03T10:20:00Z' }], langlinks: [] }] } });
  }
  if (p === '/w/rest.php/v1/search/title') {
    const q = (u.searchParams.get('q') || '').toLowerCase();
    const all = [['Ada_Example', 'Ada Example', 'Fictional mathematician'], ['Ada_Lovelace_Day', 'Ada Lovelace Day', 'Annual celebration'], ['Adagio', 'Adagio', 'Musical tempo']];
    return json(res, { pages: all.filter((x) => x[1].toLowerCase().includes(q)).map(([key, title, description]) => ({ id: 1, key, title, description, thumbnail: { url: '/img/portrait.svg' } })) });
  }
  if (p.startsWith('/api/rest_v1/page/summary/')) return json(res, SUMMARY);
  if (p === '/wiki/Main_Page') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><title>Main</title><body class="mainpage"><p>main page</p>'); }
  if (p.startsWith('/wiki/')) {
    const name = p.slice(6);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    // the "edited" cookie: the same article after someone added a paragraph near the top
    return res.end(page(name, name.startsWith('Hebrew') ? 'he' : 'en', !/\bwikilume-extension=1\b/.test(req.headers.cookie || ''), /\bwikilume-edited=1\b/.test(req.headers.cookie || '')));
  }
  res.writeHead(404); res.end('nf');
}).listen(PORT, '127.0.0.1', () => console.log('test server on ' + PORT));
