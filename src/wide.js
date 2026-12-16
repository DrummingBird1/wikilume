/* WikiLume – content wider than the column: tables and formulas.
   A table stays Wikipedia's own element (sorting, collapsing and gadgets keep working); it only gets a wrapper to scroll in. Tables that
   fit keep a header row that sticks under ours; wide ones scroll sideways with a fixed first column and can fill the window.
   plan() is pure (test/wide.test.js), the rest works on the page. */
(function (global) {
  'use strict';

  /** What a table needs, from its measured size: scrolling, and whether a full-window view is worth offering. */
  function plan({ table, box, columns, rows }) {
    const scroll = table > box + 1;
    return { scroll, expand: scroll || (columns >= 8 && rows >= 4) };
  }

  /** Can the first column be pinned? Only when every row starts with its own cell (no cell spans several rows or the whole width). */
  const pinnable = (rows) => rows.length > 2 && rows.every((r) => r.first && !r.rowspan) && rows.filter((r) => r.cells > 1).length > rows.length / 2;

  const SKIP = '.infobox, .navbox, .sidebar, .metadata, .ambox, .mbox-small, .toc, .gallery, .wf-tw, .mw-references-wrap';

  /** Floated tables keep their place in the text. Read from the markup: asking for computed styles here would lay the page out twice. */
  const floated = (table) => /\b(float(left|right)|t(left|right))\b/.test(table.className) || /float\s*:\s*(left|right)/.test(table.getAttribute('style') || '') || /^(left|right)$/i.test(table.getAttribute('align') || '');

  /** Step 1, before the article is laid out: wrap the tables. Returns step 2, measure(), for right after. */
  function init({ article, h, icon, t, trapFocus, onExpand }) {
    const doc = article.ownerDocument;
    const items = [];

    /* ---- tables ---- */
    for (const table of article.querySelectorAll('table')) {
      if (table.closest(SKIP) || table.parentElement.closest('table') || floated(table)) continue;
      items.push({ table });
    }
    items.forEach((it) => {
      const { table } = it;
      const rows = Array.from(table.rows);
      const caption = table.caption && table.caption.textContent.replace(/\s+/g, ' ').trim().slice(0, 120);
      it.columns = rows.reduce((m, r) => Math.max(m, r.cells.length), 0);
      it.rows = rows.length;
      it.box = h('div', 'wf-tw');
      it.outer = h('div', 'wf-tb', it.box);
      table.before(it.outer);
      it.box.append(table);
      if (pinnable(rows.map((r) => ({ first: r.cells[0], rowspan: Array.from(r.cells).some((c) => c.rowSpan > 1), cells: r.cells.length })))) it.box.classList.add('wf-pin');
      it.label = caption || t('table');
    });
    const tables = items;

    const edges = (it) => {
      const max = it.box.scrollWidth - it.box.clientWidth;
      const x = Math.abs(it.box.scrollLeft);
      it.outer.classList.toggle('wf-more-start', x > 2);
      it.outer.classList.toggle('wf-more-end', max - x > 2);
    };

    function measure() {
      const sizes = tables.map((it) => ({ table: it.table.offsetWidth, box: it.box.clientWidth, columns: it.columns, rows: it.rows }));
      tables.forEach((it, i) => {
        if (!sizes[i].box || it.open) return; // hidden (collapsed) or filling the window right now
        const p = plan(sizes[i]);
        it.box.classList.toggle('wf-fits', !p.scroll);
        if (p.scroll) {
          it.box.tabIndex = 0; // a scrolling region has to be reachable with the keyboard
          it.box.setAttribute('role', 'region');
          it.box.setAttribute('aria-label', it.label);
        } else {
          it.box.removeAttribute('tabindex');
          it.box.removeAttribute('role');
          it.box.removeAttribute('aria-label');
        }
        if (p.expand && !it.bar) addBar(it);
        if (it.bar) it.bar.hidden = !p.expand;
      });
      tables.forEach(edges);
    }

    function addBar(it) {
      const btn = h('button', 'wf-tb-btn', icon('expand'), h('span', null, t('expandTable')));
      btn.type = 'button';
      btn.setAttribute('aria-expanded', 'false');
      btn.addEventListener('click', () => toggle(it));
      it.btn = btn;
      it.bar = h('div', 'wf-tb-bar', h('b', null, it.label), btn);
      it.outer.prepend(it.bar);
      if (trapFocus) trapFocus(it.outer, () => it.open); // only while it fills the window
      it.box.addEventListener('scroll', () => edges(it), { passive: true });
    }

    let current = null;
    function toggle(it) {
      const open = !it.open;
      if (open && current) toggle(current);
      it.open = open;
      current = open ? it : null;
      if (open) it.outer.style.setProperty('--wf-tb-h', it.outer.getBoundingClientRect().height + 'px'); // keep the hole it leaves, so the page does not move
      it.outer.classList.toggle('wf-open', open);
      doc.documentElement.classList.toggle('wf-modal', open);
      it.btn.setAttribute('aria-expanded', String(open));
      it.btn.replaceChildren(icon(open ? 'x' : 'expand'), h('span', null, t(open ? 'closeTable' : 'expandTable')));
      if (!open) measure();
      else edges(it);
      it.btn.focus({ preventScroll: true });
      if (onExpand) onExpand(open);
    }

    /* ---- formulas ---- */
    // a <math> element is squeezed into the line while its content sticks out, so the content is what gets measured
    const maths = Array.from(article.querySelectorAll('math')).filter((m) => !m.closest('table'));
    function measureMath() {
      const limit = article.clientWidth;
      const wide = maths.filter((m) => !m.parentElement.classList.contains('wf-mw') && (m.firstElementChild || m).getBoundingClientRect().width > limit - 24);
      for (const m of wide) {
        const block = m.getAttribute('display') === 'block';
        const w = h(block ? 'div' : 'span', 'wf-mw' + (block ? ' wf-mw-block' : ''));
        w.tabIndex = 0;
        w.setAttribute('role', 'group');
        w.setAttribute('aria-label', t('formula'));
        m.before(w);
        w.append(m);
      }
    }

    function start() {
      measure();
      measureMath();
      let width = article.clientWidth;
      new ResizeObserver(() => {
        if (article.clientWidth === width) return;
        width = article.clientWidth;
        measure();
        measureMath();
      }).observe(article);
      const late = new ResizeObserver(() => measure()); // collapsed tables that get opened, columns changed by sorting
      tables.forEach((it) => late.observe(it.table));
    }

    return { start, close: () => (current ? (toggle(current), true) : false), isOpen: () => !!current };
  }

  /** The LaTeX source of a formula, or ''. */
  function latexOf(math) {
    const a = math.querySelector('annotation[encoding="application/x-tex"]');
    const s = ((a && a.textContent) || math.getAttribute('alttext') || '').trim();
    const m = s.match(/^\{\\displaystyle\s+([\s\S]*)\}$/);
    return m ? m[1].trim() : s;
  }

  global.WF = global.WF || {};
  global.WF.wide = { plan, pinnable, init, latexOf };
})(typeof globalThis !== 'undefined' ? globalThis : window);
