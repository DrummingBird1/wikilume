/* WikiLume – the what's-new page. The background page opens it after every update (?from=<old version>) and once after the install
   (?welcome=1). Everything on it is in the extension package; the links leave only when clicked. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const R = WF.releases;

  function list(t, heading, keys) {
    if (!keys.length) return [];
    const ul = document.createElement('ul');
    ul.id = { wnAdded: 'added', wnChanged: 'changed', wnFixed: 'fixed' }[heading];
    for (const k of keys) {
      const li = document.createElement('li');
      li.textContent = t(k);
      ul.append(li);
    }
    const h = document.createElement('h2');
    h.textContent = t(heading);
    return [h, ul];
  }

  (async () => {
    const s = await WF.loadSettings();
    const lang = WF.resolveLang(s.uiLang, '');
    const t = WF.makeT(lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = WF.dirOf(lang);
    const q = new URLSearchParams(location.search);
    const version = chrome.runtime.getManifest().version;
    const rel = R.forVersion(version);
    const welcome = q.has('welcome');

    document.title = $('title').textContent = t(welcome ? 'wnWelcome' : 'wnTitle', { v: version });
    $('sub').textContent = t('wnName', { v: version, name: rel.name }) + (q.get('from') && R.parse(q.get('from')) ? ' · ' + t('wnFrom', { v: q.get('from') }) : '');
    $('intro').textContent = t(welcome ? 'wnWelcomeIntro' : 'wnIntro');
    $('lists').replaceChildren(...list(t, 'wnAdded', rel.added), ...list(t, 'wnChanged', rel.changed), ...(welcome ? [] : list(t, 'wnFixed', rel.fixed))); // a new reader has nothing that was fixed
    $('library').textContent = t('openLibrary');
    $('library').addEventListener('click', () => (location.href = '../library/library.html'));
    $('changelog').textContent = t('wnAll');
    $('changelog').href = R.CHANGELOG_URL;
    $('supportLabel').textContent = t('supportProject');
    $('site').textContent = t('moreFromSolvaris');
    $('site').href = R.siteFor(lang);
    $('donate').replaceChildren(...R.DONATE.map(([name, url]) => {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = name;
      return a;
    }));
    $('local').textContent = t('libLocal');
    $('disclaimer').textContent = t('disclaimer');
  })();
})();
