/* WikiLume – highlights and notes on the page: the small toolbar over selected text, the marks in the article, the note editor and the
   "Highlights" panel. Data and matching live in src/notes.js. A mark is a <mark> around Wikipedia's own text nodes: the article DOM
   stays Wikipedia's, and the text the page shows is the same with or without marks.
   Keyboard: with text selected, "h" highlights it and "n" adds a note (single-key shortcuts setting); every control is a real button. */
(function (global) {
  'use strict';

  const N = global.WF.notes;
  // text that is not read as words: formulas (MathML and their hidden LaTeX), hidden sort keys, styles. It is left out of the quote and
  // never wrapped, so a highlight across a formula keeps the formula intact.
  const IGNORE = 'math, svg, .mwe-math-element, .sortkey, [hidden], [style*="display:none"], [style*="display: none"], style, script';
  const ignored = (n) => !!n.parentElement && !!n.parentElement.closest(IGNORE);
  /** The block's text as the highlights count it: its text nodes without the ignored ones. */
  const textOf = (el) => {
    let s = '';
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) if (!ignored(n)) s += n.data;
    return s;
  };
  const SKIP = '.navbox, .infobox, .hatnote, .metadata, .ambox, .toc, figure, .gallery, .reference, .mw-editsection, .wf-tb-bar, style, script';

  /**
   * deps: { root (#wf-root), article (.mw-parser-output), h, icon, t, dir (interface direction), page: { host, key, title },
   *         makePanel, setPanel, jumpTo, chip (the hero button), enabled() }
   */
  function init(deps) {
    const { root, article, h, icon, t, page } = deps;
    let blocks = null; // [{ el, s, text }]
    let entries = []; // this article's highlights
    let placed = new Map(); // id → { i, start } (found in the text today)
    let panel = null;

    const getBlocks = () => {
      if (!blocks) {
        blocks = global.WF.anchor.collect(article)
          .filter((b) => b.el.tagName !== 'TABLE' && !b.el.closest(SKIP))
          .map((b) => ({ el: b.el, s: b.s, text: textOf(b.el) }));
      }
      return blocks;
    };
    const blockOf = (node) => {
      const all = getBlocks();
      for (let n = node && (node.nodeType === 1 ? node : node.parentElement); n && n !== article; n = n.parentElement) {
        const i = all.findIndex((b) => b.el === n);
        if (i >= 0) return i;
      }
      return -1;
    };
    /** Characters of the block's text (as textOf counts it) before the point (node, offset). */
    const offsetIn = (el, node, offset) => {
      const r = document.createRange();
      r.setStart(el, 0);
      r.setEnd(node, offset);
      let pos = 0;
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (n === node) return pos + (ignored(n) ? 0 : offset);
        if (!r.intersectsNode(n)) break;
        if (!ignored(n)) pos += n.data.length;
      }
      return pos;
    };

    /* ---- marks ---- */

    function wrap(e, at) {
      const el = getBlocks()[at.i].el;
      const end = at.start + e.quote.length;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const parts = [];
      let pos = 0;
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (ignored(n)) continue;
        const len = n.data.length;
        const a = Math.max(at.start, pos);
        const b = Math.min(end, pos + len);
        if (a < b) parts.push([n, a - pos, b - pos]);
        pos += len;
        if (pos >= end) break;
      }
      for (const [node, a, b] of parts) {
        let n = node;
        if (b < n.data.length) n.splitText(b);
        if (a > 0) n = n.splitText(a);
        const m = document.createElement('mark');
        m.className = 'wf-hl wf-hl-' + e.color + (e.note ? ' wf-hl-noted' : '');
        m.dataset.wfHl = e.id;
        if (e.note) m.title = e.note;
        n.parentNode.insertBefore(m, n);
        m.append(n);
      }
    }

    function unwrapAll() {
      for (const m of article.querySelectorAll('mark.wf-hl')) {
        const parent = m.parentNode;
        while (m.firstChild) parent.insertBefore(m.firstChild, m);
        m.remove();
        parent.normalize();
      }
    }

    /** Draw every highlight of the article again from storage. */
    async function refresh() {
      entries = await N.listFor(page.host, page.key);
      unwrapAll();
      blocks = null;
      placed = new Map();
      for (const e of entries) {
        const at = N.locate(getBlocks(), e);
        if (!at) continue;
        placed.set(e.id, at);
        try {
          wrap(e, at);
        } catch (err) {
          placed.delete(e.id);
        }
      }
      entries.sort((a, b) => {
        const x = placed.get(a.id);
        const y = placed.get(b.id);
        if (!x || !y) return x ? -1 : y ? 1 : a.created - b.created;
        return x.i - y.i || x.start - y.start;
      });
      deps.chip.hidden = !entries.length;
      deps.chip.querySelector('span').textContent = t('highlights') + (entries.length ? ' (' + entries.length + ')' : '');
      if (panel && !panel.el.hidden) renderPanel();
    }

    /* ---- the toolbar over a selection or a mark ---- */

    const bar = h('div', 'wf-hlbar');
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', t('highlight'));
    bar.dir = deps.dir;
    bar.hidden = true;
    root.append(bar);
    let target = null; // { sel: { i, start, end } } for new text, { entry } for an existing highlight

    const colorName = { yellow: 'hlYellow', green: 'hlGreen', blue: 'hlBlue', pink: 'hlPink' };
    function buildBar() {
      bar.replaceChildren();
      for (const c of N.COLORS) {
        const b = h('button', 'wf-hl-dot wf-hl-' + c);
        b.type = 'button';
        b.title = t('highlight') + ': ' + t(colorName[c]);
        b.setAttribute('aria-label', b.title);
        if (target.entry) b.setAttribute('aria-pressed', String(target.entry.color === c));
        b.addEventListener('click', () => (target.entry ? change(target.entry, { color: c }) : create(c, false)));
        bar.append(b);
      }
      const note = h('button', 'wf-hl-btn', icon('edit'), h('span', null, t(target.entry && target.entry.note ? 'editNote' : 'addNote')));
      note.type = 'button';
      note.addEventListener('click', () => (target.entry ? openEditor(target.entry) : create(N.COLORS[0], true)));
      bar.append(note);
      if (target.entry) {
        const rm = h('button', 'wf-hl-btn', icon('x'), h('span', null, t('removeHighlight')));
        rm.type = 'button';
        rm.addEventListener('click', () => removeEntry(target.entry));
        bar.append(rm);
      }
    }

    function place(rect) {
      bar.hidden = false;
      const w = bar.offsetWidth;
      const top = rect.top - bar.offsetHeight - 10 < 70 ? rect.bottom + 10 : rect.top - bar.offsetHeight - 10;
      bar.style.top = Math.round(top) + 'px';
      bar.style.left = Math.round(Math.min(innerWidth - w - 8, Math.max(8, rect.left + rect.width / 2 - w / 2))) + 'px';
    }

    function hideBar() {
      bar.hidden = true;
      target = null;
    }

    /** The selected text as { i, start, end } inside one paragraph, or null. A selection over several paragraphs keeps the first one. */
    function currentSelection() {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
      const r = sel.getRangeAt(0);
      if (!article.contains(r.startContainer)) return null;
      const i = blockOf(r.startContainer);
      if (i < 0) return null;
      const el = getBlocks()[i].el;
      const start = offsetIn(el, r.startContainer, r.startOffset);
      const all = getBlocks()[i].text;
      const end = el.contains(r.endContainer) ? offsetIn(el, r.endContainer, r.endOffset) : all.length;
      const text = all.slice(start, end);
      if (!text.trim()) return null;
      // leave out the blanks at both ends
      const lead = text.length - text.trimStart().length;
      const trail = text.length - text.trimEnd().length;
      return { i, start: start + lead, end: end - trail, rect: r.getBoundingClientRect() };
    }

    let barFrom = null; // where focus goes back to when the toolbar closes with Escape
    function showForSelection(byKeyboard) {
      if (!deps.enabled()) return hideBar();
      if (target && target.entry && !bar.hidden) return; // the toolbar of a clicked mark stays
      const s = currentSelection();
      if (!s) return hideBar();
      target = { sel: s };
      buildBar();
      place(s.rect);
      if (byKeyboard === true) {
        barFrom = document.activeElement;
        bar.querySelector('button').focus({ preventScroll: true });
      }
    }

    let pending = 0;
    const later = (byKeyboard) => {
      clearTimeout(pending);
      pending = setTimeout(() => showForSelection(byKeyboard === true), 30);
    };
    document.addEventListener('mouseup', (e) => {
      if (bar.contains(e.target) || (editor && editor.contains(e.target))) return;
      // a plain click on a mark opens its own toolbar (the click handler below); only a drag over it is a new selection
      if (e.target.closest && e.target.closest('mark.wf-hl') && window.getSelection().isCollapsed) return;
      later();
    });
    document.addEventListener('keyup', (e) => {
      if (e.key === 'Shift' && !bar.contains(e.target)) later(true); // a selection made with Shift+arrows: the toolbar takes the focus
      else if (e.shiftKey && !bar.contains(e.target)) later();
    });
    document.addEventListener('selectionchange', () => {
      if (target && target.sel && window.getSelection().isCollapsed) hideBar();
    });
    window.addEventListener('scroll', () => {
      if (bar.hidden || !target) return;
      if (target.sel) {
        const s = currentSelection();
        if (s) place(s.rect);
        else hideBar();
      } else hideBar();
    }, { passive: true });

    article.addEventListener('click', (e) => {
      const m = e.target.closest && e.target.closest('mark.wf-hl');
      if (!m || e.target.closest('a') || !window.getSelection().isCollapsed) return;
      const entry = entries.find((x) => x.id === m.dataset.wfHl);
      if (!entry) return;
      target = { entry };
      buildBar();
      place(m.getBoundingClientRect());
      barFrom = null;
      bar.querySelector('button').focus({ preventScroll: true });
    });
    document.addEventListener('mousedown', (e) => {
      if (!bar.hidden && !bar.contains(e.target) && !(e.target.closest && e.target.closest('mark.wf-hl'))) bar.hidden = true;
    });
    bar.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        const back = barFrom;
        hideBar();
        if (back && back.isConnected && back !== document.body) back.focus({ preventScroll: true });
        else if (!deps.chip.hidden) deps.chip.focus({ preventScroll: true });
      }
    });

    async function create(color, withNote) {
      const s = target && target.sel;
      if (!s) return;
      const e = await N.save(Object.assign({ host: page.host, key: page.key, title: page.title, color }, N.describe(getBlocks(), s.i, s.start, s.end)));
      window.getSelection().removeAllRanges();
      hideBar();
      if (!e) return; // the marks are drawn again by the storage change (N.onChange)
      if (withNote) openEditor(entries.find((x) => x.id === e.id) || e);
    }

    async function change(e, patch) {
      hideBar();
      await N.save(Object.assign({}, e, patch));
    }

    async function removeEntry(e) {
      hideBar();
      await N.remove(e);
      deps.toast(t('highlightRemoved'));
    }

    /* ---- the note editor ---- */

    let editor = null;
    let editorFrom = null;
    function openEditor(e) {
      // focus returns to where the editor was opened from; a toolbar button disappears, so then to the highlights button
      const from = document.activeElement;
      editorFrom = from && bar.contains(from) ? deps.chip : from;
      hideBar();
      if (!editor) {
        editor = h('div', 'wf-note-pop');
        editor.setAttribute('role', 'dialog');
        editor.dir = deps.dir;
        editor.setAttribute('aria-modal', 'true');
        root.append(editor);
        deps.trapFocus(editor);
      }
      const label = h('label', null, h('b', null, t('note')));
      const quote = h('blockquote', null, e.quote.length > 220 ? e.quote.slice(0, 220) + '…' : e.quote);
      quote.dir = 'auto';
      const area = h('textarea');
      area.value = e.note || '';
      area.maxLength = N.MAX_NOTE;
      area.rows = 5;
      area.dir = 'auto';
      label.append(area);
      const save = h('button', 'wf-chip wf-chip-main', t('save'));
      save.type = 'button';
      const cancel = h('button', 'wf-chip', t('cancel'));
      cancel.type = 'button';
      const close = () => {
        editor.hidden = true;
        if (editorFrom && editorFrom.isConnected && !editorFrom.hidden) editorFrom.focus({ preventScroll: true });
      };
      save.addEventListener('click', async () => {
        close();
        await change(e, { note: area.value });
      });
      cancel.addEventListener('click', close);
      editor.onkeydown = (ev) => {
        if (ev.key === 'Escape') {
          ev.stopPropagation();
          close();
        } else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) save.click();
      };
      editor.setAttribute('aria-label', t('note'));
      editor.replaceChildren(quote, label, h('div', 'wf-note-actions', save, cancel));
      editor.hidden = false;
      area.focus();
    }

    /* ---- the panel: every highlight of this article ---- */

    function renderPanel() {
      const list = h('ol', 'wf-hl-list');
      for (const e of entries) {
        const at = placed.get(e.id);
        const li = h('li', 'wf-hl-item');
        const q = h('blockquote', 'wf-hl-q wf-hl-' + e.color, e.quote.length > 300 ? e.quote.slice(0, 300) + '…' : e.quote);
        q.dir = 'auto';
        li.append(q);
        if (e.note) {
          const n = h('p', 'wf-hl-note', e.note);
          n.dir = 'auto';
          li.append(n);
        }
        if (!at) li.append(h('p', 'wf-panel-note', t('highlightLost')));
        const row = h('div', 'wf-hl-actions');
        if (at) {
          const go = h('button', 'wf-src', icon('quote'), h('span', null, t('whereItSays')));
          go.type = 'button';
          go.addEventListener('click', () => {
            const m = article.querySelector('mark[data-wf-hl="' + e.id + '"]');
            if (m) deps.jumpTo(m);
          });
          row.append(go);
        }
        const edit = h('button', 'wf-src', icon('edit'), h('span', null, t(e.note ? 'editNote' : 'addNote')));
        edit.type = 'button';
        edit.addEventListener('click', () => openEditor(e));
        const rm = h('button', 'wf-src', icon('x'), h('span', null, t('removeHighlight')));
        rm.type = 'button';
        rm.addEventListener('click', () => removeEntry(e));
        row.append(edit, rm);
        li.append(row);
        list.append(li);
      }
      const lib = h('button', 'wf-chip', icon('library'), t('openLibrary'));
      lib.type = 'button';
      lib.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'wf-library', tab: 'notes' }));
      panel.sub.textContent = String(entries.length);
      panel.body.replaceChildren(list, h('p', 'wf-panel-note', t('highlightsNote')), lib);
    }

    function togglePanel() {
      if (!panel) panel = deps.makePanel('wf-hls', 'edit', t('highlights'), deps.chip);
      const open = panel.el.hidden;
      if (open) renderPanel();
      deps.setPanel(panel, open);
    }
    deps.chip.addEventListener('click', togglePanel);

    /** Single-key shortcuts while text is selected: "h" highlights, "n" adds a note. Returns true when the key was used. */
    function key(k) {
      if ((k !== 'h' && k !== 'n') || !deps.enabled()) return false;
      const s = currentSelection();
      if (!s) return false;
      target = { sel: s };
      create(N.COLORS[0], k === 'n');
      return true;
    }

    const mine = N.PREFIX + page.host + '|' + N.normKey(page.key) + '|';
    N.onChange((keys) => {
      if (!keys || keys.some((k) => k.startsWith(mine))) refresh();
    });
    refresh();
    return { refresh, key, hide: hideBar };
  }

  global.WF = global.WF || {};
  global.WF.highlights = { init };
})(typeof globalThis !== 'undefined' ? globalThis : window);
