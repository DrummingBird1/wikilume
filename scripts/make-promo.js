// Renders the store promo images for each listing language from the icon and that language's screenshots in store-assets/screenshots/<code>/.
// Run: node scripts/make-promo.js   (after scripts/make-screenshots.js; needs Chrome)  ->  store-assets/promo/<code>/promo-{small-440x280,marquee-1400x560}.png
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ROOT, sleep, startChrome } = require('../tests/e2e/harness');

const OUT = path.join(ROOT, 'store-assets', 'promo');
const b64 = (f) => fs.readFileSync(path.join(ROOT, f)).toString('base64');
const icon = 'data:image/png;base64,' + b64('extension/icons/icon128.png');
const NAME = 'WikiLume';
// [code, direction, small tile tagline (<br> allowed), marquee tagline]
const LANGS = [
  ['en', 'ltr', 'Wikipedia,<br>made for reading.', 'A calm, free reading layout for Wikipedia.'],
  ['he', 'rtl', 'ויקיפדיה,<br>מותאמת לקריאה.', 'תצוגת קריאה רגועה וחינמית לוויקיפדיה.'],
  ['es', 'ltr', 'Wikipedia,<br>hecha para leer.', 'Una vista de lectura tranquila y gratuita para Wikipedia.'],
  ['fr', 'ltr', 'Wikipédia,<br>faite pour lire.', 'Une mise en page de lecture calme et gratuite pour Wikipédia.'],
  ['de', 'ltr', 'Wikipedia,<br>zum Lesen gemacht.', 'Eine ruhige, kostenlose Leseansicht für Wikipedia.'],
  ['pt-BR', 'ltr', 'Wikipédia,<br>feita para ler.', 'Um layout de leitura calmo e gratuito para a Wikipédia.'],
  ['ru', 'ltr', 'Википедия,<br>созданная для чтения.', 'Спокойный бесплатный режим чтения для Википедии.'],
  ['ja', 'ltr', '読むための<br>ウィキペディア', 'ウィキペディアを、落ち着いた無料の読書レイアウトで。'],
];

const base = `*{box-sizing:border-box;margin:0}body{font-family:'Segoe UI','Yu Gothic UI','Meiryo',system-ui,sans-serif;overflow:hidden;color:#fff;
background:linear-gradient(135deg,#4f46e5 0%,#2563eb 45%,#14b8a6 100%);position:relative}
.card{position:absolute;border-radius:16px;box-shadow:0 20px 50px rgba(15,23,42,.45);background-size:cover;background-position:top left;border:1px solid rgba(255,255,255,.4)}
.brand{display:flex;align-items:center;gap:18px;position:absolute}
.brand img{border-radius:22%;box-shadow:0 8px 24px rgba(15,23,42,.35)}
.brand b{font-weight:700;letter-spacing:-.02em}
.tag{position:absolute;font-weight:500;opacity:.95}`;

/** The two pictures for one language, from that language's own screenshots; right-to-left languages are mirrored. */
function pages([code, dir, tagSmall, tagBig]) {
  const shotA = 'data:image/png;base64,' + b64(`store-assets/screenshots/${code}/1-reader.png`);
  const shotB = 'data:image/png;base64,' + b64(`store-assets/screenshots/${code}/2-dark.png`);
  const s = dir === 'rtl' ? 'left' : 'right';
  const e = dir === 'rtl' ? 'right' : 'left';
  const small = `<style>${base}
body{width:440px;height:280px}
.card{width:300px;height:190px;${s}:-100px;bottom:-60px;transform:rotate(${dir === 'rtl' ? 6 : -6}deg);background-image:url(${shotA});background-size:560px auto;background-position:top ${e}}
.brand{${e}:26px;top:30px}.brand img{width:64px;height:64px}.brand b{font-size:38px}
.tag{${e}:28px;top:112px;font-size:20px;line-height:1.3;width:210px}</style>
<div dir="${dir}"><div class="brand"><img src="${icon}"><b dir="ltr">${NAME}</b></div><div class="tag">${tagSmall}</div><div class="card"></div></div>`;
  const marquee = `<style>${base}
body{width:1400px;height:560px}
.card{width:520px;height:330px;background-size:860px auto;background-position:top ${e}}
.c1{${s}:40px;top:60px;transform:rotate(${dir === 'rtl' ? -3 : 3}deg);background-image:url(${shotA})}
.c2{${s}:210px;top:190px;transform:rotate(${dir === 'rtl' ? 4 : -4}deg);background-image:url(${shotB})}
.brand{${e}:80px;top:150px}.brand img{width:110px;height:110px}.brand b{font-size:84px}
.tag{${e}:84px;top:300px;font-size:34px;line-height:1.3;width:560px}</style>
<div dir="${dir}"><div class="brand"><img src="${icon}"><b dir="ltr">${NAME}</b></div><div class="tag">${tagBig}</div><div class="card c2"></div><div class="card c1"></div></div>`;
  return [['promo-small-440x280.png', small, 440, 280], ['promo-marquee-1400x560.png', marquee, 1400, 560]];
}

(async () => {
  const browser = await startChrome({ real: true });
  try {
    const tab = await browser.newTab('about:blank');
    for (const lang of LANGS) for (const [file, html, w, h] of pages(lang)) {
      const dir = path.join(OUT, lang[0]);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = path.join(os.tmpdir(), 'wf-promo-' + file + '.html');
      fs.writeFileSync(tmp, '<!doctype html><meta charset="utf-8">' + html);
      await tab.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      await tab.nav('file:///' + tmp.split(path.sep).join('/'), 1200);
      await sleep(300);
      const shot = await tab.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(dir, file), Buffer.from(shot.result.data, 'base64'));
      console.log(`wrote store-assets/promo/${lang[0]}/${file}`);
      fs.rmSync(tmp, { force: true });
    }
    tab.close();
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
