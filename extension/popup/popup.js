(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const BM = WF.bookmarks;
  const HI = WF.history;
  let settings;
  let tab = null; // 'saved' | 'settings' – chosen once, after the first load
  let all = [];
  let hist = [];

  const R = WF.releases;
  let whatsNew = null; // { version, from, open } after an update, until the reader closes the summary

  // set from script: tools/check.js treats an http address in popup.html as a remote resource
  [$('donateKofi').href, $('donateBmc').href, $('donatePatreon').href] = R.DONATE.map(([, url]) => url);

  const T = () => WF.makeT(WF.resolveLang(settings.uiLang, ''));

  function renderTabs(t) {
    const box = $('tabs');
    box.replaceChildren();
    [['saved', t('tabSaved') + (all.length ? ' (' + all.length + ')' : '')], ['history', t('tabHistory')], ['settings', t('tabSettings')]].forEach(([id, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.textContent = label;
      b.setAttribute('aria-selected', String(tab === id)); // a tab is selected, not pressed (aria-pressed is not allowed on role=tab)
      b.addEventListener('click', () => { tab = id; render(); });
      box.append(b);
    });
    $('panelSaved').hidden = tab !== 'saved';
    $('panelHistory').hidden = tab !== 'history';
    $('panelSettings').hidden = tab !== 'settings';
  }

  function renderSaved(t) {
    const input = $('bmFilter');
    input.placeholder = t('bmFilter');
    input.setAttribute('aria-label', t('bmFilter'));
    input.hidden = !all.length;
    const shown = all.filter((e) => BM.matches(e, input.value.trim()));
    BM.renderList($('bmList'), shown, { t, newTab: true, onRemove: (e) => BM.remove(BM.idOf(e)) });
    $('bmEmpty').hidden = !!shown.length;
    $('bmEmpty').textContent = all.length ? t('noResults') : t('bmEmpty');
    $('bmLibrary').textContent = t('openLibrary');
    const ex = $('bmExport');
    ex.textContent = t('bmExport');
    ex.disabled = !all.length;
  }

  function renderHistory(t) {
    // reuse the bookmark row renderer: the progress goes where the description would be
    const rows = hist.map((e) => ({ host: e.host, key: e.key, title: e.title, desc: t('histProgress', { n: e.pct }), thumb: '' }));
    BM.renderList($('histList'), rows, { t, newTab: true, onRemove: (e) => HI.remove(e.host, e.key) });
    $('histEmpty').hidden = !!hist.length;
    $('histEmpty').textContent = t('histEmpty');
    const c = $('histClear');
    c.textContent = t('histClear');
    c.disabled = !hist.length;
  }

  /** After an update: what is new in a few lines, until closed. A link to the full page stays in the header. */
  function renderWhatsNew(t) {
    const version = chrome.runtime.getManifest().version;
    $('wnLink').textContent = t('wnShort');
    const show = !!(whatsNew && whatsNew.open && whatsNew.version === version);
    $('wn').hidden = !show;
    if (!show) return;
    const rel = R.forVersion(version);
    $('wnHead').textContent = t('wnTitle', { v: version });
    $('wnLines').replaceChildren(...rel.summary.slice(0, 5).map((k) => {
      const li = document.createElement('li');
      li.textContent = t(k);
      return li;
    }));
    $('wnMore').textContent = t('wnMore');
    $('wnClose').textContent = '×';
    $('wnClose').title = t('close');
    $('wnClose').setAttribute('aria-label', t('close'));
  }

  function render() {
    const t = T();
    const lang = WF.resolveLang(settings.uiLang, '');
    document.documentElement.lang = lang;
    document.documentElement.dir = WF.dirOf(lang);

    $('free').textContent = t('popupFree');
    renderWhatsNew(t);
    renderTabs(t);
    renderSaved(t);
    renderHistory(t);

    $('enableLabel').textContent = t('enable');
    $('enableHint').textContent = t('enableHint');
    $('themeLabel').textContent = t('theme');
    $('previewsLabel').textContent = t('previews');
    $('histLabel').textContent = t('histRemember');
    $('histHint').textContent = t('histRememberHint');
    $('langLabel').textContent = t('uiLanguage');
    $('hlLabel').textContent = t('highlightsSetting');
    $('hlHint').textContent = t('highlightsHint');
    $('statsLabel').textContent = t('statsKeep');
    $('statsHint').textContent = t('histRememberHint');
    $('hint').textContent = t('reloadHint');
    $('about').textContent = t('about');
    $('moreSolvaris').textContent = t('moreFromSolvaris');
    $('moreSolvaris').href = R.siteFor(lang);
    $('supportLabel').textContent = t('supportProject');

    $('enabled').checked = !!settings.enabled;
    $('previews').checked = !!settings.previews;
    $('historyOn').checked = settings.history !== false;
    $('highlightsOn').checked = settings.highlights !== false;
    $('statsOn').checked = settings.stats !== false;

    const seg = $('theme');
    seg.replaceChildren();
    [['auto', 'themeAuto'], ['light', 'themeLight'], ['sepia', 'themeSepia'], ['dark', 'themeDark'], ['black', 'themeBlack'], ['wiki', 'themeWiki']].forEach(([val, key]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = t(key);
      b.setAttribute('aria-pressed', String(settings.theme === val));
      b.addEventListener('click', () => save({ theme: val }));
      seg.append(b);
    });

    const sel = $('uiLang');
    sel.replaceChildren();
    [['auto', t('langAuto')], ...WF.UI_LANGS].forEach(([v, l]) => {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = l;
      sel.append(o);
    });
    sel.value = settings.uiLang;
  }

  function save(patch) {
    Object.assign(settings, patch);
    WF.saveSettings(patch);
    render();
  }

  let turn = 0;
  async function reloadList() {
    const mine = ++turn;
    const now = await BM.list();
    if (mine !== turn) return; // a newer change is being drawn already
    all = now;
    if (settings) render();
  }

  $('enabled').addEventListener('change', (e) => save({ enabled: e.target.checked }));
  $('historyOn').addEventListener('change', (e) => save({ history: e.target.checked }));
  $('highlightsOn').addEventListener('change', (e) => save({ highlights: e.target.checked }));
  $('statsOn').addEventListener('change', (e) => save({ stats: e.target.checked }));
  $('histClear').addEventListener('click', () => HI.clear());
  HI.onChange(async () => { hist = await HI.list(); if (settings) render(); });
  $('previews').addEventListener('change', (e) => save({ previews: e.target.checked }));
  $('uiLang').addEventListener('change', (e) => save({ uiLang: e.target.value }));
  $('bmFilter').addEventListener('input', () => renderSaved(T()));
  $('bmLibrary').addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('library/library.html') });
    window.close();
  });
  $('bmExport').addEventListener('click', () => {
    BM.download('wikilume-bookmarks-' + new Date().toLocaleDateString('sv-SE') + '.json', BM.exportJSON(all));
  });
  BM.onChange(reloadList);

  $('wnClose').addEventListener('click', () => {
    whatsNew = Object.assign({}, whatsNew, { open: false });
    chrome.storage.local.set({ whatsNew });
    render();
    $('wnLink').focus();
  });

  Promise.all([WF.loadSettings(), BM.list(), HI.list(), chrome.storage.local.get('whatsNew')]).then(([s, list, h, wn]) => {
    settings = s;
    whatsNew = wn.whatsNew || null;
    all = list;
    hist = h;
    tab = all.length ? 'saved' : 'settings';
    render();
  });
})();
