/* WikiLume – the library page: bookmarks with collections and read marks, the read-later queue, reading history, highlights and notes,
   reading stats and backups in one place. Everything is read from and written to this browser's own storage. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const { bookmarks: BM, history: HI, backup: BK, notes: NO, stats: ST, releases: R } = WF;

  const TABS = ['all', 'later', 'history', 'notes', 'stats', 'backup'];
  let t;
  let lang = 'en';
  let settings = null;
  let tab = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'all';
  let saved = [];
  let visits = [];
  let notes = [];
  let days = {};

  const text = (id, key, vars) => ($(id).textContent = t(key, vars));
  const el = (tag, cls, ...kids) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    e.append(...kids.filter((k) => k != null));
    return e;
  };
  const button = (label, cls, onClick) => {
    const b = el('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  };

  function renderTabs() {
    const later = BM.queue(saved).length;
    const tabs = [['all', t('bookmarks'), saved.length], ['later', t('readLater'), later], ['history', t('tabHistory'), visits.length], ['notes', t('highlights'), notes.length], ['stats', t('stats'), 0], ['backup', t('backup'), 0]];
    const had = $('tabs').contains(document.activeElement);
    $('tabs').replaceChildren(...tabs.map(([id, label, n]) => {
      const b = button(label + (n ? ' (' + n + ')' : ''), null, () => go(id));
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(tab === id));
      b.tabIndex = tab === id ? 0 : -1;
      return b;
    }));
    if (had) $('tabs').querySelector('[aria-selected="true"]').focus();
  }

  function go(id) {
    tab = id;
    history.replaceState(null, '', '#' + id);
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

  /* ---- bookmarks, queue, history ---- */

  /** The entries of the open tab after the filters, search and sorting. The queue keeps its own order. */
  function shown() {
    const q = $('q').value.trim();
    if (tab === 'later') return BM.queue(saved).filter((e) => BM.matches(e, q));
    let list = (tab === 'history' ? visits : saved).filter((e) => BM.matches(e, q));
    if (tab === 'all') {
      const c = $('coll').value;
      if (c) list = list.filter((e) => BM.collectionsOf(e).includes(c));
      const st = $('state').value;
      if (st) list = list.filter((e) => (st === 'read') === !!e.done);
    }
    const when = (e) => e.added || e.ts;
    const by = { new: (a, b) => when(b) - when(a), old: (a, b) => when(a) - when(b), title: (a, b) => a.title.localeCompare(b.title) }[$('sort').value];
    return list.slice().sort(by);
  }

  function extra(e) {
    if (tab === 'history') {
      const p = el('progress');
      p.max = 100;
      p.value = e.pct;
      p.setAttribute('aria-label', t('histProgress', { n: e.pct }));
      return p;
    }
    const id = BM.idOf(e);
    const box = el('span', 'row-tools');
    if (tab === 'later') {
      const q = BM.queue(saved);
      const i = q.findIndex((x) => BM.idOf(x) === id);
      const up = button('↑', 'step up', () => BM.move(id, -1));
      up.disabled = i <= 0;
      up.setAttribute('aria-label', t('moveUp') + ': ' + e.title);
      const down = button('↓', 'step down', () => BM.move(id, 1));
      down.disabled = i >= q.length - 1;
      down.setAttribute('aria-label', t('moveDown') + ': ' + e.title);
      box.append(up, down);
    }
    const on = BM.onList(e, BM.LATER);
    const later = button(t('readLater'), 'later', () => BM.setList(id, BM.LATER, !on));
    later.setAttribute('aria-pressed', String(on));
    later.setAttribute('aria-label', t('readLater') + ': ' + e.title);
    const read = button(t('markRead'), 'read', () => BM.setDone(id, !e.done));
    read.setAttribute('aria-pressed', String(!!e.done));
    read.setAttribute('aria-label', t('markRead') + ': ' + e.title);
    const coll = button(t('collections'), 'coll', () => editCollections(e));
    coll.setAttribute('aria-label', t('collections') + ': ' + e.title);
    box.append(later, read, coll);
    return box;
  }

  function renderRows() {
    const list = shown();
    const onHistory = tab === 'history';
    const rows = onHistory ? list.map((e) => ({ ...e, desc: t('histProgress', { n: e.pct }), thumb: '' })) : list;
    // keep the focus on the same article and the same control after the list is drawn again (a moved item keeps its focus)
    let held = null;
    if ($('rows').contains(document.activeElement)) {
      const at = Array.from($('rows').children).findIndex((li) => li.contains(document.activeElement));
      const prev = $('rows').__rows || [];
      held = { at, id: prev[at] ? BM.idOf(prev[at]) : '', cls: document.activeElement.className };
    }
    BM.renderList($('rows'), rows, { t, extra, onRemove: (e) => (onHistory ? HI.remove(e.host, e.key) : BM.remove(BM.idOf(e))) });
    if (!onHistory) {
      Array.from($('rows').children).forEach((li, i) => {
        const e = rows[i];
        li.classList.toggle('done', !!e.done);
        const names = BM.collectionsOf(e);
        if (names.length) li.querySelector('.wf-bm-text').append(el('span', 'tags', ...names.map((n) => el('span', null, n))));
      });
    }
    $('rows').__rows = rows;
    if (held) {
      const same = rows.findIndex((e) => BM.idOf(e) === held.id);
      const li = $('rows').children[same >= 0 ? same : Math.min(held.at, rows.length - 1)];
      const sel = held.cls ? '.' + held.cls.trim().split(/\s+/).join('.') : '';
      let target = li && sel ? li.querySelector(sel) : null;
      if (target && target.disabled) target = li.querySelector('.step:not([disabled])'); // moved to the top or the bottom
      (target || (li && li.querySelector('a')) || $('q')).focus();
    }
    const none = onHistory ? !visits.length : tab === 'later' ? !BM.queue(saved).length : !saved.length;
    $('empty').hidden = !!rows.length;
    $('empty').textContent = t(!none ? 'noResults' : onHistory ? 'histEmpty' : tab === 'later' ? 'laterEmpty' : 'bmEmpty');
    $('count').textContent = rows.length ? String(rows.length) : '';
  }

  /* ---- collections dialog ---- */

  let editing = null;
  function editCollections(e) {
    editing = e;
    const mine = new Set(BM.collectionsOf(e));
    text('collHead', 'collections');
    $('collFor').textContent = e.title;
    $('collChecks').replaceChildren(...BM.allCollections(saved).map((name) => {
      const cb = el('input');
      cb.type = 'checkbox';
      cb.value = name;
      cb.checked = mine.has(name);
      return el('label', null, cb, ' ', name);
    }));
    $('collNew').value = '';
    $('collDlg').showModal();
  }
  // the form's own submit, not the dialog's close event: that one comes later, and in a background tab maybe much later
  $('collDlg').querySelector('form').addEventListener('submit', async (ev) => {
    const target = editing;
    editing = null;
    if (!ev.submitter || ev.submitter.value !== 'save' || !target) return;
    const names = Array.from($('collChecks').querySelectorAll('input:checked')).map((c) => c.value);
    names.push(...$('collNew').value.split(',').map((x) => x.trim()).filter(Boolean));
    await BM.setCollections(BM.idOf(target), names);
  });

  function renderFilters() {
    const names = BM.allCollections(saved);
    const cur = $('coll').value;
    $('coll').replaceChildren(new Option(t('allCollections'), ''), ...names.map((n) => new Option(n, n)));
    $('coll').value = names.includes(cur) ? cur : '';
    $('collBox').hidden = tab !== 'all' || !names.length;
    $('stateBox').hidden = tab !== 'all';
    $('sortBox').hidden = tab === 'later' || tab === 'notes';
  }

  /* ---- highlights and notes ---- */

  function renderNotes() {
    const q = $('q').value.trim();
    const list = notes.filter((n) => NO.matches(n, q));
    const groups = new Map();
    for (const n of list.slice().sort((a, b) => b.updated - a.updated)) {
      const k = n.host + '|' + n.key;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(n);
    }
    $('notes').replaceChildren(...Array.from(groups.values()).map((items) => {
      const a = el('a', null, items[0].title);
      a.href = 'https://' + items[0].host + '/wiki/' + encodeURIComponent(items[0].key);
      a.dir = 'auto';
      const h3 = el('h3', null, a, ' ', el('small', null, items[0].host.split('.')[0]));
      return el('section', 'note-group', h3, ...items.map((n) => {
        const quote = el('blockquote', null, n.quote);
        quote.dir = 'auto';
        const body = el('div', null, quote);
        if (n.note) {
          const p = el('p', null, n.note);
          p.dir = 'auto';
          body.append(p);
        }
        const rm = button('×', 'wf-bm-rm', () => NO.remove(n));
        rm.title = t('removeHighlight');
        rm.setAttribute('aria-label', t('removeHighlight') + ': ' + n.quote.slice(0, 60));
        return el('div', 'note-item hl-' + n.color, body, rm);
      }));
    }));
    $('empty').hidden = !!list.length;
    $('empty').textContent = t(notes.length ? 'noResults' : 'notesEmpty');
    $('count').textContent = list.length ? String(list.length) : '';
  }

  /* ---- reading stats ---- */

  const minutes = (ms) => Math.round(ms / 60000);
  const fmtNum = (n) => new Intl.NumberFormat(lang).format(n);

  function renderStats() {
    const goal = Number(settings.goal) || 0;
    const s = ST.summarize(days, new Date(), goal);
    const card = (big, small, extraEl) => el('div', 'card', el('b', null, big), el('span', null, small), extraEl || null);
    let goalBar = null;
    if (s.goal) {
      goalBar = el('progress');
      goalBar.max = 100;
      goalBar.value = s.goal.pct;
      goalBar.setAttribute('aria-label', t('goalProgress', { n: s.goal.pct }));
    }
    $('cards').replaceChildren(
      card(t('minutesShort', { n: fmtNum(minutes(s.today.ms)) }), s.goal ? t('todayGoal', { n: s.goal.min }) : t('today'), goalBar),
      card(t('minutesShort', { n: fmtNum(minutes(s.week.ms)) }), t('thisWeekArticles', { n: fmtNum(s.week.articles) })),
      card(t('daysCount', { n: fmtNum(s.streak) }), t('streakBest', { n: fmtNum(s.best) })),
      card(t('hoursShort', { n: fmtNum(Math.round(s.year.ms / 360000) / 10) }), t('yearSummary', { y: new Date().getFullYear(), a: fmtNum(s.year.articles), d: fmtNum(s.year.days) }))
    );
    text('weeksHead', 'weeksHead');
    const max = Math.max(1, ...s.weeks.map((w) => w.ms));
    $('weeks').replaceChildren(...s.weeks.map((w) => {
      const bar = el('i');
      bar.style.height = Math.round((w.ms / max) * 100) + '%';
      const date = new Date(w.start + 'T12:00:00');
      const label = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(date);
      const col = el('div', 'week', el('span', null, fmtNum(w.articles)), bar, el('span', null, label));
      col.setAttribute('role', 'img');
      col.setAttribute('aria-label', t('weekBar', { d: label, m: fmtNum(minutes(w.ms)), a: fmtNum(w.articles) }));
      col.title = col.getAttribute('aria-label');
      return col;
    }));
    $('goal').replaceChildren(...ST.GOALS.map((g) => new Option(g ? t('minutesShort', { n: g }) : t('goalNone'), String(g))));
    $('goal').value = String(goal);
    $('statsOn').checked = settings.stats !== false;
    text('statsNote', settings.stats === false ? 'statsOffNote' : 'statsNote');
  }

  function render() {
    renderTabs();
    const lists = ['all', 'later', 'history', 'notes'].includes(tab);
    $('panelList').hidden = !lists;
    $('panelStats').hidden = tab !== 'stats';
    $('panelBackup').hidden = tab !== 'backup';
    $('clear').hidden = tab !== 'history' || !visits.length;
    $('notesMd').hidden = tab !== 'notes' || !notes.length;
    $('markdown').disabled = !saved.length;
    $('rows').hidden = tab === 'notes';
    $('notes').hidden = tab !== 'notes';
    $('q').placeholder = t(tab === 'notes' ? 'notesSearch' : 'libSearch');
    $('q').setAttribute('aria-label', $('q').placeholder);
    renderFilters();
    if (tab === 'notes') renderNotes();
    else if (lists) renderRows();
    else if (tab === 'stats') renderStats();
  }

  function labels() {
    document.documentElement.lang = lang;
    document.documentElement.dir = WF.dirOf(lang);
    document.title = text('title', 'libTitle');
    text('sortLabel', 'libSort');
    $('sort').replaceChildren(...[['new', 'sortNew'], ['old', 'sortOld'], ['title', 'sortTitle']].map(([v, k]) => new Option(t(k), v)));
    text('collLabel', 'collection');
    text('stateLabel', 'show');
    $('state').replaceChildren(...[['', 'showAll'], ['unread', 'showUnread'], ['read', 'showRead']].map(([v, k]) => new Option(t(k), v)));
    text('clear', 'histClear');
    text('notesMd', 'notesMarkdown');
    text('askText', 'libHistClearAsk');
    text('askYes', 'histClear');
    text('askNo', 'cancel');
    for (const id of ['backupHint', 'disclaimer', 'about']) text(id, id);
    text('save', 'backupSave');
    text('markdown', 'backupMarkdown');
    text('restore', 'backupRestore');
    text('withSettingsLabel', 'backupSettings');
    text('local', 'libLocal');
    text('goalLabel', 'dailyGoal');
    text('statsOnLabel', 'statsKeep');
    text('statsClear', 'statsClear');
    text('collNewLabel', 'collectionNew');
    text('collSave', 'save');
    text('collCancel', 'cancel');
    text('supportLabel', 'supportProject');
    text('site', 'moreFromSolvaris');
    $('site').href = R.siteFor(lang);
    $('donate').replaceChildren(...R.DONATE.map(([name, url]) => {
      const a = el('a', null, name);
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      return a;
    }));
  }

  $('q').addEventListener('input', () => (tab === 'notes' ? renderNotes() : renderRows()));
  for (const id of ['sort', 'coll', 'state']) $(id).addEventListener('change', renderRows);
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
  $('goal').addEventListener('change', () => WF.saveSettings({ goal: Number($('goal').value) }));
  $('statsOn').addEventListener('change', () => WF.saveSettings({ stats: $('statsOn').checked }));
  $('statsClear').addEventListener('click', async () => {
    if (confirm(t('statsClearAsk'))) await ST.clear();
  });

  const day = () => new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD on the reader's own calendar
  $('save').addEventListener('click', async () => BM.download('wikilume-backup-' + day() + '.json', await BK.exportAll()));
  $('markdown').addEventListener('click', () => BM.download('wikilume-' + day() + '.md', BK.toMarkdown(saved, t('libTitle')), 'text/markdown'));
  $('notesMd').addEventListener('click', () => BM.download('wikilume-notes-' + day() + '.md', NO.toMarkdown(notes, t('highlights')), 'text/markdown'));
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
  // a change from another tab (a visit saved, a reading tick) must not redraw under an open drop-down list: wait until it closes
  let waiting = false;
  document.addEventListener('focusout', (e) => {
    if (waiting && e.target.tagName === 'SELECT') { waiting = false; reload(); }
  });
  async function reload() {
    if (document.activeElement && document.activeElement.tagName === 'SELECT') { waiting = true; return; }
    const mine = ++turn;
    const now = await Promise.all([BM.list(), HI.list(), NO.list(), ST.all(), WF.loadSettings()]);
    if (mine !== turn) return; // a newer change is being drawn already
    [saved, visits, notes, days, settings] = now;
    render();
  }

  (async () => {
    settings = await WF.loadSettings();
    lang = WF.resolveLang(settings.uiLang, '');
    t = WF.makeT(lang);
    labels();
    await reload();
    BM.onChange(reload);
    HI.onChange(reload);
    NO.onChange(reload);
    ST.onChange(reload);
    WF.onSettingsChanged(reload);
  })();
})();
