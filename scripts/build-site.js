// Generates the static project site in site/ (English at the root, Hebrew in site/he/). No dependencies.
// Run: node scripts/build-site.js. Never edit the pages in site/ by hand: the next run would undo it. With --check nothing is written and
// the exit code is 1 when a page or picture differs from what this script makes (npm run check does that).
// Placeholders in [[DOUBLE_BRACKETS]] must be replaced before publishing (npm run check-store lists them).
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const checking = process.argv.includes('--check');
const stale = [];
const put = (rel, data) => {
  const file = path.join(root, rel);
  if (checking) {
    const text = (b) => String(b).replace(/\r\n/g, '\n'); // git may check text out with Windows line ends
    const same = fs.existsSync(file) && (Buffer.isBuffer(data) ? data.equals(fs.readFileSync(file)) : text(data) === text(fs.readFileSync(file)));
    if (!same) stale.push(rel);
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
};
const copy = (from, rel) => put(rel, fs.readFileSync(path.join(root, from)));

const L = {
  en: {
    dir: 'ltr', lang: 'en', pre: '', other: ['he/', 'עברית'], priv: 'privacy.html', home: './',
    title: 'WikiLume – a clean, free reader for Wikipedia', desc: 'A clean, modern reading layout for Wikipedia. Free, no accounts, no tracking.',
    nav: ['Features', 'Privacy'],
    hero: ['Wikipedia, made for reading.', 'A calm, modern layout with contents, themes, previews, bookmarks and multi-language search. Free. No account. No tracking.'],
    cta: ['Add to Chrome', 'See features'],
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
    foot: 'WikiLume is an independent project. It is not affiliated with or endorsed by the Wikimedia Foundation. Wikipedia is a trademark of the Wikimedia Foundation. Article text is available under CC BY-SA 4.0 and every page links to the source article and its history.',
    by: 'Made by Solvaris · <a href="https://solvaris-website.pages.dev">More games, extensions and tools</a>',
  },
  he: {
    dir: 'rtl', lang: 'he', pre: '../', other: ['../', 'English'], priv: 'privacy.html', home: './',
    title: 'WikiLume – קורא חינמי ונקי לוויקיפדיה', desc: 'תצוגת קריאה נקייה ומודרנית לוויקיפדיה. חינם, בלי חשבון, בלי מעקב.',
    nav: ['יכולות', 'פרטיות'],
    hero: ['ויקיפדיה, מותאמת לקריאה.', 'תצוגה רגועה ומודרנית עם תוכן עניינים, ערכות נושא, תצוגה מקדימה, סימניות וחיפוש רב-לשוני. חינם. בלי חשבון. בלי מעקב.'],
    cta: ['הוספה ל-Chrome', 'לכל היכולות'],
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
    foot: 'WikiLume הוא פרויקט עצמאי. הוא אינו קשור לקרן ויקימדיה ואינו מאושר על ידה. Wikipedia הוא סימן מסחרי של קרן ויקימדיה. טקסט הערכים זמין ברישיון CC BY-SA 4.0, ובכל עמוד יש קישור לערך המקורי ולהיסטוריית העריכות שלו.',
    by: 'נוצר על ידי Solvaris · <a href="https://solvaris-website.pages.dev/he/">עוד משחקים, תוספים וכלים</a>',
  },
};

const P = {
  en: {
    title: 'Privacy policy – WikiLume', h1: 'Privacy policy', upd: 'Last updated: 2026-12-18',
    sections: [
      ['Summary', '<p>WikiLume does not collect, store on a server, sell or share any personal data. It has no account system, no analytics and no advertising. It talks only to Wikimedia\'s own servers.</p>'],
      ['What the extension does with your data', '<ul><li><b>Pages you read.</b> WikiLume runs on Wikipedia article pages (<code>*.wikipedia.org</code>) and re-lays out the article that your browser already loaded. The page content is processed locally in your browser and is not sent to us or to anyone else.</li><li><b>Settings.</b> Your choices (theme, font, text size, spacing, width, reading voice and speed, interface language, extra search languages) are stored with the browser\'s <code>storage.sync</code>, so your browser may sync them between your own devices through your browser account. We never receive them.</li><li><b>Bookmarks.</b> Saved articles and your read-later list are stored with <code>storage.local</code> on your device only.</li><li><b>Reading history.</b> The titles of articles you open, how far you read and the place where you stopped (the section, the paragraph number and a short checksum of its text, not the text itself), for the newest 200 articles, are stored with <code>storage.local</code> on your device only, to offer "continue reading". You can switch it off or clear it at any time. It is never sent anywhere.</li><li><b>Highlights and notes.</b> The words you highlight (with a few words around them, to find them again), the notes you write and where they are in the article are stored with <code>storage.local</code> on your device only. You can switch highlighting off and remove highlights at any time.</li><li><b>Reading stats.</b> For each day: how long you read (counted only while an article is in front and in use) and which articles you opened, for about 400 days, stored with <code>storage.local</code> on your device only. You can switch it off or clear it at any time.</li><li><b>Collections and citations.</b> The names of your collections and your read marks are stored with your bookmarks. A citation is made on your device; to name the revision it may read the revision number from Wikipedia.</li><li><b>After an update.</b> WikiLume opens a page from inside the extension that says what changed, and remembers until you close it that the popup should show a short summary. Links to the developer\'s website and donation pages are ordinary links that open only when you click them.</li><li><b>Backup.</b> When you ask for it, WikiLume writes a file with your bookmarks, reading history, highlights and notes, reading stats and settings to your computer, and reads a file you choose. The file goes nowhere else.</li></ul>'],
      ['Network requests', '<p>The only requests made are to Wikimedia\'s own servers: Wikipedia (<code>*.wikipedia.org</code>) for search suggestions, link previews, article metadata (including the revision number used in citations) and images (in the article, search results, previews, the cover, the image viewer and the small pictures beside your bookmarks, from <code>upload.wikimedia.org</code> or <code>thumb.wikimedia.org</code>), and Wikidata (<code>www.wikidata.org</code>) for the dates of the article\'s subject shown in the timeline (only the article\'s item id is sent). As Wikimedia asks of programs that use its services, requests to its data interface name the program and its version ("WikiLume/" and the version number, with the project\'s address); these data requests carry no cookies and no account. These requests go straight from your browser to Wikimedia, which receives them as it would from any reader and handles them under the <a href="https://foundation.wikimedia.org/wiki/Policy:Privacy_policy">Wikimedia Foundation privacy policy</a>. WikiLume contacts no other server.</p>'],
      ['On-device summary', '<p>The optional summary uses the AI built into Chrome (the Summarizer API), which runs on your device. The article text is not sent to us. Chrome downloads its model once, only after you click to agree, and Chrome\'s own terms and privacy notice apply to that model.</p>'],
      ['Read-aloud', '<p>Articles are read aloud by voices installed on your device. Voices that work by sending the text to a server are not offered.</p>'],
      ['Permissions', '<ul><li><code>storage</code>: to keep your settings, bookmarks, reading history, highlights and notes, and reading stats.</li><li>Content script on <code>*://*.wikipedia.org/*</code>: to re-lay out Wikipedia articles. The extension requests no other site access.</li></ul>'],
      ['What we do not do', '<ul><li>No analytics, telemetry, crash reporting, advertising or tracking of any kind.</li><li>No remote code: everything that runs is inside the extension package.</li><li>No selling or transferring of user data to third parties.</li></ul>'],
      ['Children', '<p>The extension collects no data from anyone, including children.</p>'],
      ['Changes', '<p>If this policy changes, the new version will be published at this address with a new date.</p>'],
      ['Contact', '<p>Questions: <a href="https://github.com/DrummingBird1/wikilume/issues">https://github.com/DrummingBird1/wikilume/issues</a></p>'],
      ['Not affiliated', '<p class="note">WikiLume is an independent project. It is not affiliated with or endorsed by the Wikimedia Foundation. Wikipedia is a trademark of the Wikimedia Foundation. Article text is available under CC BY-SA 4.0.</p>'],
    ],
  },
  he: {
    title: 'מדיניות פרטיות – WikiLume', h1: 'מדיניות פרטיות', upd: 'עודכן לאחרונה: 2026-12-18',
    sections: [
      ['בקצרה', '<p>WikiLume לא אוסף, לא שומר בשרת, לא מוכר ולא משתף שום מידע אישי. אין בו מערכת חשבונות, אין אנליטיקה ואין פרסומות. הוא מדבר רק עם השרתים של ויקימדיה עצמה.</p>'],
      ['מה התוסף עושה עם המידע שלכם', '<ul><li><b>עמודים שאתם קוראים.</b> התוסף פועל בעמודי ערכים בוויקיפדיה (<code>*.wikipedia.org</code>) ומסדר מחדש את הערך שהדפדפן כבר טען. תוכן העמוד מעובד מקומית בדפדפן ואינו נשלח אלינו או לאף גורם אחר.</li><li><b>הגדרות.</b> הבחירות שלכם (ערכת נושא, גופן, גודל טקסט, ריווח, רוחב, קול ומהירות ההקראה, שפת ממשק, שפות חיפוש נוספות) נשמרות ב-<code>storage.sync</code> של הדפדפן, כך שהדפדפן עשוי לסנכרן אותן בין המכשירים שלכם דרך חשבון הדפדפן שלכם. אנחנו אף פעם לא מקבלים אותן.</li><li><b>סימניות.</b> ערכים שמורים ורשימת "לקרוא אחר כך" נשמרים ב-<code>storage.local</code> במכשיר שלכם בלבד.</li><li><b>היסטוריית קריאה.</b> שמות הערכים שפתחתם, כמה קראתם והמקום שבו עצרתם (הסעיף, מספר הפסקה וסכום ביקורת קצר של הטקסט שלה, לא הטקסט עצמו), עבור 200 הערכים האחרונים, נשמרים ב-<code>storage.local</code> במכשיר שלכם בלבד, כדי להציע "המשך קריאה". אפשר לכבות או לנקות אותה בכל רגע. היא לא נשלחת לשום מקום.</li><li><b>הדגשות והערות.</b> המילים שהדגשתם (עם כמה מילים סביבן, כדי למצוא אותן שוב), ההערות שכתבתם ומקומן בערך נשמרים ב-<code>storage.local</code> במכשיר שלכם בלבד. אפשר לכבות את ההדגשה ולמחוק הדגשות בכל רגע.</li><li><b>סטטיסטיקת קריאה.</b> לכל יום: כמה זמן קראתם (נספר רק כשערך פתוח בחזית ואתם משתמשים בו) ואילו ערכים פתחתם, לכ-400 יום, נשמרים ב-<code>storage.local</code> במכשיר שלכם בלבד. אפשר לכבות או לנקות בכל רגע.</li><li><b>אוספים וציטוטים.</b> שמות האוספים וסימוני "נקרא" נשמרים עם הסימניות. ציטוט נבנה במכשיר שלכם; כדי לציין את הגרסה הוא עשוי לקרוא את מספר הגרסה מוויקיפדיה.</li><li><b>אחרי עדכון.</b> WikiLume פותח עמוד מתוך התוסף שמספר מה השתנה, וזוכר עד שתסגרו אותו שהחלון הקופץ צריך להציג סיכום קצר. הקישורים לאתר המפתח ולעמודי התרומה הם קישורים רגילים שנפתחים רק בלחיצה.</li><li><b>גיבוי.</b> כשאתם מבקשים, WikiLume כותב למחשב שלכם קובץ עם הסימניות, היסטוריית הקריאה, ההדגשות וההערות, סטטיסטיקת הקריאה וההגדרות, וקורא קובץ שבחרתם. הקובץ לא מגיע לשום מקום אחר.</li></ul>'],
      ['בקשות רשת', '<p>הבקשות היחידות נשלחות לשרתים של ויקימדיה עצמה: ויקיפדיה (<code>*.wikipedia.org</code>) להצעות חיפוש, תצוגה מקדימה של קישורים, מטא-נתונים של הערך (כולל מספר הגרסה שמשמש בציטוט) ותמונות (בערך, בתוצאות החיפוש, בתצוגה המקדימה, בתמונת הכותרת, בתצוגה המוגדלת ובתמונות הקטנות שליד הסימניות, מהשרתים <code>upload.wikimedia.org</code> או <code>thumb.wikimedia.org</code>), וויקינתונים (<code>www.wikidata.org</code>) לתאריכי נושא הערך בציר הזמן (נשלח רק מזהה הפריט של הערך). כפי שוויקימדיה מבקשת מתוכנות שמשתמשות בשירותיה, הבקשות לממשק הנתונים שלה מציינות את שם התוכנה וגרסתה ("WikiLume/" ומספר הגרסה, עם כתובת הפרויקט); הבקשות האלה לנתונים נשלחות בלי עוגיות ובלי חשבון. הבקשות יוצאות ישירות מהדפדפן שלכם לוויקימדיה, שמקבלת אותן כמו מכל קורא אחר ומטפלת בהן לפי <a href="https://foundation.wikimedia.org/wiki/Policy:Privacy_policy">מדיניות הפרטיות של קרן ויקימדיה</a>. WikiLume לא פונה לשום שרת אחר.</p>'],
      ['סיכום במכשיר', '<p>הסיכום, שהוא לבחירתכם, משתמש ב-AI המובנה של Chrome (Summarizer API), שרץ במכשיר שלכם. טקסט הערך לא נשלח אלינו. Chrome מוריד את המודל פעם אחת, רק אחרי שלחצתם להסכמה, ועל המודל חלים התנאים והודעת הפרטיות של Chrome.</p>'],
      ['הקראה בקול', '<p>ההקראה משתמשת רק בקולות שמותקנים במכשיר שלכם. קולות שפועלים באמצעות שליחת הטקסט לשרת אינם מוצעים.</p>'],
      ['הרשאות', '<ul><li><code>storage</code>: לשמירת ההגדרות, הסימניות, היסטוריית הקריאה, ההדגשות וההערות וסטטיסטיקת הקריאה.</li><li>סקריפט תוכן על <code>*://*.wikipedia.org/*</code>: לסידור מחדש של ערכי ויקיפדיה. התוסף לא מבקש גישה לאף אתר אחר.</li></ul>'],
      ['מה אנחנו לא עושים', '<ul><li>בלי אנליטיקה, טלמטריה, דיווח קריסות, פרסום או מעקב מכל סוג.</li><li>בלי קוד מרוחק: כל מה שרץ נמצא בתוך חבילת התוסף.</li><li>בלי מכירה או העברה של מידע משתמשים לצדדים שלישיים.</li></ul>'],
      ['ילדים', '<p>התוסף לא אוסף מידע משום אדם, כולל ילדים.</p>'],
      ['שינויים', '<p>אם המדיניות תשתנה, הגרסה החדשה תפורסם בכתובת הזו עם תאריך חדש.</p>'],
      ['יצירת קשר', '<p>שאלות: <a href="https://github.com/DrummingBird1/wikilume/issues">https://github.com/DrummingBird1/wikilume/issues</a></p>'],
      ['אין קשר רשמי', '<p class="note">WikiLume הוא פרויקט עצמאי. הוא אינו קשור לקרן ויקימדיה ואינו מאושר על ידה. Wikipedia הוא סימן מסחרי של קרן ויקימדיה. טקסט הערכים זמין ברישיון CC BY-SA 4.0.</p>'],
    ],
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
<nav><a href="${t.home}#features">${t.nav[0]}</a><a href="${t.priv}">${t.nav[1]}</a><a href="${t.other[0]}" hreflang="${t.lang === 'en' ? 'he' : 'en'}">${t.other[1]}</a></nav></header></div>
`;
const foot = (t) => `<footer><div class="wrap">${t.foot}<br>${t.by}</div></footer>
</body>
</html>
`;

// the files in site/img are copies of the icon and the store screenshots
copy('extension/icons/icon128.png', 'site/img/icon.png');
for (const code of ['en', 'he']) {
  for (const s of shots) copy(`store-assets/screenshots/${code}/${s}.png`, `site/img/${code}-${s}.png`);
}

for (const k of ['en', 'he']) {
  const t = L[k];
  const p = P[k];
  const dir = k === 'en' ? 'site/' : 'site/he/';
  put(dir + 'index.html', head(t, t.title, t.desc) + `<section class="hero"><div class="wrap"><h1>${t.hero[0]}</h1><p>${t.hero[1]}</p>
<a class="btn" href="https://chromewebstore.google.com/detail/wikilume-%E2%80%93-clean-wikipedi/ijfhflgjhfnjfcjhcbfhgedpmgkikdlj">${t.cta[0]}</a><a class="btn ghost" href="#features">${t.cta[1]}</a></div></section>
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
</div>
` + foot(t));
  put(dir + 'privacy.html', head(t, p.title, p.title) + `<main class="wrap doc"><h1>${p.h1}</h1><p>${p.upd}</p>
${p.sections.map(([h, b]) => `<h2>${h}</h2>\n${b}`).join('\n')}
</main>
` + foot(t));
}
if (stale.length) {
  console.error(stale.join('\n'));
  process.exit(1);
}
console.log(checking ? 'site is up to date' : 'site written');
