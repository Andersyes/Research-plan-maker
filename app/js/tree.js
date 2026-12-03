/* Research Tree — the tree view: cards laid out left to right, one column per
 * level, edges coloured by outcome, pan and zoom. */
(function (RT) {
  'use strict';

  const CARD_W = 250, GAP_X = 64, GAP_Y = 14, GAP_Q = 44, PAD = 40, TOP = 52;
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
    el.font = document.getElementById('treeFont');
    el.font.innerHTML = RT.model.FONTS.map((f) => `<option value="${f}">${RT.model.FONT_STACK[f].label}</option>`).join('');
    el.font.onchange = () => { h.getPlan().font = el.font.value; h.change(); };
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

  /* Items: one tree per research question, stacked under an invisible top. */
  function build(plan, idx, opts) {
    const stubs = opts && 'stubs' in opts ? opts.stubs : state.showStubs;
    const items = [];
    const top = { key: 'top', kind: 'top', depth: -1, children: [], parent: null, gap: GAP_Q, h: 0 };
    const count = (id) => idx.children(id).reduce((s, k) => s + 1 + count(k.id), 0);
    const make = (n, parent) => {
      const it = { key: n.id, kind: 'node', node: n, depth: idx.depth[n.id], children: [], parent };
      items.push(it); parent.children.push(it);
      const kids = idx.children(n.id);
      if (n.collapsed && kids.length) { it.hidden = count(n.id); return; }
      for (const b of RT.model.OUTCOMES) {
        const ks = kids.filter((k) => k.branch === b);
        ks.forEach((k) => make(k, it));
        if (stubs && !ks.length && wantsStub(n, b)) {
          const s = { key: n.id + ':' + b, kind: 'stub', parentId: n.id, branch: b, depth: it.depth + 1, children: [], parent: it };
          items.push(s); it.children.push(s);
        }
      }
    };
    plan.questions.forEach((question, i) => {
      const q = { key: question.id, kind: 'question', q: question, first: i === 0, depth: 0, children: [], parent: top };
      items.push(q); top.children.push(q);
      const roots = idx.rootsOf(question.id);
      roots.forEach((r) => make(r, q));
      if (stubs || !roots.length) {
        const add = { key: question.id + ':root', kind: 'stub', parentId: null, branch: null, rq: question.id, first: !roots.length, depth: 1, children: [], parent: q };
        items.push(add); q.children.push(add);
      }
    });
    if (stubs) {
      const add = { key: 'new-rq', kind: 'stub', newRq: true, depth: 0, children: [], parent: top };
      items.push(add); top.children.push(add);
    }
    return { root: top, items };
  }

  const openCount = (list) => list.filter((c) => !c.resolved).length;

  /* ---------- DOM for one item ---------- */
  function makeEl(it, plan, idx, sel, memo) {
    const esc = RT.util.esc;
    const cmt = (k) => (k ? `<span class="cmt" title="${k} open comment${k > 1 ? 's' : ''}">💬${k}</span>` : '');
    if (it.kind === 'question') {
      const d = document.createElement('div');
      const text = it.q.text;
      d.className = 'card question' + (sel === it.q.id ? ' selected' : '');
      d.dataset.id = it.q.id; d.tabIndex = 0;
      d.innerHTML = `<div class="card-head"><span class="hid">${RT.model.rqLabel(plan, it.q.id)}</span>${it.first ? cmt(openCount(plan.comments)) : ''}<span class="badge">Research question</span></div>
        <div class="card-body"><div class="card-hyp">${text.trim() ? esc(text) : '<span class="placeholder">Write your research question…</span>'}</div></div>`;
      return d;
    }
    if (it.kind === 'stub') {
      const b = document.createElement('button');
      b.type = 'button';
      if (it.newRq) {
        b.className = 'stub b-root new-rq'; b.dataset.stub = 'new-rq';
        b.innerHTML = '<span class="stub-ico">+</span>Add a parallel research question';
      } else if (!it.branch) {
        b.className = 'stub b-root'; b.dataset.stub = '||' + it.rq;
        b.innerHTML = `<span class="stub-ico">+</span>${it.first ? 'Add a first hypothesis' : 'Add an alternative hypothesis'}`;
      } else {
        b.className = 'stub b-' + it.branch; b.dataset.stub = it.parentId + '|' + it.branch;
        b.innerHTML = `<span class="stub-ico">${RT.model.ICON[it.branch]}</span>${BRANCH_TEXT[it.branch]} → next hypothesis`;
      }
      return b;
    }
    const n = it.node, tag = (l) => idx.tag(n.id, l);
    const d = document.createElement('div');
    d.className = `card st-${RT.model.visual(n)} ps-${RT.model.pathState(plan, n, memo)}` + (sel === n.id ? ' selected' : '');
    d.dataset.id = n.id; d.tabIndex = 0;
    const kids = idx.children(n.id).length;
    const coll = kids
      ? `<button type="button" class="collapse-btn" data-collapse="${n.id}" title="${n.collapsed ? 'Show' : 'Hide'} the follow-ups">${n.collapsed ? '+' + it.hidden : '−'}</button>`
      : '';
    const testText = n.test.method.trim() || n.test.prediction.trim();
    const conf = n.confidence != null ? `<span class="conf" title="Confidence before testing">${n.confidence}%</span>` : '';
    const also = n.links.length
      ? `<div class="card-line also">also after ${n.links.map((l) => `<b class="b-${l.branch}">${idx.tag(l.from)} ${RT.model.ICON[l.branch]}</b>`).join(', ')}</div>`
      : '';
    d.innerHTML = `<div class="card-head"><span class="hid">${tag('H')}</span>${n.test.lockedAt ? '<span class="lock" title="Prediction locked">🔒</span>' : ''}${conf}${cmt(openCount(n.comments))}<span class="badge">${RT.model.badge(n)}</span>${coll}</div>
      <div class="card-body">
        <div class="card-hyp">${n.hypothesis.trim() ? esc(n.hypothesis) : '<span class="placeholder">Write the hypothesis…</span>'}</div>
        <div class="card-line"><span class="tag">${tag('T')}</span>${testText ? esc(testText) : '<span class="placeholder">no test yet</span>'}</div>
        ${n.conclusion.trim() ? `<div class="card-line concl"><span class="tag">${tag('C')}</span>${esc(n.conclusion)}</div>` : ''}
        ${also}
      </div>`;
    return d;
  }

  /* ---------- layout: each parent centred on its children ---------- */
  function shift(it, dy) { it.y += dy; it.children.forEach((c) => shift(c, dy)); }

  function layout(it, top) {
    if (!it.children.length) { it.y = top; return it.h; }
    let y = top;
    it.children.forEach((c, i) => { y += layout(c, y) + (i < it.children.length - 1 ? (it.gap || GAP_Y) : 0); });
    const total = y - top;
    const first = it.children[0], last = it.children[it.children.length - 1];
    it.y = (first.y + first.h / 2 + last.y + last.h / 2) / 2 - it.h / 2;
    if (it.y < top) { const d = top - it.y; it.children.forEach((c) => shift(c, d)); it.y = top; return Math.max(total + d, it.h); }
    return Math.max(total, it.y + it.h - top);
  }

  function render() {
    const plan = h.getPlan(), sel = h.getSelection();
    const idx = RT.model.index(plan);
    const font = RT.model.fontOf(plan);
    el.world.style.setProperty('--tree-font', font.css);
    el.font.value = plan.font in RT.model.FONT_STACK ? plan.font : 'serif';
    const { root, items } = build(plan, idx);
    const memo = {};
    el.cards.textContent = '';
    const frag = document.createDocumentFragment();
    for (const it of items) { it.el = makeEl(it, plan, idx, sel, memo); frag.appendChild(it.el); }
    el.cards.appendChild(frag);
    for (const it of items) it.h = it.el.offsetHeight;
    const { w, h: hh } = place(root, items);
    for (const it of items) { it.el.style.left = it.x + 'px'; it.el.style.top = it.y + 'px'; }
    drawEdges(el.edges, plan, items, w, hh);
    drawLevels(plan, idx, items);
    state.items = items;
    state.bounds = { w, h: hh };
  }

  /* Positions every item (x by level, y by layout); returns the size. */
  function place(root, items, top) {
    layout(root, top == null ? TOP : top);
    let maxX = 0, maxY = 0;
    for (const it of items) {
      it.x = PAD + it.depth * (CARD_W + GAP_X);
      if (it.kind === 'top') continue;
      maxX = Math.max(maxX, it.x + CARD_W); maxY = Math.max(maxY, it.y + it.h);
    }
    return { w: maxX + PAD + 48, h: maxY + PAD }; // + room for links that loop round on the right
  }

  function svg(tag, attrs, parent) {
    const e = document.createElementNS(SVG, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e);
    return e;
  }

  const edgeState = (parent, branch) =>
    parent.status === 'abandoned' ? 'off' : !parent.outcome ? 'pending' : parent.outcome === branch ? 'on' : 'off';

  /* The edges as plain data, shared with the image export:
   * [{d, cls, dot: {x, y, icon} | null}] */
  function edgeList(plan, items) {
    const out = [];
    const byKey = {};
    for (const it of items) byKey[it.key] = it;
    for (const it of items) {
      const p = it.parent;
      if (!p || p.kind === 'top') continue;
      const x1 = p.x + CARD_W, y1 = p.y + p.h / 2, x2 = it.x, y2 = it.y + it.h / 2, mx = (x1 + x2) / 2;
      if (p.kind === 'question') { out.push({ d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`, cls: 'e-root' + (it.kind === 'stub' ? ' e-stub' : ''), dot: null }); continue; }
      const b = it.kind === 'stub' ? it.branch : it.node.branch;
      if (it.kind === 'stub') { out.push({ d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`, cls: `e-${b} e-stub`, dot: null }); continue; }
      out.push({ d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2 - 22},${y2} L${x2},${y2}`, cls: `e-${b} e-${edgeState(p.node, b)}`, dot: { x: x2 - 14, y: y2, icon: RT.model.ICON[b] } });
    }
    // extra parents: dashed, from wherever that parent sits (skipped while hidden)
    for (const it of items) {
      if (it.kind !== 'node' || !it.node.links.length) continue;
      it.node.links.forEach((l, i) => {
        const p = byKey[l.from];
        if (!p) return;
        const x1 = p.x + CARD_W, y1 = p.y + p.h / 2, y2 = it.y + Math.min(it.h - 12, it.h / 2 + 20 * (i + 1));
        const cls = `e-link e-${l.branch} e-${edgeState(p.node, l.branch)}`, icon = RT.model.ICON[l.branch];
        if (it.x >= x1) { // the usual case: the child sits in a later column; enter from the left
          const x2 = it.x, bend = Math.max(50, (x2 - x1) / 2);
          out.push({ d: `M${x1},${y1} C${x1 + bend},${y1} ${x2 - 22 - bend},${y2} ${x2 - 22},${y2} L${x2},${y2}`, cls, dot: { x: x2 - 14, y: y2, icon } });
        } else {          // same or earlier column: loop round on the right and enter from the right
          const xe = it.x + CARD_W, out2 = Math.max(x1, xe) + 44;
          out.push({ d: `M${x1},${y1} C${out2},${y1} ${out2},${y2} ${xe + 22},${y2} L${xe},${y2}`, cls, dot: { x: xe + 14, y: y2, icon } });
        }
      });
    }
    return out;
  }

  function drawEdges(s, plan, items, w, hgt) {
    s.setAttribute('width', w); s.setAttribute('height', hgt);
    s.textContent = '';
    for (const e of edgeList(plan, items)) {
      svg('path', { d: e.d, class: 'edge ' + e.cls }, s);
      if (e.dot) {
        svg('circle', { cx: e.dot.x, cy: e.dot.y, r: 8, class: 'edge-dot ' + e.cls }, s);
        svg('text', { x: e.dot.x, y: e.dot.y + 0.5, class: 'edge-ico ' + e.cls }, s).textContent = e.dot.icon;
      }
    }
  }

  /* One label per column: "Level 2 · 1/3 tested", green when every
   * hypothesis of that level has an outcome (or was abandoned). */
  function drawLevels(plan, idx, items) {
    el.levels.innerHTML = levelList(plan, idx, items).map((l) => l.pct == null
      ? `<div class="level" style="left:${l.x}px">${l.text}</div>`
      : `<div class="level${l.done ? ' complete' : ''}" style="left:${l.x}px" title="${l.t} of ${l.n} hypotheses at this level have a result">
          ${l.text}<span class="bar"><i style="width:${l.pct}%"></i></span></div>`).join('');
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
    if (s) {
      if (s.dataset.stub === 'new-rq') { h.addQuestion(); return; }
      const [pid, b, rq] = s.dataset.stub.split('|');
      h.addHypothesis(pid || null, b || null, rq || null);
      return;
    }
    const card = t.closest('[data-id]');
    h.select(card ? card.dataset.id : null);
  }

  /* Level labels as data, shared with the image export: [{x, text, done, pct}] */
  function levelList(plan, idx, items) {
    const lv = {};
    for (const n of Object.values(plan.nodes)) {
      const d = idx.depth[n.id];
      const l = lv[d] = lv[d] || { n: 0, t: 0 };
      l.n++; if (n.outcome || n.status === 'abandoned') l.t++;
    }
    const maxDepth = items.reduce((m, it) => Math.max(m, it.depth), 0);
    const out = [{ x: PAD, text: plan.questions.length > 1 ? 'Questions' : 'Question', done: false, pct: null }];
    for (let d = 1; d <= maxDepth; d++) {
      const l = lv[d];
      if (l) out.push({ x: PAD + d * (CARD_W + GAP_X), text: `Level ${d} · ${l.t}/${l.n}`, done: l.t === l.n, pct: Math.round((l.t / l.n) * 100), n: l.n, t: l.t });
    }
    return out;
  }

  RT.tree = { init, render, fit, ensureVisible, build, place, edgeList, levelList, CARD_W, TOP };
})(window.RT);
