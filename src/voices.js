/* WikiLume – which voices may read an article aloud. Browsers also offer voices that send the text to a server (Chrome's "Google …", Edge's
   "Online" voices); those are left out, because the article must not leave the device. Pure (test/voices.test.js). */
(function (global) {
  'use strict';

  const base = (l) => String(l || '').toLowerCase().replace('_', '-').split('-')[0].replace(/^iw$/, 'he');

  /** On-device voices for the language of the article. */
  const forLanguage = (voices, lang) => Array.from(voices).filter((v) => v.localService === true && base(v.lang) === base(lang));

  /** The voice the reader chose, else the browser's default, else the first. */
  const choose = (voices, name) => voices.find((v) => v.name === name) || voices.find((v) => v.default) || voices[0] || null;

  global.WF = global.WF || {};
  global.WF.voices = { forLanguage, choose };
})(globalThis);
