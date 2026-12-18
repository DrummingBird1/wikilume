// Builds store-ready zips (no dependencies):   node scripts/pack.js
//   dist/chrome/wikilume-<version>-chrome.zip    Chrome Web Store
//   dist/edge/wikilume-<version>-edge.zip        Edge Add-ons (the same files)
//   dist/firefox/wikilume-<version>-firefox.zip  addons.mozilla.org (its own manifest)
// dist/ holds only these packages, one folder per browser (rule R-AI-40); store pictures and texts live in store-assets/.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = path.join(__dirname, '..');
const ext = path.join(root, 'extension'); // what ships; inside the zip the layout stays the same (manifest.json at the top)
const manifest = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
const DIRS = ['icons', 'popup', 'library', 'whatsnew', 'src', '_locales'];

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

function dosDateTime(d) {
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

/** Minimal zip writer: deflate, UTF-8 names, forward slashes (what the stores expect). */
function makeZip(entries) {
  const locals = [];
  const central = [];
  let offset = 0;
  // the time of the last commit that touched a shipped file, not the clock: the same extension always gives the same zip, whatever else changed
  let when = new Date();
  try {
    const seconds = Number(require('child_process').execFileSync('git', ['log', '-1', '--format=%ct', '--', 'manifest.json', ...DIRS], { cwd: ext, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
    if (seconds) when = new Date(seconds * 1000);
  } catch (e) {
    /* not a git checkout */
  }
  const { time, date } = dosDateTime(when);
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const comp = zlib.deflateRawSync(data, { level: 9 });
    const crc = crc32(data);

    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt16LE(time, 10);
    lh.writeUInt16LE(date, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    locals.push(lh, nameBuf, comp);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(time, 12);
    ch.writeUInt16LE(date, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(offset, 42);
    central.push(ch, nameBuf);

    offset += lh.length + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(path.join(ext, dir), { withFileTypes: true })) {
    const rel = dir + '/' + e.name;
    if (e.isDirectory()) out.push(...walk(rel));
    else if (!/^(\.DS_Store|Thumbs\.db|desktop\.ini)$/.test(e.name)) out.push(rel);
  }
  return out.sort();
}

/** The manifest of each store. The code is the same everywhere. */
const MANIFESTS = {
  chrome: (m) => m,
  edge: (m) => m, // the same package under its own name, so that each store's upload can be told apart
  firefox: (m) => ({
    ...m,
    // Firefox MV3 runs background code as an event page (scripts), not as a service worker
    background: { scripts: ['src/releases.js', 'src/stats.js', m.background.service_worker] }, // what the service worker imports itself
    // Firefox needs an add-on id (also required for storage.sync) and a data-collection declaration. The id is permanent: it is live on AMO.
    browser_specific_settings: {
      gecko: {
        id: 'wikilume@drummingbird1.github.io',
        strict_min_version: '140.0',
        data_collection_permissions: { required: ['none'] },
      },
      // Firefox for Android learned the data-collection key in 142 (web-ext lint warns about an older minimum)
      gecko_android: { strict_min_version: '142.0' },
    },
  }),
};

/** [{ name, data }] of a package. Text files get LF line ends, so the same commit gives the same bytes on every computer. */
function files(variant) {
  const entries = [{ name: 'manifest.json', data: Buffer.from(JSON.stringify(MANIFESTS[variant](manifest), null, 2) + '\n', 'utf8') }];
  for (const d of DIRS) {
    for (const rel of walk(d)) {
      const raw = fs.readFileSync(path.join(ext, rel));
      entries.push({ name: rel, data: /\.(js|css|html|json)$/.test(rel) ? Buffer.from(raw.toString('utf8').replace(/\r\n/g, '\n'), 'utf8') : raw });
    }
  }
  return entries;
}

/** Names in a zip's own table of contents, to check what was really written. */
function listZip(buf) {
  const names = [];
  for (let i = buf.readUInt32LE(buf.length - 6); buf.readUInt32LE(i) === 0x02014b50; ) {
    const n = buf.readUInt16LE(i + 28);
    names.push(buf.toString('utf8', i + 46, i + 46 + n));
    i += 46 + n + buf.readUInt16LE(i + 30) + buf.readUInt16LE(i + 32);
  }
  return names;
}

function build(variant) {
  const entries = files(variant);
  const zip = makeZip(entries);
  const outDir = path.join(root, 'dist', variant);
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, `wikilume-${manifest.version}-${variant}.zip`);
  fs.writeFileSync(file, zip);
  const written = listZip(fs.readFileSync(file));
  if (written.join() !== entries.map((e) => e.name).join()) throw new Error(`${file}: the zip does not hold what was packed`);
  const sha = require('crypto').createHash('sha256').update(zip).digest('hex');
  console.log(`${path.relative(root, file)}  ${entries.length} files, ${(zip.length / 1024).toFixed(1)} KB  sha256 ${sha}`);
}

if (require.main === module) Object.keys(MANIFESTS).forEach(build);
module.exports = { files, MANIFESTS };
