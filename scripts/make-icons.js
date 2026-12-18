// Generates icons/icon{16,32,48,128}.png (no dependencies). Run: node scripts/make-icons.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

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
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

// signed distance helpers (in unit square coordinates 0..1)
const sdRoundRect = (x, y, r) => {
  const qx = Math.abs(x - 0.5) - (0.5 - r);
  const qy = Math.abs(y - 0.5) - (0.5 - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};
const sdSegment = (px, py, ax, ay, bx, by) => {
  const pax = px - ax, pay = py - ay, bax = bx - ax, bay = by - ay;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h);
};

// The "lit W" (chosen 2026-12-18), in 128-unit coordinates; it matches the in-page logo in src/content.js:
// a rounded tile (inset 4, radius 30) with a diagonal indigo-to-teal gradient and a soft highlight at the top,
// a white W with round ends and joins, and a warm point of light over the middle peak.
const U = 128;
const W = [[26, 52], [44, 98], [64, 62], [84, 98], [102, 52]].map(([x, y]) => [x / U, y / U]);
const STROKE = 7 / U; // half of the 14-unit stroke
const DOT = { x: 64 / U, y: 29 / U, r: 10 / U };
const C0 = [0x4f, 0x46, 0xe5], C1 = [0x0d, 0x94, 0x88], LIGHT = [0xfc, 0xd3, 0x4d];
const INSET = 4 / U, SIDE = 120 / U;

function render(size) {
  const SS = 6; // supersampling
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = (x + (sx + 0.5) / SS) / size;
          const v = (y + (sy + 0.5) / SS) / size;
          const tu = (u - INSET) / SIDE, tv = (v - INSET) / SIDE; // position inside the tile, 0..1
          if (tu < 0 || tv < 0 || tu > 1 || tv > 1 || sdRoundRect(tu, tv, 30 / 120) > 0) continue; // outside the tile
          const k = Math.min(1, Math.max(0, (tu + tv) / 2));
          let c = C0.map((c0, i) => c0 + (C1[i] - c0) * k);
          const hl = tv < 0.5 ? 0.22 * (1 - tv / 0.5) : 0; // the highlight fades out halfway down
          c = c.map((ch) => ch * (1 - hl) + 255 * hl);
          let d = Infinity;
          for (let i = 0; i < W.length - 1; i++) d = Math.min(d, sdSegment(u, v, W[i][0], W[i][1], W[i + 1][0], W[i + 1][1]));
          if (d <= STROKE) c = [255, 255, 255];
          else if (Math.hypot(u - DOT.x, v - DOT.y) <= DOT.r) c = LIGHT;
          r += c[0]; g += c[1]; b += c[2]; a += 255;
        }
      }
      const n = SS * SS;
      const o = y * (size * 4 + 1) + 1 + x * 4;
      const cov = a / (255 * n);
      raw[o] = cov ? Math.round(r / (cov * n)) : 0;
      raw[o + 1] = cov ? Math.round(g / (cov * n)) : 0;
      raw[o + 2] = cov ? Math.round(b / (cov * n)) : 0;
      raw[o + 3] = Math.round(cov * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = path.join(__dirname, '..', 'extension', 'icons');
fs.mkdirSync(out, { recursive: true });
for (const s of [16, 32, 48, 128]) {
  fs.writeFileSync(path.join(out, `icon${s}.png`), render(s));
  console.log('wrote icon' + s + '.png');
}
fs.writeFileSync(path.join(__dirname, '..', 'store-assets', 'edge-logo-300x300.png'), render(300)); // the Edge store asks for a larger logo
console.log('wrote store-assets/edge-logo-300x300.png');
fs.copyFileSync(path.join(out, 'icon128.png'), path.join(__dirname, '..', 'store-assets', 'icon128.png')); // the store icon, next to the other store pictures
console.log('wrote store-assets/icon128.png');
