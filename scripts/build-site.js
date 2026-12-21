// Generates the static project site in site/ (English at the root, Hebrew in site/he/). No dependencies.
// Run: node scripts/build-site.js. Never edit the pages in site/ by hand: the next run would undo it.
// Sources: the texts below, docs/PRIVACY.md and docs/PRIVACY.he.md (privacy.html), CHANGELOG.md (changelog.html), and the pictures in
// store-assets/screenshots/ and extension/icons/. The pictures are copied to site/img/ at build time and are not kept in git
// (the Pages workflow runs this script before it uploads site/).
// --check: nothing is written; the exit code is 1 when a page differs from what this script makes (npm run check does that).
// --out <dir>: write the whole site, pictures included, to another folder (the site test builds into a temporary one).
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const checking = process.argv.includes('--check');
const outArg = process.argv.indexOf('--out');
const out = outArg > 0 ? path.resolve(process.argv[outArg + 1]) : path.join(root, 'site');
const stale = [];
const put = (rel, data) => {
  const file = path.join(out, rel);
  if (checking) {
    const text = (b) => String(b).replace(/\r\n/g, '\n'); // git may check text out with Windows line ends
    if (!fs.existsSync(file) || text(data) !== text(fs.readFileSync(file))) stale.push('site/' + rel);
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
};
// pictures are build output: written, never compared
const copy = (from, rel) => {
  if (checking) return;
  fs.mkdirSync(path.dirname(path.join(out, rel)), { recursive: true });
  fs.copyFileSync(path.join(root, from), path.join(out, rel));
};
const src = (rel) => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');

// The small part of Markdown that docs/PRIVACY*.md and CHANGELOG.md use: headings, paragraphs, "-" lists, **bold**, `code`, [links](url).
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) => esc(s)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
const markdown = (text) => {
  const html = [];
  let para = [];
  let items = [];
  const flush = () => {
    if (para.length) html.push(`<p>${inline(para.join(' '))}</p>`);
    if (items.length) html.push(`<ul>\n${items.map((i) => `<li>${inline(i)}</li>`).join('\n')}\n</ul>`);
    para = [];
    items = [];
  };
  for (const line of text.split('\n')) {
    const h = /^(#{1,4}) (.*)$/.exec(line);
    if (h) {
      flush();
      html.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
    } else if (/^- /.test(line)) {
      if (para.length) flush();
      items.push(line.slice(2));
    } else if (!line.trim()) {
      flush();
    } else {
      if (items.length) flush();
      para.push(line.trim());
    }
  }
  flush();
  return html.join('\n');
};

const PROJECT = 'https://solvaris-website.pages.dev/projects/wikilume/';
const DONATE = [['Ko-fi', 'https://ko-fi.com/solvaris1'], ['Buy Me a Coffee', 'https://buymeacoffee.com/solvaris'], ['Patreon', 'https://www.patreon.com/c/Solvaris']];
// Stores where WikiLume is live. Add Edge and Firefox here once their listing addresses exist.
const STORES = [['Chrome', 'https://chromewebstore.google.com/detail/wikilume-%E2%80%93-clean-wikipedi/ijfhflgjhfnjfcjhcbfhgedpmgkikdlj']];

const L = {
  en: {
    dir: 'ltr', lang: 'en', pre: '', other: ['he/', 'עברית'], priv: 'privacy.html', home: './',
    title: 'WikiLume – a clean, free reader for Wikipedia', desc: 'A clean, modern reading layout for Wikipedia. Free, no accounts, no tracking.',
    nav: ['Features', 'Privacy', 'Changelog'], ch: 'changelog.html', project: PROJECT,
    hero: ['Wikipedia, made for reading.', 'A calm, modern layout with contents, themes, previews, bookmarks and multi-language search. Free. No account. No tracking.'],
    cta: ['Add to ', 'See features'],
    featH: 'Everything you need to read comfortably',
    feats: [
      ['Clean layout', 'Large title, reading time, a floating table of contents and the infobox in a side column.'],
      ['Six looks', 'Automatic, light, sepia, dark, black, or as on Wikipedia, with headings, tables, templates and formulas adapted. Your font, size, line spacing and width.'],
      ['Wide tables', 'Open a table in the full window; where the table allows it, the header row and the first column stay in view.'],
      ['Continue reading', 'Come back to the paragraph where you stopped. Stored only on your device.'],
      ['Previews and search', 'Hover cards for links and citations, suggestions as you type, random article, language switcher.'],
      ['Multi-language search', 'Tick extra Wikipedias and compare their results side by side.'],
      ['Highlights and notes', 'Select text to highlight it or add a note. They stay on the same words after the article is edited, and export as Markdown.'],
      ['Library and collections', 'Bookmarks in your own collections, an ordered read-later queue, read marks, history and highlights on one page, with one backup file.'],
      ['Cite this article', 'APA, MLA, Chicago, Harvard or BibTeX, pointing to the exact revision you read, copied in one click.'],
      ['Reading stats', 'Time read, articles per week, streaks and a yearly summary, with an optional daily goal. Kept on your device only, and you can switch it off.'],
      ['Key points', 'Sentences taken word for word from the article, each with a link to its place. No AI involved.'],
      ['Timeline', 'Dated events picked out of the article text, plus dates from Wikidata.'],
      ['On-device summary', "Optional. Written on your own device by Chrome's built-in AI, only after you agree to the one-time model download."],
      ['Read aloud', 'Pause, skip by paragraph, choose speed and voice. Uses only voices installed on your device.'],
      ['8 languages', 'English, Hebrew, Spanish, French, German, Portuguese (Brazil), Russian and Japanese, with full right-to-left support.'],
    ],
    shotsH: 'See it',
    caps: ['Contents and infobox beside the text', 'Dark theme, tables included', 'Wide tables in the full window', 'Key points, word for word', 'Your library'],
    privH: 'Private by design',
    priv1: 'No account, no analytics, no ads, no remote code. The only network traffic goes to Wikimedia\'s own servers. Bookmarks, highlights, notes, reading history and stats stay in your browser. The only permission is "storage".',
    priv2: 'Read the privacy policy',
    supH: 'Support WikiLume', sup: 'WikiLume is free and stays free. If it helps you, you can support its development:', more: 'WikiLume on the Solvaris site',
    chH: 'Changelog', chNote: '',
    foot: 'WikiLume is an independent project. It is not affiliated with or endorsed by the Wikimedia Foundation. Wikipedia is a trademark of the Wikimedia Foundation. Article text is available under CC BY-SA 4.0 and every page links to the source article and its history.',
    by: 'Made by Solvaris · <a href="https://solvaris-website.pages.dev">More games, extensions and tools</a>',
  },
  he: {
    dir: 'rtl', lang: 'he', pre: '../', other: ['../', 'English'], priv: 'privacy.html', home: './',
    title: 'WikiLume – קורא חינמי ונקי לוויקיפדיה', desc: 'תצוגת קריאה נקייה ומודרנית לוויקיפדיה. חינם, בלי חשבון, בלי מעקב.',
    nav: ['יכולות', 'פרטיות', 'יומן שינויים'], ch: 'changelog.html', project: 'https://solvaris-website.pages.dev/he/projects/wikilume/',
    hero: ['ויקיפדיה, מותאמת לקריאה.', 'תצוגה רגועה ומודרנית עם תוכן עניינים, ערכות נושא, תצוגה מקדימה, סימניות וחיפוש רב-לשוני. חינם. בלי חשבון. בלי מעקב.'],
    cta: ['הוספה ל-', 'לכל היכולות'],
    featH: 'כל מה שצריך כדי לקרוא בנוחות',
    feats: [
      ['פריסה נקייה', 'כותרת גדולה, זמן קריאה, תוכן עניינים צף ותיבת המידע בעמודה צדדית.'],
      ['שש ערכות נושא', 'אוטומטי, בהיר, ספיה, כהה, שחור או כמו בוויקיפדיה, כולל התאמה של כותרות, טבלאות, תבניות ונוסחאות. גופן, גודל, ריווח ורוחב לבחירתכם.'],
      ['טבלאות רחבות', 'טבלה נפתחת על פני כל החלון, וכשמבנה הטבלה מאפשר, שורת הכותרת והעמודה הראשונה נשארות גלויות.'],
      ['המשך קריאה', 'חוזרים לפסקה שבה עצרתם. נשמר רק במכשיר שלכם.'],
      ['תצוגה מקדימה וחיפוש', 'כרטיסים בריחוף מעל קישורים והפניות, הצעות תוך כדי הקלדה, ערך אקראי ומעבר בין שפות.'],
      ['חיפוש רב-לשוני', 'מסמנים עוד ויקיפדיות ומשווים את התוצאות שלהן זו לצד זו.'],
      ['הדגשות והערות', 'מסמנים טקסט כדי להדגיש אותו או להוסיף הערה. הן נשארות על אותן מילים גם אחרי שהערך נערך, ואפשר לייצא אותן ל-Markdown.'],
      ['ספרייה ואוספים', 'סימניות באוספים משלכם, תור "לקרוא אחר כך" מסודר, סימון "נקרא", היסטוריה והדגשות בעמוד אחד, עם גיבוי לקובץ אחד.'],
      ['ציטוט הערך', 'APA,‏ MLA,‏ Chicago,‏ Harvard או BibTeX, עם הפניה לגרסה המדויקת שקראתם, בהעתקה בלחיצה אחת.'],
      ['סטטיסטיקת קריאה', 'זמן קריאה, ערכים בשבוע, רצפים וסיכום שנתי, עם יעד יומי לבחירתכם. נשמר רק במכשיר שלכם, ואפשר לכבות.'],
      ['עיקרי הערך', 'משפטים שנלקחים מילה במילה מהערך, וליד כל אחד קישור למקומו. בלי AI.'],
      ['ציר זמן', 'אירועים עם תאריכים שנשלפים מטקסט הערך, ובנוסף תאריכים מוויקינתונים.'],
      ['סיכום במכשיר', 'לבחירתכם. נכתב אצלכם במכשיר בידי ה-AI המובנה של Chrome, ורק אחרי שהסכמתם להורדת המודל החד-פעמית.'],
      ['הקראה בקול', 'השהיה, דילוג בין פסקאות, מהירות ובחירת קול, רק בקולות שמותקנים במכשיר שלכם.'],
      ['8 שפות', 'עברית, אנגלית, ספרדית, צרפתית, גרמנית, פורטוגזית (ברזיל), רוסית ויפנית, עם תמיכה מלאה מימין לשמאל.'],
    ],
    shotsH: 'איך זה נראה',
    caps: ['תוכן עניינים ותיבת מידע לצד הטקסט', 'ערכת נושא כהה, כולל הטבלאות', 'טבלאות רחבות על פני כל החלון', 'עיקרי הערך, מילה במילה', 'הספרייה שלכם'],
    privH: 'פרטיות מעצם התכנון',
    priv1: 'בלי חשבון, בלי אנליטיקה, בלי פרסומות ובלי קוד מרוחק. התעבורה היחידה היא לשרתים של ויקימדיה עצמה. הסימניות, ההדגשות, ההערות, היסטוריית הקריאה והסטטיסטיקה נשארות בדפדפן. ההרשאה היחידה היא "storage".',
    priv2: 'מדיניות הפרטיות',
    supH: 'תמיכה ב-WikiLume', sup: 'WikiLume חינמי ונשאר חינמי. אם הוא עוזר לכם, אפשר לתמוך בפיתוח שלו:', more: 'WikiLume באתר Solvaris',
    chH: 'יומן שינויים', chNote: 'יומן השינויים נכתב באנגלית.',
    foot: 'WikiLume הוא פרויקט עצמאי. הוא אינו קשור לקרן ויקימדיה ואינו מאושר על ידה. Wikipedia הוא סימן מסחרי של קרן ויקימדיה. טקסט הערכים זמין ברישיון CC BY-SA 4.0, ובכל עמוד יש קישור לערך המקורי ולהיסטוריית העריכות שלו.',
    by: 'נוצר על ידי Solvaris · <a href="https://solvaris-website.pages.dev/he/">עוד משחקים, תוספים וכלים</a>',
  },
};

const shots = ['1-reader', '2-dark', '3-table', '4-key-points', '5-library'];

const head = (t, title, desc) => `<!doctype html>
<html lang="${t.lang}" dir="${t.dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<meta name="description" content="${desc}">
<link rel="icon" href="${t.pre}img/icon.png">
<link rel="stylesheet" href="${t.pre}style.css">
</head>
<body>
<div class="wrap"><header class="top"><a class="brand" href="${t.home}"><img src="${t.pre}img/icon.png" alt="">WikiLume</a>
<nav><a href="${t.home}#features">${t.nav[0]}</a><a href="${t.priv}">${t.nav[1]}</a><a href="${t.ch}">${t.nav[2]}</a><a href="${t.other[0]}" hreflang="${t.lang === 'en' ? 'he' : 'en'}">${t.other[1]}</a></nav></header></div>
`;
const foot = (t) => `<footer><div class="wrap">${t.foot}<br>${t.by}</div></footer>
</body>
</html>
`;

// site/img holds copies of the icon and the store screenshots (build output, not in git)
copy('extension/icons/icon128.png', 'img/icon.png');
for (const code of ['en', 'he']) {
  for (const s of shots) copy(`store-assets/screenshots/${code}/${s}.png`, `img/${code}-${s}.png`);
}

const changelog = markdown(src('CHANGELOG.md').replace(/^# .*\n/, ''));
for (const k of ['en', 'he']) {
  const t = L[k];
  const dir = k === 'en' ? '' : 'he/';
  const buttons = STORES.map(([store, url]) => `<a class="btn" href="${url}">${t.cta[0]}${store}</a>`).join('');
  put(dir + 'index.html', head(t, t.title, t.desc) + `<section class="hero"><div class="wrap"><h1>${t.hero[0]}</h1><p>${t.hero[1]}</p>
${buttons}<a class="btn ghost" href="#features">${t.cta[1]}</a></div></section>
<div class="wrap">
<img class="shot" src="${t.pre}img/${k}-1-reader.png" width="1280" height="800" alt="${t.title}">
<h2 id="features">${t.featH}</h2>
<div class="grid">
${t.feats.map(([h, d]) => `<div class="card"><h3>${h}</h3><p>${d}</p></div>`).join('\n')}
</div>
<h2>${t.shotsH}</h2>
<div class="gallery">
${shots.map((s, i) => `<figure><img class="shot" loading="lazy" src="${t.pre}img/${k}-${s}.png" width="1280" height="800" alt="${t.caps[i]}"><figcaption>${t.caps[i]}</figcaption></figure>`).join('\n')}
</div>
<h2>${t.privH}</h2>
<p>${t.priv1} <a href="${t.priv}">${t.priv2}</a></p>
<h2 id="support">${t.supH}</h2>
<p>${t.sup}</p>
<p class="links">${DONATE.map(([n, u]) => `<a class="btn" href="${u}">${n}</a>`).join('')}</p>
<p><a href="${t.project}">${t.more}</a></p>
</div>
` + foot(t));
  const privacy = src(k === 'en' ? 'docs/PRIVACY.md' : 'docs/PRIVACY.he.md');
  const h1 = /^# (.*)$/m.exec(privacy)[1];
  put(dir + 'privacy.html', head(t, `${h1} – WikiLume`, `${h1} – WikiLume`) + `<main class="wrap doc">
${markdown(privacy)}
</main>
` + foot(t));
  const body = k === 'en' ? changelog : `<p>${t.chNote}</p>\n<div dir="ltr" lang="en">\n${changelog}\n</div>`;
  put(dir + 'changelog.html', head(t, `${t.chH} – WikiLume`, `${t.chH} – WikiLume`) + `<main class="wrap doc"><h1>${t.chH}</h1>
${body}
</main>
` + foot(t));
}
if (stale.length) {
  console.error(stale.join('\n'));
  process.exit(1);
}
console.log(checking ? 'site is up to date' : 'site written');
