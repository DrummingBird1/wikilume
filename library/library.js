/* WikiLume – the library page: bookmarks, "read later", reading history and backups in one place. Everything is read from and written to
   this browser's own storage. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const { bookmarks: BM, history: HI, backup: BK } = WF;

  let t;
  let tab = 'all'; // all | later | history | backup
  let saved = [];
  let visits = [];

  const text = (id, key, vars) => ($(id).textContent = t(key, vars));

  function renderTabs() {
    const later = saved.filter((e) => BM.onList(e, 'later')).length;
    const tabs = [['all', t('bookmarks'), saved.length], ['later', t('readLater'), later], ['history', t('tabHistory'), visits.length], ['backup', t('backup'), 0]];
    const had = $('tabs').contains(document.activeElement);
    $('tabs').replaceChildren(...tabs.map(([id, label, n]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(tab === id));
      b.tabIndex = tab === id ? 0 : -1;
      b.textContent = label + (n ? ' (' + n + ')' : '');
      b.addEventListener('click', () => go(id));
      return b;
    }));
    if (had) $('tabs').querySelector('[aria-selected="true"]').focus();
  }

  function go(id) {
    tab = id;
    $('ask').hidden = true;
    render();
  }

  $('tabs').addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const all = Array.from($('tabs').children);
    const i = all.findIndex((b) => b.getAttribute('aria-selected') === 'true');
    all[(i + step * (document.documentElement.dir === 'rtl' ? -1 : 1) + all.length) % all.length].click();
  });

  /** The entries of the open tab after search and sorting. */
  function shown() {
    const q = $('q').value.trim();
    const list = (tab === 'history' ? visits : tab === 'later' ? saved.filter((e) => BM.onList(e, 'later')) : saved).filter((e) => BM.matches(e, q));
    const when = (e) => e.added || e.ts;
    const by = { new: (a, b) => when(b) - when(a), old: (a, b) => when(a) - when(b), title: (a, b) => a.title.localeCompare(b.title) }[$('sort').value];
    return list.slice().sort(by);
  }

  function extra(e) {
    if (tab === 'history') {
      const p = document.createElement('progress');
      p.max = 100;
      p.value = e.pct;
      p.setAttribute('aria-label', t('histProgress', { n: e.pct }));
      return p;
    }
    const b = document.createElement('button');
    const on = BM.onList(e, 'later');
    b.type = 'button';
    b.className = 'later';
    b.textContent = t('readLater');
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', t('readLater') + ': ' + e.title);
    b.addEventListener('click', () => BM.setList(BM.idOf(e), 'later', !on));
    return b;
  }

  function renderRows() {
    const list = shown();
    const onHistory = tab === 'history';
    const rows = onHistory ? list.map((e) => ({ ...e, desc: t('histProgress', { n: e.pct }), thumb: '' })) : list;
    const held = $('rows').contains(document.activeElement) ? [Array.from($('rows').children).findIndex((li) => li.contains(document.activeElement)), document.activeElement.className] : null;
    BM.renderList($('rows'), rows, { t, extra, onRemove: (e) => (onHistory ? HI.remove(e.host, e.key) : BM.remove(BM.idOf(e))) });
    if (held) {
      const li = $('rows').children[Math.min(held[0], rows.length - 1)];
      (li ? li.querySelector('.' + held[1].split(' ')[0]) : $('q')).focus();
    }
    const none = onHistory ? !visits.length : !saved.length;
    $('empty').hidden = !!rows.length;
    $('empty').textContent = t(!none ? 'noResults' : onHistory ? 'histEmpty' : 'bmEmpty');
    $('count').textContent = rows.length ? String(rows.length) : '';
  }

  function render() {
    renderTabs();
    $('panelList').hidden = tab === 'backup';
    $('panelBackup').hidden = tab !== 'backup';
    $('clear').hidden = tab !== 'history' || !visits.length;
    $('markdown').disabled = !saved.length;
    if (tab !== 'backup') renderRows();
  }

  function labels(lang) {
    document.documentElement.lang = lang;
    document.documentElement.dir = WF.dirOf(lang);
    document.title = text('title', 'libTitle');
    $('q').placeholder = t('libSearch');
    $('q').setAttribute('aria-label', t('libSearch'));
    text('sortLabel', 'libSort');
    $('sort').replaceChildren(...[['new', 'sortNew'], ['old', 'sortOld'], ['title', 'sortTitle']].map(([v, k]) => new Option(t(k), v)));
    text('clear', 'histClear');
    text('askText', 'libHistClearAsk');
    text('askYes', 'histClear');
    text('askNo', 'cancel');
    for (const id of ['backupHint', 'disclaimer', 'about']) text(id, id);
    text('save', 'backupSave');
    text('markdown', 'backupMarkdown');
    text('restore', 'backupRestore');
    text('withSettingsLabel', 'backupSettings');
    text('local', 'libLocal');
  }

  $('q').addEventListener('input', renderRows);
  $('sort').addEventListener('change', renderRows);
  $('clear').addEventListener('click', () => {
    $('ask').hidden = false;
    $('askNo').focus();
  });
  $('askNo').addEventListener('click', () => {
    $('ask').hidden = true;
    $('clear').focus();
  });
  $('askYes').addEventListener('click', async () => {
    $('ask').hidden = true;
    await HI.clear();
  });

  const day = () => new Date().toISOString().slice(0, 10);
  $('save').addEventListener('click', async () => BM.download('wikilume-backup-' + day() + '.json', await BK.exportAll()));
  $('markdown').addEventListener('click', () => BM.download('wikilume-' + day() + '.md', BK.toMarkdown(saved, t('libTitle')), 'text/markdown'));
  $('restore').addEventListener('click', async () => {
    $('message').textContent = '';
    try {
      const file = await BM.pickFile();
      text('message', 'backupDone', await BK.importAll(file, $('withSettings').checked));
    } catch (e) {
      if (e.message !== 'cancelled') text('message', 'bmImportError');
    }
  });

  let turn = 0;
  async function reload() {
    const mine = ++turn;
    const now = await Promise.all([BM.list(), HI.list()]);
    if (mine !== turn) return; // a newer change is being drawn already
    [saved, visits] = now;
    render();
  }

  (async () => {
    const s = await WF.loadSettings();
    const lang = WF.resolveLang(s.uiLang, '');
    t = WF.makeT(lang);
    labels(lang);
    await reload();
    BM.onChange(reload);
    HI.onChange(reload);
  })();
})();
