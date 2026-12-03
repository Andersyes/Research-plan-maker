/* Research Tree — the tree view: cards laid out left to right, one column per
 * level, edges coloured by outcome, pan and zoom. */
(function (RT) {
  'use strict';

  const CARD_W = 250, GAP_X = 64, GAP_Y = 14, PAD = 40, TOP = 52;
  const BRANCH_TEXT = { supported: 'If supported', refuted: 'If refuted', inconclusive: 'If inconclusive' };
  const SVG = 'http://www.w3.org/2000/svg';

  const state = { x: 24, y: 8, k: 1, showStubs: true, items: [], bounds: null, justPanned: false };
  const el = {};
  let h = null; // handlers from app.js

  function init(handlers) {
    h = handlers;
    for (const id of ['canvas', 'world', 'edges', 'levels', 'cards', 'zoomPct']) el[id] = document.getElementById(id);
    document.getElementById('zoomIn').onclick = () => zoomCenter(state.k * 1.2);
    document.getElementById('zoomOut').onclick = () => zoomCenter(state.k / 1.2);
    document.getElementById('zoomFit').onclick = fit;
    const stubs = document.getElementById('showStubs');
    stubs.onchange = () => { state.showStubs = stubs.checked; render(); };
    bindPanZoom();
    el.canvas.addEventListener('click', onClick);
    el.canvas.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const card = e.target.closest && e.target.closest('.card[data-id]');
      if (card) { e.preventDefault(); h.select(card.dataset.id); }
    });
    apply();
  }

  /* ---------- build the visible items ---------- */
  function wantsStub(n, b) {
    if (n.status === 'abandoned') return false;
    if (n.outcome) return n.outcome === b;      // once tested, only the branch taken stays open
    return b !== 'inconclusive';                 // before: the two planned branches
  }

  function build(plan, idx) {
    const items = [];
    const q = { key: 'question', kind: 'question', depth: 0, children: [], parent: null };
    items.push(q);
    const count = (id) => idx.children(id).reduce((s, k) => s + 1 + count(k.id), 0);
    const make = (n, parent) => {
      const it = { key: n.id, kind: 'node', node: n, depth: idx.depth[n.id], children: [], parent };
      items.push(it); parent.children.push(it);
      const kids = idx.children(n.id);
      if (n.collapsed && kids.length) { it.hidden = count(n.id); return; }
      for (const b of RT.model.OUTCOMES) {
        const ks = kids.filter((k) => k.branch === b);
        ks.forEach((k) => make(k, it));
        if (state.showStubs && !ks.length && wantsStub(n, b)) {
          const s = { key: n.id + ':' + b, kind: 'stub', parentId: n.id, branch: b, depth: it.depth + 1, children: [], parent: it };
          items.push(s); it.children.push(s);
        }
      }
    };
    idx.roots.forEach((r) => make(r, q));
    const add = { key: 'root-stub', kind: 'stub', parentId: null, branch: null, depth: 1, children: [], parent: q };
    items.push(add); q.children.push(add);
    return { root: q, items };
  }

  /* ---------- DOM for one item ---------- */
  function makeEl(it, plan, idx, sel) {
    const esc = RT.util.esc;
    if (it.kind === 'question') {
      const d = document.createElement('div');
      d.className = 'card question' + (sel === 'question' ? ' selected' : '');
      d.dataset.id = 'question'; d.tabIndex = 0;
      d.innerHTML = `<div class="card-head"><span class="hid">RQ</span><span class="badge">Research question</span></div>
        <div class="card-body"><div class="card-hyp">${plan.question.trim() ? esc(plan.question) : '<span class="placeholder">Write your research question…</span>'}</div></div>`;
      return d;
    }
    if (it.kind === 'stub') {
      const b = document.createElement('button');
      b.type = 'button';
      if (!it.branch) {
        b.className = 'stub b-root'; b.dataset.stub = '|';
        b.innerHTML = `<span class="stub-ico">+</span>${idx.roots.length ? 'Add an alternative hypothesis' : 'Add a first hypothesis'}`;
      } else {
        b.className = 'stub b-' + it.branch; b.dataset.stub = it.parentId + '|' + it.branch;
        b.innerHTML = `<span class="stub-ico">${RT.model.ICON[it.branch]}</span>${BRANCH_TEXT[it.branch]} → next hypothesis`;
      }
      return b;
    }
    const n = it.node, L = idx.label[n.id];
    const d = document.createElement('div');
    d.className = `card st-${RT.model.visual(n)} ps-${RT.model.pathState(plan, n)}` + (sel === n.id ? ' selected' : '');
    d.dataset.id = n.id; d.tabIndex = 0;
    const kids = idx.children(n.id).length;
    const coll = kids
      ? `<button type="button" class="collapse-btn" data-collapse="${n.id}" title="${n.collapsed ? 'Show' : 'Hide'} the follow-ups">${n.collapsed ? '+' + it.hidden : '−'}</button>`
      : '';
    const testText = n.test.method.trim() || n.test.prediction.trim();
    d.innerHTML = `<div class="card-head"><span class="hid">H${L}</span>${n.test.lockedAt ? '<span class="lock" title="Prediction locked">🔒</span>' : ''}<span class="badge">${RT.model.badge(n)}</span>${coll}</div>
      <div class="card-body">
        <div class="card-hyp">${n.hypothesis.trim() ? esc(n.hypothesis) : '<span class="placeholder">Write the hypothesis…</span>'}</div>
        <div class="card-line"><span class="tag">T${L}</span>${testText ? esc(testText) : '<span class="placeholder">no test yet</span>'}</div>
        ${n.conclusion.trim() ? `<div class="card-line concl"><span class="tag">C${L}</span>${esc(n.conclusion)}</div>` : ''}
      </div>`;
    return d;
  }

  /* ---------- layout: each parent centred on its children ---------- */
  function shift(it, dy) { it.y += dy; it.children.forEach((c) => shift(c, dy)); }

  function layout(it, top) {
    if (!it.children.length) { it.y = top; return it.h; }
    let y = top;
    it.children.forEach((c, i) => { y += layout(c, y) + (i < it.children.length - 1 ? GAP_Y : 0); });
    const total = y - top;
    const first = it.children[0], last = it.children[it.children.length - 1];
    it.y = (first.y + first.h / 2 + last.y + last.h / 2) / 2 - it.h / 2;
    if (it.y < top) { const d = top - it.y; it.children.forEach((c) => shift(c, d)); it.y = top; return Math.max(total + d, it.h); }
    return Math.max(total, it.y + it.h - top);
  }

  function render() {
    const plan = h.getPlan(), sel = h.getSelection();
    const idx = RT.model.index(plan);
    const { root, items } = build(plan, idx);
    el.cards.textContent = '';
    const frag = document.createDocumentFragment();
    for (const it of items) { it.el = makeEl(it, plan, idx, sel); frag.appendChild(it.el); }
    el.cards.appendChild(frag);
    for (const it of items) it.h = it.el.offsetHeight;
    layout(root, TOP);
    let maxX = 0, maxY = 0;
    for (const it of items) {
      it.x = PAD + it.depth * (CARD_W + GAP_X);
      it.el.style.left = it.x + 'px'; it.el.style.top = it.y + 'px';
      maxX = Math.max(maxX, it.x + CARD_W); maxY = Math.max(maxY, it.y + it.h);
    }
    drawEdges(items, maxX + PAD, maxY + PAD);
    drawLevels(plan, idx, items);
    state.items = items;
    state.bounds = { w: maxX + PAD, h: maxY + PAD };
  }

  function svg(tag, attrs, parent) {
    const e = document.createElementNS(SVG, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e);
    return e;
  }

  function drawEdges(items, w, hgt) {
    const s = el.edges;
    s.setAttribute('width', w); s.setAttribute('height', hgt);
    s.textContent = '';
    for (const it of items) {
      const p = it.parent;
      if (!p) continue;
      const x1 = p.x + CARD_W, y1 = p.y + p.h / 2, x2 = it.x, y2 = it.y + it.h / 2, mx = (x1 + x2) / 2;
      let cls;
      if (p.kind === 'question') cls = 'e-root' + (it.kind === 'stub' ? ' e-stub' : '');
      else {
        const b = it.kind === 'stub' ? it.branch : it.node.branch;
        const pn = p.node;
        const st = it.kind === 'stub' ? 'stub' : pn.status === 'abandoned' ? 'off' : !pn.outcome ? 'pending' : pn.outcome === b ? 'on' : 'off';
        cls = `e-${b} e-${st}`;
        if (it.kind === 'node') {
          svg('path', { d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2 - 22},${y2} L${x2},${y2}`, class: 'edge ' + cls }, s);
          svg('circle', { cx: x2 - 14, cy: y2, r: 8, class: 'edge-dot ' + cls }, s);
          svg('text', { x: x2 - 14, y: y2 + 0.5, class: 'edge-ico ' + cls }, s).textContent = RT.model.ICON[b];
          continue;
        }
      }
      svg('path', { d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`, class: 'edge ' + cls }, s);
    }
  }

  /* One label per column: "Level 2 · 1/3 tested", green when every
   * hypothesis of that level has an outcome (or was abandoned). */
  function drawLevels(plan, idx, items) {
    const lv = {};
    for (const n of Object.values(plan.nodes)) {
      const d = idx.depth[n.id];
      const l = lv[d] = lv[d] || { n: 0, t: 0 };
      l.n++; if (n.outcome || n.status === 'abandoned') l.t++;
    }
    const maxDepth = items.reduce((m, it) => Math.max(m, it.depth), 0);
    let html = `<div class="level" style="left:${PAD}px">Question</div>`;
    for (let d = 1; d <= maxDepth; d++) {
      const l = lv[d];
      if (!l) continue;
      const pct = Math.round((l.t / l.n) * 100);
      html += `<div class="level${l.t === l.n ? ' complete' : ''}" style="left:${PAD + d * (CARD_W + GAP_X)}px" title="${l.t} of ${l.n} hypotheses at this level have a result">
        Level ${d} · ${l.t}/${l.n}<span class="bar"><i style="width:${pct}%"></i></span></div>`;
    }
    el.levels.innerHTML = html;
  }

  /* ---------- pan & zoom ---------- */
  function apply() {
    el.world.style.transform = `translate(${state.x}px, ${state.y}px) scale(${state.k})`;
    el.zoomPct.textContent = Math.round(state.k * 100) + '%';
  }

  function zoomAt(k, cx, cy) {
    k = RT.util.clamp(k, 0.2, 2);
    const r = el.canvas.getBoundingClientRect();
    const px = cx - r.left, py = cy - r.top;
    state.x = px - ((px - state.x) * k) / state.k;
    state.y = py - ((py - state.y) * k) / state.k;
    state.k = k;
    apply();
  }

  function zoomCenter(k) {
    const r = el.canvas.getBoundingClientRect();
    zoomAt(k, r.left + r.width / 2, r.top + r.height / 2);
  }

  function fit() {
    const r = el.canvas.getBoundingClientRect(), b = state.bounds;
    if (!b || !r.width) return;
    const k = RT.util.clamp(Math.min((r.width - 20) / b.w, (r.height - 60) / b.h, 1), 0.25, 1);
    state.k = k;
    state.x = b.w * k < r.width ? (r.width - b.w * k) / 2 : 10;
    state.y = b.h * k < r.height - 60 ? (r.height - 60 - b.h * k) / 2 : 0;
    apply();
  }

  function ensureVisible(key) {
    const it = state.items.find((i) => i.key === key);
    if (!it) return;
    const r = el.canvas.getBoundingClientRect(), k = state.k, m = 28;
    const sx = state.x + it.x * k, sy = state.y + it.y * k, sw = CARD_W * k, sh = it.h * k;
    let dx = 0, dy = 0;
    if (sx < m) dx = m - sx; else if (sx + sw > r.width - m) dx = r.width - m - sx - sw;
    if (sy < m) dy = m - sy; else if (sy + sh > r.height - 64) dy = r.height - 64 - sy - sh;
    if (dx || dy) { state.x += dx; state.y += dy; apply(); }
  }

  function bindPanZoom() {
    let drag = null;
    const ui = '.canvas-tools, .legend, .empty-hint';
    el.canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest(ui)) return;
      drag = { sx: e.clientX, sy: e.clientY, x: state.x, y: state.y, moved: false };
    });
    window.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      if (!drag.moved) { drag.moved = true; el.canvas.classList.add('panning'); }
      state.x = drag.x + dx; state.y = drag.y + dy;
      apply();
    });
    window.addEventListener('pointerup', () => {
      if (!drag) return;
      if (drag.moved) { state.justPanned = true; setTimeout(() => { state.justPanned = false; }, 0); }
      el.canvas.classList.remove('panning');
      drag = null;
    });
    el.canvas.addEventListener('wheel', (e) => {
      if (e.target.closest(ui)) return;
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) zoomAt(state.k * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
      else { state.x -= e.deltaX; state.y -= e.deltaY; apply(); }
    }, { passive: false });
  }

  function onClick(e) {
    if (state.justPanned) return;
    const t = e.target;
    if (t.closest('.canvas-tools, .legend')) return;
    const ex = t.closest('[data-act="example"]');
    if (ex) { h.openExample(); return; }
    if (t.closest('.empty-hint')) return;
    const c = t.closest('[data-collapse]');
    if (c) { h.toggleCollapse(c.dataset.collapse); return; }
    const s = t.closest('[data-stub]');
    if (s) { const [pid, b] = s.dataset.stub.split('|'); h.addHypothesis(pid || null, b || null); return; }
    const card = t.closest('[data-id]');
    h.select(card ? card.dataset.id : null);
  }

  RT.tree = { init, render, fit, ensureVisible };
})(window.RT);
