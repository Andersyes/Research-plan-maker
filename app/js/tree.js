/* Research Tree — the tree view: cards laid out one band per level (columns
 * left to right by default, or rows, or mirrored), edges coloured by outcome,
 * pan and zoom. */
(function (RT) {
  'use strict';

  const CARD_W = 250, GAP_X = 64, GAP_Y = 14, GAP_Q = 44, PAD = 40, TOP = 52;
  /* Rows (top to bottom, bottom to top): the gaps between rows and between
   * cards side by side, the label gutter on the left and the top margin. */
  const GAP_ROW = 60, GAP_SIDE = 22, GAP_Q_SIDE = 64, GUTTER = 136, TOP_V = 24;
  const LOOP = 48; // room past the last level for links that loop round
  /* A conclusion box: narrower than a card, in its own band between two
   * levels, nearer its hypothesis than the next level is. */
  const CONC_W = 200, GAP_C = 40, GAP_C_ROW = 34;
  /* The recap at the end of each question's tree (Full view): wider, in a
   * column of its own after the last level, with a bracket over its tree. */
  const RECAP_W = 300, BRACKET = 22;
  /* Simple view: fewer lines per card, so more room between them. */
  const GAP_Y_SIMPLE = 24, GAP_SIDE_SIMPLE = 32;
  const simple = () => !!(RT.mode && RT.mode.simple);
  const BRANCH_TEXT = { supported: 'If supported', refuted: 'If refuted', inconclusive: 'If inconclusive' };
  const SVG = 'http://www.w3.org/2000/svg';
  const look = () => RT.theme.on();   // the theme's drawing functions, or null for the normal look (themes.js)
  /* A theme may ask for more room: along the flow, and between cards side by side. */
  const more = (k) => { const t = look(); return (t && t.gap[k]) || 0; };

  const state = { x: 24, y: 8, k: 1, showStubs: true, items: [], bounds: null, justPanned: false, picked: null, magnified: null };
  const el = {};
  let h = null; // handlers from app.js

  function init(handlers) {
    h = handlers;
    for (const id of ['canvas', 'world', 'edges', 'levels', 'cards', 'zoomPct', 'backdrop', 'over']) el[id] = document.getElementById(id);
    el.tools = el.canvas.querySelector('.canvas-tools');
    el.legend = el.canvas.querySelector('.legend');
    document.getElementById('zoomIn').onclick = () => zoomCenter(state.k * 1.2);
    document.getElementById('zoomOut').onclick = () => zoomCenter(state.k / 1.2);
    document.getElementById('zoomFit').onclick = () => fit();
    const stubs = document.getElementById('showStubs');
    stubs.onchange = () => { state.showStubs = stubs.checked; render(); };
    el.font = document.getElementById('treeFont');
    el.font.onchange = () => {
      if (el.font.value === 'theme') { RT.theme.useOwnFont(false); render(); return; }
      RT.theme.useOwnFont(RT.theme.themed());
      h.getPlan().font = el.font.value; h.change();
    };
    el.dir = document.getElementById('treeDir');
    el.dir.innerHTML = RT.model.DIRECTIONS.map((d) => `<option value="${d}">${RT.model.DIRECTION_LABEL[d]}</option>`).join('');
    el.dir.onchange = () => { h.getPlan().direction = el.dir.value; h.change(); };
    bindPanZoom();
    el.canvas.addEventListener('click', onClick);
    el.canvas.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      pick(e.target);
      const box = e.target.closest && e.target.closest('.card[data-cbox]');
      if (box) { e.preventDefault(); h.editConclusion(box.dataset.cbox); return; }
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

  /* Items: one tree per research question, stacked under an invisible top.
   * With studies or papers (optional), each is a card before its questions,
   * at depth -1. */
  function build(plan, idx, opts) {
    const stubs = opts && 'stubs' in opts ? opts.stubs : state.showStubs;
    const items = [];
    const top = { key: 'top', kind: 'top', depth: -3, children: [], parent: null, h: 0 };
    const count = (id) => idx.children(id).reduce((s, k) => s + 1 + count(k.id), 0);
    const make = (n, parent) => {
      const it = { key: n.id, kind: n.final ? 'final' : 'node', node: n, depth: idx.depth[n.id], children: [], parent };
      items.push(it); parent.children.push(it);
      if (n.final) return;   // a final conclusion ends the pathway: no box, no follow-ups
      // its conclusion as a box of its own: the follow-ups then leave from it
      let from = it;
      if (n.conclusionBox && !simple()) {
        from = { key: n.id + ':c', kind: 'concl', node: n, depth: it.depth, w: CONC_W, children: [], parent: it };
        items.push(from); it.children.push(from);
      }
      const kids = idx.children(n.id);
      if (n.collapsed && kids.length) { it.hidden = count(n.id); return; }
      for (const b of RT.model.OUTCOMES) {
        const ks = kids.filter((k) => k.branch === b);
        ks.forEach((k) => make(k, from));
        if (stubs && !ks.length && wantsStub(n, b)) {
          const s = { key: n.id + ':' + b, kind: 'stub', parentId: n.id, branch: b, depth: it.depth + 1, children: [], parent: from };
          items.push(s); from.children.push(s);
        }
      }
    };
    const addQ = (question, parent) => {
      const q = { key: question.id, kind: 'question', q: question, first: question === plan.questions[0], depth: 0, children: [], parent };
      items.push(q); parent.children.push(q);
      const roots = idx.rootsOf(question.id);
      roots.forEach((r) => make(r, q));
      if (roots.length && !simple() && !(state.touring && !state.touring.recap)) items.push({ key: question.id + ':recap', kind: 'recap', q: question, top: q, w: RECAP_W, depth: -2, children: [], parent: null });
      if (stubs || (!roots.length && !state.touring)) {
        const add = { key: question.id + ':root', kind: 'stub', parentId: null, branch: null, rq: question.id, first: !roots.length, depth: 1, children: [], parent: q };
        items.push(add); q.children.push(add);
      }
    };
    const stubIn = (parent, o) => { const add = Object.assign({ kind: 'stub', children: [], parent }, o); items.push(add); parent.children.push(add); };
    for (const s of plan.studies) {
      const it = { key: s.id, kind: 'study', study: s, depth: -1, children: [], parent: top, between: true };
      items.push(it); top.children.push(it);
      RT.model.questionsOf(plan, s.id).forEach((q) => addQ(q, it));
      if (stubs) stubIn(it, { key: 'new-rq:' + s.id, newRq: true, study: s.id, depth: 0 });
    }
    RT.model.questionsOf(plan, null).forEach((q) => addQ(q, top));
    if (stubs && plan.studies.length) stubIn(top, { key: 'new-study', newStudy: true, depth: -1 });
    else if (stubs) stubIn(top, { key: 'new-rq', newRq: true, depth: 0 });
    return { root: top, items };
  }

  const openCount = (list) => list.filter((c) => !c.resolved).length;
  const REQ_ICON = { met: '✓', waiting: '⏳', failed: '⚠', missing: '?' };
  function reqName(plan, idx, r) {
    if (plan.nodes[r.id]) return r.need === 'done' ? idx.tag(r.id, 'T') : `${idx.tag(r.id)} ${r.need}`;
    const e = RT.model.eventOf(plan, r.id);
    return RT.util.esc(e ? e.title || RT.model.EVENT_LABEL[e.kind] : 'event');
  }

  /* The bar that closes a box at the end of the tree (the normal look), in the box's
   * coordinates: on the side the tree grows towards. The same as in style.css. */
  function endBar(dir, w, h) {
    const GAP = 6, T = 6;
    return dir === 'rl' ? { x: -GAP - T, y: 0, w: T, h } : dir === 'tb' ? { x: 0, y: h + GAP, w, h: T } : dir === 'bt' ? { x: 0, y: -GAP - T, w, h: T } : { x: w + GAP, y: 0, w: T, h };
  }

  /* ---------- DOM for one item ---------- */
  function makeEl(it, plan, idx, sel, memo) {
    const esc = RT.util.esc;
    const cmt = (k) => (k ? `<span class="cmt" title="${k} open comment${k > 1 ? 's' : ''}">💬${k}</span>` : '');
    if (it.kind === 'study') {
      const d = document.createElement('div'), s = it.study, k = RT.model.questionsOf(plan, s.id).length;
      d.className = 'card study' + (sel === s.id ? ' selected' : '');
      d.dataset.id = s.id; d.tabIndex = 0;
      d.innerHTML = `<div class="card-head"><span class="hid">${RT.model.studyLabel(plan, s.id)}</span><span class="badge">${k} question${k === 1 ? '' : 's'}</span></div>
        <div class="card-body"><div class="card-hyp">${s.title.trim() ? esc(s.title) : `<span class="placeholder">Name this ${s.kind}…</span>`}</div></div>`;
      return d;
    }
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
      if (it.newStudy) {
        b.className = 'stub b-root new-rq'; b.dataset.stub = 'new-study';
        b.innerHTML = '<span class="stub-ico">+</span>Add a study or paper';
      } else if (it.newRq) {
        b.className = 'stub b-root new-rq'; b.dataset.stub = 'new-rq|' + (it.study || '');
        b.innerHTML = `<span class="stub-ico">+</span>${it.study ? 'Add a research question' : 'Add a parallel research question'}`;
      } else if (!it.branch) {
        b.className = 'stub b-root'; b.dataset.stub = '||' + it.rq;
        b.innerHTML = `<span class="stub-ico">+</span>${it.first ? 'Add a first hypothesis' : 'Add an alternative hypothesis'}`;
      } else {
        b.className = 'stub b-' + it.branch; b.dataset.stub = it.parentId + '|' + it.branch;
        b.innerHTML = `<span class="stub-ico">${RT.model.ICON[it.branch]}</span>${BRANCH_TEXT[it.branch]} → next hypothesis`;
      }
      return b;
    }
    if (it.kind === 'recap') {   // what the question's tree found: its results' conclusions
      const r = RT.model.recap(plan, it.q.id, idx), M = RT.model;
      const d = document.createElement('div');
      d.className = 'card recap' + (r.found.length || r.answers.length ? ' has-results' : '') + (sel === it.q.id ? ' selected' : '');
      d.dataset.id = it.q.id; d.tabIndex = 0;
      d.title = 'Made from the conclusions of this tree: write them in each hypothesis';
      d.innerHTML = `<div class="card-head"><span class="hid">${M.rqLabel(plan, it.q.id)}</span><span class="recap-t">Recap</span><span class="badge">${r.tested} of ${r.total} tested</span></div>
        <div class="card-body">${r.answers.length ? `<ul class="recap-list recap-answers">${r.answers.map((n) => `<li class="answer"><span class="tag">${idx.tag(n.id, 'C')}</span><b class="rc-o">${M.FINAL_ICON}</b>${n.conclusion.trim() ? esc(n.conclusion) : '<span class="placeholder">final conclusion not written</span>'}</li>`).join('')}</ul>` : ''}${r.found.length
          ? `<ul class="recap-list">${r.found.map((n) => `<li class="b-${n.outcome}"><span class="tag">${idx.tag(n.id)}</span><b class="rc-o">${M.ICON[n.outcome]}</b>${n.conclusion.trim() ? esc(n.conclusion) : `<span class="placeholder">${M.OUTCOME_LABEL[n.outcome].toLowerCase()}, no conclusion written</span>`}</li>`).join('')}</ul>`
          : r.answers.length ? '' : '<div class="placeholder">No results yet. Each test’s conclusion will be listed here.</div>'}</div>`;
      return d;
    }
    if (it.kind === 'concl') {
      const n = it.node, o = n.outcome;
      const d = document.createElement('div');
      d.className = `card cbox st-${o || (n.status === 'abandoned' ? 'abandoned' : 'planned')} ps-${RT.model.pathState(plan, n, memo)}` + (sel === n.id ? ' selected' : '');
      d.dataset.cbox = n.id; d.tabIndex = 0;
      d.title = `The conclusion of ${idx.tag(n.id)}: click to write it`;
      d.innerHTML = `<div class="card-head"><span class="hid">${idx.tag(n.id, 'C')}</span><span class="badge">${o ? RT.model.ICON[o] + ' ' + RT.model.OUTCOME_LABEL[o] : 'Not concluded yet'}</span>
        <button type="button" class="cbox-x" data-cbox-off="${n.id}" title="Remove the box (the conclusion stays with ${idx.tag(n.id)})" aria-label="Remove the conclusion box">✕</button></div>
        <div class="card-body"><div class="card-concl">${n.conclusion.trim() ? esc(n.conclusion) : `<span class="placeholder">What did ${idx.tag(n.id)} show?</span>`}</div></div>`;
      return d;
    }
    if (it.kind === 'final') {   // a final conclusion: where this pathway ends, an answer to the question
      const n = it.node, M = RT.model, ps = M.pathState(plan, n, memo);
      const d = document.createElement('div');
      d.className = `card final fs-${ps} ps-${ps}` + (sel === n.id ? ' selected' : '');
      d.dataset.id = n.id; d.tabIndex = 0;
      d.title = `Final conclusion: this pathway ends here, with an answer to ${M.rqLabel(plan, idx.rq[n.id])}`;
      d.innerHTML = `<div class="card-head"><span class="hid">${idx.tag(n.id, 'C')}</span><span class="fin-t">${M.FINAL_ICON} Final conclusion</span>${!RT.mode.simple ? cmt(openCount(n.comments)) : ''}<span class="badge">${M.FINAL_LABEL[ps]}</span></div>
        <div class="card-body"><div class="card-concl">${n.conclusion.trim() ? esc(n.conclusion) : '<span class="placeholder">Write the conclusion…</span>'}</div></div>`;
      return d;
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
    const full = !RT.mode.simple;   // Simple: no confidence, lock, comments, requirements, dates or plots on the card
    const conf = full && n.confidence != null ? `<span class="conf" title="Confidence before testing">${n.confidence}%</span>` : '';
    const reqs = full ? n.requires.filter((r) => RT.model.reqState(plan, r) !== 'missing') : [];
    const needs = reqs.length
      ? `<div class="card-line needs">needs ${reqs.map((r) => { const st = RT.model.reqState(plan, r); return `<span class="r-${st}">${reqName(plan, idx, r)} ${REQ_ICON[st]}</span>`; }).join(', ')}</div>`
      : '';
    const sum = RT.model.reqSummary(plan, n);
    const warn = full && (sum === 'failed' || (sum === 'waiting' && (n.status === 'running' || n.status === 'done')))
      ? `<span class="req-warn" title="${sum === 'failed' ? 'A requirement went the other way' : 'Started before its requirements were met'}">⚠</span>` : '';
    const sp = RT.model.span(n);
    const when = full && (sp || n.milestone)
      ? `<div class="card-line when">${n.milestone ? '◆ ' : ''}${sp ? esc(RT.util.dayRange(sp)) : 'milestone, no date yet'}</div>` : '';
    const plots = full ? n.evidence.filter((e) => e.image).length : 0;
    const also = n.links.length
      ? `<div class="card-line also">also after ${n.links.map((l) => `<b class="b-${l.branch}">${idx.tag(l.from)} ${RT.model.ICON[l.branch]}</b>`).join(', ')}</div>`
      : '';
    if (!full) {   // Simple: the hypothesis, its status or outcome, and where it sits
      d.innerHTML = `<div class="card-head"><span class="hid">${tag('H')}</span><span class="badge">${RT.model.badge(n)}</span>${coll}</div>
        <div class="card-body"><div class="card-hyp">${n.hypothesis.trim() ? esc(n.hypothesis) : '<span class="placeholder">Write the hypothesis…</span>'}</div></div>`;
      return d;
    }
    d.innerHTML = `<div class="card-head"><span class="hid">${tag('H')}</span>${full && n.test.lockedAt ? '<span class="lock" title="Prediction locked">🔒</span>' : ''}${conf}${full ? cmt(openCount(n.comments)) : ''}${warn}${plots ? `<span class="plots" title="${plots} plot${plots > 1 ? 's' : ''} in the evidence">📈${plots > 1 ? plots : ''}</span>` : ''}<span class="badge">${RT.model.badge(n)}</span>${coll}</div>
      <div class="card-body">
        <div class="card-hyp">${n.hypothesis.trim() ? esc(n.hypothesis) : '<span class="placeholder">Write the hypothesis…</span>'}</div>
        <div class="card-line"><span class="tag">${tag('T')}</span>${testText ? esc(testText) : '<span class="placeholder">no test yet</span>'}</div>
        ${n.conclusion.trim() && !n.conclusionBox ? `<div class="card-line concl"><span class="tag">${tag('C')}</span>${esc(n.conclusion)}</div>` : ''}
        ${also}${needs}${when}
      </div>
      ${n.conclusionBox ? '' : `<button type="button" class="add-cbox" data-cbox-on="${n.id}" title="Insert a conclusion box between ${tag('H')} and what follows it">+ ${tag('C')}</button>`}`;
    return d;
  }

  /* ---------- layout ----------
   * Worked out along the flow: u runs from the question to its follow-ups
   * (one band per level), v runs across it (siblings side by side, each
   * parent centred on its children). Then mapped to x, y for the direction. */
  const vertical = (dir) => dir === 'tb' || dir === 'bt';

  function shift(it, dv) { it.v += dv; it.children.forEach((c) => shift(c, dv)); }

  function across(it, start) {
    if (!it.children.length) { it.v = start; return it.cs; }
    let v = start;
    it.children.forEach((c, i) => { v += across(c, v) + (i < it.children.length - 1 ? (it.gap != null ? it.gap : it.gapAll) : 0); });
    const total = v - start;
    const first = it.children[0], last = it.children[it.children.length - 1];
    it.v = (first.v + first.pv + last.v + last.pv) / 2 - it.pv;   // pv: where the links meet the card
    if (it.v < start) { const d = start - it.v; it.children.forEach((c) => shift(c, d)); it.v = start; return Math.max(total + d, it.cs); }
    return Math.max(total, it.v + it.cs - start);
  }

  /* Positions every item; `extra` is room kept above the tree (an export's
   * title). Returns the size and the map from flow to page coordinates:
   * {w, h, dir, bands: [{depth, x, y, w, h}], studies: a band or null,
   * pt(u, v) → [x, y]}. */
  function place(root, items, dir, extra) {
    dir = dir || 'lr'; extra = extra || 0;
    const vert = vertical(dir), rev = dir === 'rl' || dir === 'bt';
    const gap = (simple() ? (vert ? GAP_SIDE_SIMPLE : GAP_Y_SIMPLE) : (vert ? GAP_SIDE : GAP_Y)) + more('side');
    const gapFlow = (vert ? GAP_ROW : GAP_X) + more('flow'), gapConc = (vert ? GAP_C_ROW : GAP_C) + more('concl'), t = look();
    const up = items.some((it) => it.depth === -1) ? 1 : 0;   // studies and papers: one more band, before the questions
    for (const it of items) {
      const w = it.w || CARD_W;
      it.us = vert ? it.h : w;        // size along the flow
      it.cs = vert ? w : it.h;        // size across it
      it.pv = t && t.port ? t.port(it, vert) : it.cs / 2;   // the middle, unless the theme says
      it.gapAll = gap;
      it.slot = 2 * (it.depth + up) + (it.kind === 'concl' ? 1 : 0); // its band: levels even, conclusion boxes odd
      if (it.between) it.gap = vert ? GAP_Q_SIDE : GAP_Q;            // between the questions of a study
    }
    root.cs = 0; root.pv = 0; root.gapAll = gap; root.gap = vert ? GAP_Q_SIDE : GAP_Q;
    across(root, 0);
    // bands: each level as deep as its deepest card, and a band for the
    // conclusion boxes after a level when it has any
    const slotSize = [];
    for (const it of items) if (it.kind !== 'recap') slotSize[it.slot] = Math.max(slotSize[it.slot] || 0, it.us);
    const U = [];
    let u = 0, lastGap = 0;
    for (let sl = 0; sl < slotSize.length; sl++) {
      if (slotSize[sl] == null) continue;
      U[sl] = u;
      lastGap = slotSize[sl + 1] != null && sl % 2 === 0 ? gapConc : gapFlow;
      u += slotSize[sl] + lastGap;
    }
    let vEnd = 0;
    for (const it of items) {
      if (it.kind === 'recap') continue;
      it.u = U[it.slot];
      vEnd = Math.max(vEnd, it.v + it.cs);
    }
    // recaps: one column after the last level, each centred on its tree,
    // pushed along when a tall one would run into the next
    let uLast = Math.max(0, u - lastGap), recap = null;
    const recaps = items.filter((it) => it.kind === 'recap');
    if (recaps.length) {
      const ur = uLast + gapFlow + BRACKET;
      let end = -Infinity, us = 0;
      for (const rc of recaps) {
        let a = Infinity, b = -Infinity;
        const walk = (it) => { a = Math.min(a, it.v); b = Math.max(b, it.v + it.cs); it.children.forEach(walk); };
        walk(rc.top);
        rc.span = [a, b];
        rc.u = ur;
        rc.v = Math.max((a + b) / 2 - rc.cs / 2, end + gap, 0);
        end = rc.v + rc.cs;
        vEnd = Math.max(vEnd, end);
        us = Math.max(us, rc.us);
      }
      recap = { u: ur, us };
      uLast = ur + us;
    }
    const uEnd = uLast + LOOP;
    const ox = vert ? PAD + GUTTER : PAD, oy = extra + (vert ? TOP_V : TOP);
    const pt = (pu, pv) => {
      const a = rev ? uEnd - pu : pu;
      return vert ? [ox + pv, oy + a] : [ox + a, oy + pv];
    };
    const box = (pu, pv, us, cs) => {   // a box in flow coordinates → {x, y, w, h}
      const a = rev ? uEnd - pu - us : pu;
      return vert ? { x: ox + pv, y: oy + a, w: cs, h: us } : { x: ox + a, y: oy + pv, w: us, h: cs };
    };
    for (const it of items) {
      if (it.kind === 'recap') continue;
      const b = box(it.u, it.v, it.us, it.cs);
      it.x = b.x; it.y = b.y;
    }
    for (const rc of recaps) { const b = box(rc.u, rc.v, rc.us, rc.cs); rc.x = b.x; rc.y = b.y; }
    const bandAt = (sl) => box(U[sl] || 0, 0, slotSize[sl] || 0, vEnd);
    const bands = [];
    for (let sl = 2 * up; sl < slotSize.length; sl += 2) bands.push(Object.assign({ depth: sl / 2 - up }, bandAt(sl)));
    const w = vert ? ox + vEnd + PAD : ox + uEnd + PAD;
    const h = vert ? oy + uEnd + PAD : oy + vEnd + PAD;
    // the bands along the flow and the way back from page to flow coordinates, for a theme's backdrop
    const inv = (x, y) => { const a = vert ? y - oy : x - ox; return [rev ? uEnd - a : a, vert ? x - ox : y - oy]; };
    const flow = { studies: up ? { u: U[0] || 0 } : null, bands: bands.map((b) => ({ u: U[2 * (b.depth + up)] || 0 })), recap: recap && { u: recap.u - BRACKET } };
    return { w, h, dir, bands, pt, inv, flow, gap: gapFlow, gapConc, studies: up ? bandAt(0) : null, recap: recap && box(recap.u, 0, recap.us, vEnd) };
  }

  function render() {
    const plan = h.getPlan(), sel = h.getSelection();
    const idx = RT.model.index(plan);
    const T = look(), font = RT.theme.fontOf(plan);
    el.world.style.setProperty('--tree-font', font.css);
    el.font.innerHTML = (T ? '<option value="theme">Theme’s font</option>' : '') + RT.model.FONTS.map((f) => `<option value="${f}">${RT.model.FONT_STACK[f].label}</option>`).join('');
    el.font.value = T && !RT.theme.ownFont() ? 'theme' : plan.font in RT.model.FONT_STACK ? plan.font : 'serif';
    const dir = RT.model.directionOf(plan);
    el.dir.value = dir;
    el.canvas.dataset.dir = dir;
    const { root, items } = build(plan, idx);
    const memo = {};
    el.cards.textContent = '';
    const frag = document.createDocumentFragment();
    for (const it of items) { it.el = makeEl(it, plan, idx, sel, memo); if (T) dress(T, it, plan, memo, vertical(dir)); frag.appendChild(it.el); }
    el.cards.appendChild(frag);
    for (const it of items) it.h = it.el.offsetHeight;
    if (T) for (const it of items) if (it.kind !== 'stub') it.el.insertAdjacentHTML('beforeend', `<svg class="skin" width="${it.w || CARD_W}" height="${it.h}" aria-hidden="true">${skinOf(T, it, plan, memo, dir)}</svg>`);
    const size = place(root, items, dir);
    const { w, h: hh } = size;
    for (const it of items) { it.el.style.left = it.x + 'px'; it.el.style.top = it.y + 'px'; }
    for (const s of [el.edges, el.over, el.backdrop]) { s.textContent = ''; s.setAttribute('width', w); s.setAttribute('height', hh); }
    if (T) el.backdrop.innerHTML = T.backdrop(size, items, { x0: -FAR, y0: -FAR, x1: w + FAR, y1: hh + FAR });
    const edges = edgeList(plan, items, size);
    if (!state.touring) highlight(items, edges, sel);
    drawEdges(T && T.over ? el.over : el.edges, edges);
    drawLevels(plan, idx, items, size);
    state.items = items;
    state.bounds = { w, h: hh };
    if (state.dir && dir !== state.dir) fit(); // a new direction: show the whole tree again
    state.dir = dir;
    magnify();
  }

  /* ---------- themes ----------
   * The key a card is drawn by: a status, an outcome, or how a final
   * conclusion stands. Shared with the image and slide exports. */
  const FAR = 3000;   // how far past the tree its backdrop goes on screen
  function skinKey(it, plan, memo) {
    const n = it.node;
    if (it.kind === 'node') return RT.model.visual(n);
    if (it.kind === 'concl') return n.outcome || (n.status === 'abandoned' ? 'abandoned' : 'planned');
    return it.kind === 'final' ? RT.model.pathState(plan, n, memo) : null;
  }
  function skinOf(T, it, plan, memo, dir) {
    return T.skin(it.kind, skinKey(it, plan, memo), it.w || CARD_W, it.h, {
      dir, hasIn: it.kind === 'question' && !!it.q.study, conf: it.kind === 'node' && !simple() ? it.node.confidence : null });
  }
  /* Room around a card's text, and the colours of its text, as the theme asks. */
  function dress(T, it, plan, memo, vert) {
    const st = it.el.style;
    if (it.kind === 'stub') return;
    const p = T.pad(it.kind, vert), key = skinKey(it, plan, memo), ink = (T.ink && T.ink(it.kind, key)) || {}, chip = (T.chip && T.chip(it.kind, key)) || {};
    st.padding = `${p.t}px ${p.r}px ${p.b}px ${p.l}px`;
    if (p.head) st.setProperty('--head-l', p.head + 'px');
    if (T.minH && T.minH(it.kind, vert)) st.minHeight = T.minH(it.kind, vert) + 'px';
    const id = it.el.querySelector('.hid');
    if (id) id.style.fontSize = RT.theme.idSize(T, it.kind, id.textContent) + 'px';
    if (vert && p.l > 20) it.el.classList.add('narrow');
    if (ink.st) st.setProperty('--st', ink.st);
    if (ink.head || ink.st) st.setProperty('--hd', ink.head || ink.st);
    if (ink.ink) st.setProperty('--ink', ink.ink);
    if (ink.soft) { st.setProperty('--ink-2', ink.soft); st.setProperty('--ink-3', ink.soft); }
    for (const k of ['id', 'badge']) if (chip[k]) { it.el.classList.add('chip-' + k); st.setProperty(`--chip-${k}`, chip[k][0]); st.setProperty(`--chip-${k}-ink`, chip[k][1]); }
  }

  function svg(tag, attrs, parent) {
    const e = document.createElementNS(SVG, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e);
    return e;
  }

  const edgeState = (parent, branch) =>
    parent.status === 'abandoned' ? 'off' : !parent.outcome ? 'pending' : parent.outcome === branch ? 'on' : 'off';

  /* The edges as plain data, shared with the image and slide exports:
   * [{d, segs, cls, from, to, loop, dot: {x, y, icon} | null}]. `segs` is the
   * path as points (['M', p], ['C', p, p, p], ['L', p]); `to` is null for an
   * extra parent's link, which enters its card off-centre. */
  function edgeList(plan, items, size) {
    const out = [];
    const byKey = {};
    for (const it of items) byKey[it.kind === 'concl' ? it.node.id : it.key] = it; // links leave from the conclusion box when there is one
    const pt = size.pt, T = look(), vert = vertical(size.dir);
    const push = (segs, cls, from, to, dot, loop) => {
      const P = segs.map(([c, ...ps]) => [c, ...ps.map((p) => pt(p[0], p[1]))]);
      const d = P.map(([c, ...ps]) => c + ps.map((p) => `${+p[0].toFixed(1)},${+p[1].toFixed(1)}`).join(' ')).join(' ');
      const dt = dot && pt(dot[0], dot[1]);
      out.push({ d, segs: P, cls, from, to, loop: !!loop, dot: dot ? { x: dt[0], y: dt[1], icon: dot[2] } : null });
    };
    // in flow coordinates: a card is left at u (its side facing its parent)
    // and leaves at u + us; v + cs/2 is its middle across the flow
    const curve = (u1, v1, u2, v2) => { const m = (u1 + u2) / 2; return [['M', [u1, v1]], ['C', [m, v1], [m, v2], [u2, v2]]]; };
    // a theme's own way from a card to the next: {segs, dot}, through the gap between the bands (g0 to g1)
    const main = (p, it, u1, v1, u2, v2, b, cls, icon) => {
      const gap = it.kind === 'concl' ? size.gapConc : size.gap;
      const q = T.route({ p, it, b, u1, v1, u2, v2, g0: Math.max(u1, u2 - gap), g1: u2, icon, vert });
      push(q.segs, cls, p, it, q.dot && [q.dot[0], q.dot[1], icon], true);
    };
    for (const it of items) {
      const p = it.parent;
      if (!p || p.kind === 'top') continue;
      const u1 = p.u + p.us, v1 = p.v + p.pv, u2 = it.u, v2 = it.v + it.pv;
      if (T && T.route) {
        const root = p.kind === 'question' || p.kind === 'study', b = root ? null : it.kind === 'concl' ? p.node.outcome : it.kind === 'stub' ? it.branch : it.node.branch;
        const cls = root ? 'e-root' + (it.kind === 'stub' ? ' e-stub' : '') : it.kind === 'concl' ? 'e-concl' + (b ? ' e-' + b : '') : `e-${b} e-${it.kind === 'stub' ? 'stub' : edgeState(p.node, b)}`;
        main(p, it, u1, v1, u2, v2, b, cls, !root && it.kind !== 'concl' && it.kind !== 'stub' ? RT.model.ICON[b] : null);
        continue;
      }
      if (p.kind === 'question' || p.kind === 'study') { push(curve(u1, v1, u2, v2), 'e-root' + (it.kind === 'stub' ? ' e-stub' : ''), p, it); continue; }
      if (it.kind === 'concl') { push(curve(u1, v1, u2, v2), 'e-concl' + (p.node.outcome ? ' e-' + p.node.outcome : ''), p, it); continue; }
      const b = it.kind === 'stub' ? it.branch : it.node.branch;
      if (it.kind === 'stub') { push(curve(u1, v1, u2, v2), `e-${b} e-stub`, p, it); continue; }
      const segs = curve(u1, v1, u2 - 22, v2);
      segs.push(['L', [u2, v2]]);
      push(segs, `e-${b} e-${edgeState(p.node, b)}`, p, it, [u2 - 14, v2, RT.model.ICON[b]]);
    }
    // extra parents: dashed, from wherever that parent sits (skipped while
    // hidden, and in the Simple view)
    for (const it of simple() ? [] : items) {
      if ((it.kind !== 'node' && it.kind !== 'final') || !it.node.links.length) continue;
      it.node.links.forEach((l, i) => {
        const p = byKey[l.from];
        if (!p) return;
        const step = it.cs > 100 ? 30 : 20;
        const u1 = p.u + p.us, v1 = p.v + p.pv, v2 = it.v + Math.min(it.cs - 12, it.cs / 2 + step * (i + 1));
        const cls = `e-link e-${l.branch} e-${edgeState(p.node, l.branch)}`, icon = RT.model.ICON[l.branch];
        if (it.u >= u1) { // the usual case: the child sits in a later level; enter on its near side
          const u2 = it.u, bend = Math.max(50, (u2 - u1) / 2);
          push([['M', [u1, v1]], ['C', [u1 + bend, v1], [u2 - 22 - bend, v2], [u2 - 22, v2]], ['L', [u2, v2]]], cls, p, null, [u2 - 14, v2, icon]);
        } else {          // same or earlier level: loop round past both and enter on its far side
          const ue = it.u + it.us, o = Math.max(u1, ue) + 44;
          push([['M', [u1, v1]], ['C', [o, v1], [o, v2], [ue + 22, v2]], ['L', [ue, v2]]], cls, p, null, [ue + 14, v2, icon], true);
        }
      });
    }
    // recaps: a bracket over the question's tree, then to the recap
    for (const it of items) {
      if (it.kind !== 'recap') continue;
      const [a, b] = it.span, ub = it.u - BRACKET, m = (a + b) / 2, vr = it.v + it.pv, k = Math.min(8, BRACKET / 2);
      push([['M', [ub - k, a]], ['L', [ub, a]], ['L', [ub, b]], ['L', [ub - k, b]]], 'e-recap', it, null, null, true);
      push([['M', [ub, m]], ['C', [ub + BRACKET / 2, m], [ub + BRACKET / 2, vr], [it.u, vr]]], 'e-recap', it, null, null, true);
    }
    // requirements: dotted, from the hypothesis that must come first
    for (const it of RT.mode.simple ? [] : items) {   // not in Simple
      if (it.kind !== 'node' || !it.node.requires.length) continue;
      it.node.requires.forEach((r, i) => {
        const p = byKey[r.id];
        if (!p || !plan.nodes[r.id]) return;
        const st = RT.model.reqState(plan, r);
        const step = it.cs > 100 ? 30 : 20;
        const u1 = p.u + p.us, v1 = p.v + p.pv, v2 = it.v + Math.max(12, it.cs / 2 - step * (i + 1)); // above the middle: links come in below
        const cls = `e-req e-req-${st}`, icon = r.need === 'done' ? 'T' : RT.model.ICON[r.need];
        if (it.u >= u1) {
          const u2 = it.u, bend = Math.max(50, (u2 - u1) / 2);
          push([['M', [u1, v1]], ['C', [u1 + bend, v1], [u2 - 22 - bend, v2], [u2 - 22, v2]], ['L', [u2, v2]]], cls, p, null, [u2 - 14, v2, icon]);
        } else {
          const ue = it.u + it.us, o = Math.max(u1, ue) + 44;
          push([['M', [u1, v1]], ['C', [o, v1], [o, v2], [ue + 22, v2]], ['L', [ue, v2]]], cls, p, null, [ue + 14, v2, icon], true);
        }
      });
    }
    return out;
  }

  /* A marker's stroke under everything that grows from the selected box,
   * behind the cards; from a question, a study or a paper, down to the
   * recaps. A box with nothing after it has only its outline. The empty branches are left out: there is nothing there yet. */
  function highlight(items, edges, sel) {
    const from = items.find((i) => i.key === sel);
    if (!from) return;
    const under = new Set(), M = 6;
    const walk = (it) => { if (it.kind !== 'stub') { under.add(it); it.children.forEach(walk); } };
    walk(from);
    for (const it of items) if (it.kind === 'recap' && under.has(it.top)) under.add(it);
    if (under.size < 2) return;
    const g = svg('g', { class: 'under' }, el.backdrop);
    for (const e of edges) if (under.has(e.from) && (e.to ? under.has(e.to) : e.from.kind === 'recap')) svg('path', { d: e.d }, g);
    for (const it of under) svg('rect', { x: it.x - M, y: it.y - M, width: (it.w || CARD_W) + 2 * M, height: it.h + 2 * M, rx: 14 }, g);
  }

  function drawEdges(s, edges) {
    const T = look();
    if (T) { s.innerHTML = edges.map((e) => RT.theme.edge(T, e, simple())).join(''); return; }
    for (const e of edges) {
      svg('path', { d: e.d, class: 'edge ' + e.cls }, s);
      if (e.dot) {
        svg('circle', { cx: e.dot.x, cy: e.dot.y, r: simple() ? 10 : 8, class: 'edge-dot ' + e.cls }, s);
        svg('text', { x: e.dot.x, y: e.dot.y + 0.5, class: 'edge-ico ' + e.cls }, s).textContent = e.dot.icon;
      }
    }
  }

  /* One label per level: "Level 2 · 1/3 tested", green when every
   * hypothesis of that level has an outcome (or was abandoned). Above each
   * column, or in the left gutter beside each row. */
  function drawLevels(plan, idx, items, size) {
    const v = vertical(size.dir);
    el.levels.className = v ? 'levels-v' : '';
    el.levels.innerHTML = levelList(plan, idx, items, size).map((l) => {
      const pos = `left:${l.x}px;top:${l.y}px`;
      return l.pct == null
        ? `<div class="level" style="${pos}">${l.text}</div>`
        : `<div class="level${l.done ? ' complete' : ''}" style="${pos}" title="${l.t} of ${l.n} hypotheses at this level have a result">
          <span>${l.text}</span><span class="bar"><i style="width:${l.pct}%"></i></span></div>`;
    }).join('');
  }

  /* ---------- pan & zoom ---------- */
  function apply() {
    el.world.style.transform = `translate(${state.x}px, ${state.y}px) scale(${state.k})`;
    el.zoomPct.textContent = Math.round(state.k * 100) + '%';
    magnify();
  }

  /* ---------- the selected box, enlarged ----------
   * When the tree is seen from too far to read, the selected card itself is
   * drawn at its full size, over its neighbours; its place in the tree does
   * not change. It stays whole in view as long as that place shows, and leaves
   * with it. Selecting nothing (a click between the cards) ends it. */
  const READABLE = 0.8;   // the zoom under which it applies
  function pick(target) {   // a question and its recap, a hypothesis and its conclusion box, are selected together: enlarge the one picked
    const card = target.closest && target.closest('.card');
    const it = card && state.items.find((i) => i.el === card);
    state.picked = it ? it.key : null;
  }
  function magnify() {
    const W = el.canvas.clientWidth, H = el.canvas.clientHeight, k = state.k, m = 14;
    const on = k < READABLE && !state.touring && W ? state.items.filter((i) => i.el.classList.contains('selected')) : [];
    const it = on.find((i) => i.key === state.picked) || on[0];
    for (const i of state.items) if (i !== it && i.el.classList.contains('zoomed')) { i.el.classList.remove('zoomed', 'zoom-in'); i.el.style.transform = i.el.style.transformOrigin = ''; }
    if (!it) { state.magnified = null; return; }
    const w = it.w || CARD_W, x = state.x + it.x * k, y = state.y + it.y * k;
    // how far along the card the fixed point is, so that the enlarged card, `big` long, sits between a and b
    const origin = (at, size, big, a, b) => {
      const d = big - size, s = size / d;   // at most a card's length off its place: they still touch
      return d <= 0 ? 0.5 : RT.util.clamp(Math.min(Math.max(0.5, (at + big - b) / d), (at - a) / d), -s, 1 + s);
    };
    const foot = el.tools.offsetHeight + 24;
    const z = Math.max(k, Math.min(1, (W - 2 * m) / w, (H - m - foot) / it.h));
    const ox = origin(x, w * k, w * z, m, W - m), left = x - ox * w * (z - k);
    const top = left + w * z > el.legend.offsetLeft - m ? el.legend.offsetTop + el.legend.offsetHeight + m : m;   // clear of the legend
    const oy = origin(y, it.h * k, it.h * z, H - foot - top >= it.h * z ? top : m, H - foot);
    it.el.style.transformOrigin = `${ox * 100}% ${oy * 100}%`;
    it.el.style.transform = `scale(${z / k})`;
    it.el.classList.add('zoomed');
    if (state.magnified !== it.key) it.el.classList.add('zoom-in');
    state.magnified = it.key;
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

  function fit(foot) {   // foot: the room kept free at the bottom, for the tools
    foot = foot || 60;
    const r = el.canvas.getBoundingClientRect(), b = state.bounds;
    if (!b || !r.width) return;
    const k = RT.util.clamp(Math.min((r.width - 20) / b.w, (r.height - foot) / b.h, 1), 0.25, 1);
    state.k = k;
    state.x = b.w * k < r.width ? (r.width - b.w * k) / 2 : 10;
    state.y = b.h * k < r.height - foot ? (r.height - foot - b.h * k) / 2 : 0;
    apply();
  }

  /* Too small to read once fitted: closer, on the given cards (elements). */
  function closer(els, foot) {
    if (state.k >= 0.55 || !els.length) return;
    const its = state.items.filter((i) => els.includes(i.el)), r = el.canvas.getBoundingClientRect(), m = 24;
    if (!its.length) return;
    const x0 = Math.min(...its.map((i) => i.x)), y0 = Math.min(...its.map((i) => i.y)), x1 = Math.max(...its.map((i) => i.x + (i.w || CARD_W))), y1 = Math.max(...its.map((i) => i.y + i.h));
    const k = RT.util.clamp(Math.min((r.width - m) / (x1 - x0), (r.height - foot - m) / (y1 - y0), 0.85), state.k, 1);
    state.k = k;
    state.x = r.width / 2 - ((x0 + x1) / 2) * k;
    state.y = (r.height - foot) / 2 - ((y0 + y1) / 2) * k;
    apply();
  }

  /* The guided tour draws the tree without its empty branches, and without
   * the recap until it is explained. tour(null) puts the view back. */
  let before = null;
  function tour(o) {
    if (o && !before) before = { x: state.x, y: state.y, k: state.k, dir: state.dir, showStubs: state.showStubs };
    if (o) { state.showStubs = false; state.touring = o; return; }
    if (before) Object.assign(state, before, { touring: null });
    before = null;
    apply();
  }

  function ensureVisible(key) {
    const it = state.items.find((i) => i.key === key);
    const w = it && (it.w || CARD_W);
    if (!it) return;
    const r = el.canvas.getBoundingClientRect(), k = state.k, m = 28;
    const sx = state.x + it.x * k, sy = state.y + it.y * k, sw = w * k, sh = it.h * k;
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
    const ex = t.closest('[data-act="example"], [data-act="tour"]');
    if (ex) { if (ex.dataset.act === 'tour') h.startTour(); else h.openExample(); return; }
    if (t.closest('.empty-hint')) return;
    const on = t.closest('[data-cbox-on]'), off = t.closest('[data-cbox-off]');
    if (on || off) { h.conclusionBox((on || off).dataset[on ? 'cboxOn' : 'cboxOff'], !!on); return; }
    pick(t);
    const box = t.closest('[data-cbox]');
    if (box) { h.editConclusion(box.dataset.cbox); return; }
    const c = t.closest('[data-collapse]');
    if (c) { h.toggleCollapse(c.dataset.collapse); return; }
    const s = t.closest('[data-stub]');
    if (s) {
      if (s.dataset.stub === 'new-study') { h.addStudy(); return; }
      if (s.dataset.stub.startsWith('new-rq')) { h.addQuestion(s.dataset.stub.split('|')[1] || null); return; }
      const [pid, b, rq] = s.dataset.stub.split('|');
      h.addHypothesis(pid || null, b || null, rq || null);
      return;
    }
    const card = t.closest('[data-id]');
    h.select(card ? card.dataset.id : null);
  }

  /* Level labels as data, shared with the exports: [{x, y, w, text, done, pct}].
   * Columns: above the band, as wide as a card. Rows: in the gutter on the
   * left, level with the cards' side that faces their parent. */
  const LEVEL_H = 30;
  function levelList(plan, idx, items, size) {
    const lv = {};
    for (const n of Object.values(plan.nodes)) {
      if (n.final) continue;   // not hypotheses: nothing to test
      const d = idx.depth[n.id];
      const l = lv[d] = lv[d] || { n: 0, t: 0 };
      l.n++; if (n.outcome || n.status === 'abandoned') l.t++;
    }
    const v = vertical(size.dir), T = look(), word = (T && T.levelWord) || 'Level';
    const at = (d) => {
      const b = d < 0 ? size.studies : size.bands[d];
      if (!v) return { x: b.x, y: b.y - (TOP - 14), w: CARD_W };
      return { x: PAD, y: size.dir === 'bt' ? b.y + b.h - LEVEL_H : b.y + 2, w: GUTTER - 20 };
    };
    const kinds = new Set(plan.studies.map((s) => s.kind)), many = plan.studies.length > 1;
    const out = size.studies ? [Object.assign(at(-1), { text: kinds.size > 1 ? 'Studies, papers' : kinds.has('paper') ? (many ? 'Papers' : 'Paper') : (many ? 'Studies' : 'Study'), done: false, pct: null })] : [];
    if (size.bands.length) out.push(Object.assign(at(0), { text: plan.questions.length > 1 ? 'Questions' : 'Question', done: false, pct: null }));
    for (let d = 1; d < size.bands.length; d++) {
      const l = lv[d];
      if (l && simple()) out.push(Object.assign(at(d), { text: `${word} ${d}`, done: false, pct: null }));   // no results in Simple
      else if (l) out.push(Object.assign(at(d), { text: `${word} ${d} · ${l.t}/${l.n}`, done: l.t === l.n, pct: Math.round((l.t / l.n) * 100), n: l.n, t: l.t }));
      else out.push(Object.assign(at(d), { text: `${word} ${d}`, done: false, pct: null }));   // final conclusions only
    }
    if (size.recap) {
      const b = size.recap;
      out.push(Object.assign(v ? { x: PAD, y: size.dir === 'bt' ? b.y + b.h - LEVEL_H : b.y + 2, w: GUTTER - 20 } : { x: b.x, y: b.y - (TOP - 14), w: RECAP_W },
        { text: plan.questions.length > 1 ? 'Recaps' : 'Recap', done: false, pct: null }));
    }
    return out;
  }

  RT.tree = { init, render, fit, closer, tour, ensureVisible, build, place, edgeList, levelList, vertical, skinKey, skinOf, endBar, CARD_W, CONC_W, RECAP_W, TOP, LEVEL_H };
})(window.RT);
