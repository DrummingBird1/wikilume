// Store descriptions (rule R-AI-39): one plain-text file per interface language, with the full structure and every link.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const dir = path.join(root, 'store-assets', 'descriptions');
// _locales folder names use "_" (pt_BR); description files use the store's code (pt-BR)
const codeOf = (folder) => folder.replace('_', '-');
const locales = fs.readdirSync(path.join(root, 'extension', '_locales'));

const LINKS = [
  'https://solvaris-website.pages.dev/projects/wikilume/',
  'https://solvaris-website.pages.dev/',
  'https://drummingbird1.github.io/wikilume/privacy.html',
  'https://github.com/DrummingBird1/wikilume/issues',
  'https://ko-fi.com/solvaris1',
  'https://buymeacoffee.com/solvaris',
  'https://www.patreon.com/c/Solvaris',
];
// one heading per section, in this order: reading, looks, library, tools, privacy, what is new, how it works, links
const HEADINGS = ['📖', '🎨', '📚', '🧭', '🔒', '✨', '⚙️', '🔗'];
const version = JSON.parse(fs.readFileSync(path.join(root, 'extension', 'manifest.json'), 'utf8')).version;

test('every interface language has a description file, and there are no others', () => {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.txt')).map((f) => f.slice(0, -4)).sort();
  assert.deepStrictEqual(files, locales.map(codeOf).sort());
});

for (const folder of locales) {
  const code = codeOf(folder);
  test(`description ${code}: structure, links, plain text, length`, () => {
    const file = path.join(dir, code + '.txt');
    assert.ok(fs.existsSync(file), `store-assets/descriptions/${code}.txt is missing`);
    const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    for (const url of LINKS) assert.ok(text.includes(url), `${code}: link missing: ${url}`);
    // the headings appear at the start of a line, in order
    let at = -1;
    for (const h of HEADINGS) {
      const i = text.indexOf('\n' + h, at + 1);
      assert.ok(i > at, `${code}: heading ${h} missing or out of order`);
      at = i;
    }
    assert.ok(text.includes(version), `${code}: the "new in" section does not name version ${version}`);
    assert.ok(/^• /m.test(text), `${code}: no "• " bullets`);
    assert.ok(text.includes('"storage"'), `${code}: does not name the "storage" permission`);
    assert.ok(text.includes('CC BY-SA 4.0'), `${code}: lacks the CC BY-SA 4.0 notice`);
    // Chrome Web Store and Edge show plain text: no Markdown
    assert.ok(!/^\s*#|\*\*|__|\[[^\]]*\]\(|`|^\s*[-*+] /m.test(text), `${code}: contains Markdown`);
    // Edge allows 10,000 characters, Chrome 16,000
    assert.ok([...text].length <= 10000, `${code}: longer than Edge's 10,000 characters`);
    // no personal details: the publisher is Solvaris
    assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}|[A-Z]:\\|\/Users\/|idanlights/i.test(text), `${code}: personal address, e-mail or local path`);
    // line endings follow the checkout (git may write CRLF on Windows); the stores accept both
    assert.ok(text.charCodeAt(0) !== 0xfeff, `${code}: starts with a byte-order mark`);
  });
}
