/* Research Tree — the side panel: edits the research question or the selected
 * hypothesis, its confidence, test, outcome, conclusion, evidence, parents and
 * comments. Text fields write to the plan as you type; buttons change the plan
 * and redraw the panel. */
(function (RT) {
  'use strict';

  const M = RT.model;
  const esc = (s) => RT.util.esc(s);
  const txt = (s) => esc(s).replace(/\n/g, '<br>');
  let host = null, scroller = null, h = null, lastSel;
  const PREF = 'research-tree:panel', WIDTH = 390, ZOOMS = [0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.6, 1.8];
  const prefs = (() => { try { return Object.assign({ zoom: 1, width: WIDTH }, JSON.parse(localStorage.getItem(PREF) || '{}')); } catch (e) { return { zoom: 1, width: WIDTH }; } })();
  const savePrefs = () => { try { localStorage.setItem(PREF, JSON.stringify(prefs)); } catch (e) { /* this session only */ } };

  /* Text size (A−/A+) and width (drag the left edge), remembered on this computer. */
  function applyPrefs() {
    host.style.zoom = prefs.zoom;
    document.getElementById('panelZoom').textContent = Math.round(prefs.zoom * 100) + '%';
    const max = Math.max(320, window.innerWidth * 0.7);
    scroller.style.width = Math.round(RT.util.clamp(prefs.width, 300, max)) + 'px';
  }

  function zoomStep(dir) {
    const i = ZOOMS.findIndex((z) => z >= prefs.zoom - 0.001);
    prefs.zoom = ZOOMS[RT.util.clamp((i < 0 ? 2 : i) + dir, 0, ZOOMS.length - 1)];
    applyPrefs(); savePrefs();
    h.resized();
  }

  function bindResize() {
    const grip = document.getElementById('panelResize');
    let drag = null;
    grip.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, w: scroller.getBoundingClientRect().width };
      grip.setPointerCapture(e.pointerId);
      grip.classList.add('dragging'); document.body.classList.add('resizing');
    });
    grip.addEventListener('pointermove', (e) => {
      if (!drag) return;
      prefs.width = drag.w + (drag.x - e.clientX);
      applyPrefs();
    });
    const end = () => {
      if (!drag) return;
      drag = null;
      grip.classList.remove('dragging'); document.body.classList.remove('resizing');
      prefs.width = scroller.getBoundingClientRect().width;
      savePrefs(); h.resized();
    };
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
    grip.addEventListener('dblclick', () => { prefs.width = WIDTH; applyPrefs(); savePrefs(); h.resized(); });
    grip.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      prefs.width += e.key === 'ArrowLeft' ? 20 : -20;
      applyPrefs(); savePrefs(); h.resized();
    });
    grip.tabIndex = 0;
  }

  function init(handlers) {
    h = handlers;
    scroller = document.getElementById('panel');
    host = document.getElementById('panelBody');
    document.getElementById('panelSmaller').onclick = () => zoomStep(-1);
    document.getElementById('panelBigger').onclick = () => zoomStep(1);
    document.getElementById('panelZoom').onclick = () => { prefs.zoom = 1; applyPrefs(); savePrefs(); h.resized(); };
    bindResize();
    applyPrefs();
    window.addEventListener('resize', applyPrefs);
    host.addEventListener('input', onInput);
    host.addEventListener('click', onClick);
    host.addEventListener('change', onChange);
  }

  const grow = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };

  function render() {
    const plan = h.getPlan(), sel = h.getSelection();
    const n = sel ? plan.nodes[sel] || null : null;
    const scroll = scroller.scrollTop;
    const draft = host.querySelector('#f-comment');
    const keep = draft && lastSel === sel ? draft.value : '';
    host.innerHTML = n ? nodeHTML(plan, n) : planHTML(plan, sel);
    const c = host.querySelector('#f-comment');
    if (c && keep) c.value = keep;
    host.querySelectorAll('textarea').forEach(grow);
    scroller.scrollTop = lastSel === sel ? scroll : 0;
    lastSel = sel;
  }

  function focusFirst() {
    const t = host.querySelector('textarea:not(:disabled)');
    if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); }
  }

  function focusConclusion() {
    const t = host.querySelector('#f-concl');
    if (t) { t.scrollIntoView({ block: 'center' }); t.focus(); t.setSelectionRange(t.value.length, t.value.length); }
  }

  function focusComments() {
    const t = host.querySelector('#f-comment');
    if (t) { t.scrollIntoView({ block: 'center' }); t.focus(); }
  }

  /* ---------- comments (on the plan or on one hypothesis) ---------- */
  function commentsHTML(list) {
    const open = list.filter((c) => !c.resolved).length;
    const who = RT.ui.author();
    return `<div class="section"><h3>Comments${open ? ` <span class="count">${open}</span>` : ''}</h3>
      ${list.map((c) => `<div class="comment${c.resolved ? ' resolved' : ''}">
        <div class="c-head"><b>${esc(c.author)}</b><span class="hint">${esc(RT.util.date(c.at, true))}</span><span class="spacer"></span>
          <button type="button" data-act="c-resolve" data-cid="${c.id}">${c.resolved ? 'Reopen' : 'Resolve'}</button>
          <button type="button" class="icon" data-act="c-del" data-cid="${c.id}" title="Delete comment" aria-label="Delete comment">✕</button></div>
        <div class="c-text">${txt(c.text)}</div></div>`).join('')}
      <textarea id="f-comment" rows="2" placeholder="A question or remark for your supervisor or co-authors…" aria-label="New comment"></textarea>
      <div class="c-actions"><span class="hint">${who ? `as <a href="#" data-act="c-author">${esc(who)}</a>` : '<a href="#" data-act="c-author">set your name</a>'}</span>
        <span class="spacer"></span><button type="button" data-act="c-add">Comment</button></div>
    </div>`;
  }

  /* ---------- the plan itself ---------- */
  function questionsHTML(plan, sel, idx) {
    const qs = plan.questions, multi = qs.length > 1;
    if (!multi) {
      return `<div class="field"><label for="f-q-${qs[0].id}">Research question <span class="hint">— the root of the tree</span></label>
        <textarea id="f-q-${qs[0].id}" data-bind="q:${qs[0].id}" rows="2" placeholder="What do you want to find out?">${esc(qs[0].text)}</textarea></div>
      <div class="section q-actions"><button type="button" data-act="add-root" data-rq="${qs[0].id}">+ ${idx.roots.length ? 'Add an alternative hypothesis' : 'Add a first hypothesis'}</button>
        <button type="button" data-act="add-q" title="Another question studied at the same time, with its own tree">+ Add a parallel research question</button></div>`;
    }
    return `<div class="field"><label>Research questions <span class="hint">— studied in parallel, each with its own tree</span></label>
      ${qs.map((q, i) => `<div class="q-item${q.id === sel ? ' on' : ''}">
        <label for="f-q-${q.id}" class="q-label">RQ${i + 1}</label>
        <textarea id="f-q-${q.id}" data-bind="q:${q.id}" rows="2" placeholder="What do you want to find out?">${esc(q.text)}</textarea>
        <div class="q-actions"><span class="hint">${idx.rootsOf(q.id).length ? `hypotheses ${i ? `Q${i + 1}·` : ''}H1…` : 'no hypothesis yet'}</span><span class="spacer"></span>
          <button type="button" data-act="add-root" data-rq="${q.id}">+ Hypothesis</button>
          <button type="button" data-act="q-show" data-rq="${q.id}">Show</button>
          <button type="button" class="icon" data-act="q-del" data-rq="${q.id}" title="Remove this question and its hypotheses" aria-label="Remove RQ${i + 1}">✕</button></div>
      </div>`).join('')}
      <button type="button" data-act="add-q">+ Add a parallel research question</button></div>`;
  }

  function planHTML(plan, sel) {
    const s = M.stats(plan), idx = M.index(plan);
    const stat = (k, label) => `<div class="stat st-${k}"><b>${s[k]}</b><span>${label}</span></div>`;
    const open = M.openComments(plan).filter((o) => o.node);
    return `<div class="panel-inner">
      <div class="p-kicker">Research plan</div>
      <div class="field"><label for="f-title">Title</label>
        <input type="text" id="f-title" data-bind="plan.title" value="${esc(plan.title)}"></div>
      ${questionsHTML(plan, sel, idx)}
      <div class="field"><label for="f-ctx">Context <span class="hint">background, motivation, constraints</span></label>
        <textarea id="f-ctx" data-bind="plan.context" rows="3" placeholder="Why this question matters, what is already known, what you can and cannot do…">${esc(plan.context)}</textarea></div>
      ${s.total ? `<div class="section"><h3>Progress</h3><div class="stats">
        ${stat('planned', 'planned')}${stat('running', 'running')}${stat('supported', 'supported')}
        ${stat('refuted', 'refuted')}${stat('inconclusive', 'inconclusive')}${stat('abandoned', 'abandoned')}
      </div></div>` : ''}
      ${open.length ? `<div class="section"><h3>Open comments on hypotheses <span class="count">${open.length}</span></h3>
        ${open.map(({ node, comment }) => `<div class="c-link"><a href="#" class="linklike" data-act="goto-comments" data-id="${node.id}">${idx.tag(node.id)}</a>
          <b>${esc(comment.author)}:</b> ${esc(comment.text.length > 90 ? comment.text.slice(0, 90) + '…' : comment.text)}</div>`).join('')}
      </div>` : ''}
      ${commentsHTML(plan.comments)}
      <div class="section help"><h3>How it works</h3><ol>
        <li>Each card is a <b>hypothesis</b> (H) with the <b>test</b> (T) that will decide it.</li>
        <li>Before running the test, write your prediction, what would count as supported or refuted, and how confident you are, then <b>lock</b> it. The date is kept.</li>
        <li>When the test is done, record the <b>outcome</b> — supported, refuted or inconclusive — and write the <b>conclusion</b> (C).</li>
        <li>Each outcome opens a branch for the next hypothesis. Add one only when you need it. A hypothesis can also follow from several results.</li>
        <li>The path your results actually took becomes the <b>research story</b>. <b>History</b> compares the plan with what happened.</li>
      </ol></div>
    </div>`;
  }

  /* ---------- one hypothesis ---------- */
  function nodeHTML(plan, n) {
    const idx = M.index(plan), tag = (l) => idx.tag(n.id, l), t = n.test, locked = !!t.lockedAt;
    const rq = M.rqOf(plan, n);
    const dis = locked ? ' disabled' : '';
    const D = RT.util.date;
    const short = (s, k) => (s.length > k ? s.slice(0, k) + '…' : s);

    const crumbs = [];
    for (let c = n; c.parentId; c = plan.nodes[c.parentId]) {
      const p = plan.nodes[c.parentId];
      crumbs.unshift(`<a href="#" data-act="goto" data-id="${p.id}">${idx.tag(p.id)}</a><span class="cr-b b-${c.branch}" title="if ${c.branch}">${M.ICON[c.branch]}</span>›`);
    }
    crumbs.unshift(`<a href="#" data-act="goto" data-id="${rq}">${M.rqLabel(plan, rq)}</a>›`);
    crumbs.push(`<span>${tag('H')}</span>`);

    const field = (id, bind, label, hint, ph, val, rows) => `<div class="field"><label for="${id}">${label}${hint ? ` <span class="hint">${hint}</span>` : ''}</label>
      <textarea id="${id}" data-bind="${bind}" rows="${rows || 2}" placeholder="${ph}"${bind.startsWith('test.') ? dis : ''}>${esc(val)}</textarea></div>`;

    const chip = (act, v, label, on, colorKey) =>
      `<button type="button" class="chip${on ? ' on' : ''}" data-act="${act}" data-v="${v}" style="--c:var(--${colorKey});--c-bg:var(--${colorKey}-bg)">${label}</button>`;

    const conf = n.confidence;
    const confHTML = `<div class="field"><label for="f-conf">Confidence before testing <span class="hint">how likely you think it is true</span></label>
      ${conf == null
        ? `<button type="button" data-act="conf-set"${dis}>Set a confidence</button>`
        : `<div class="conf-row"><span class="hint">unlikely</span><input type="range" id="f-conf" min="0" max="100" step="5" value="${conf}" data-bind="confidence"${dis}><span class="hint">likely</span>
            <output class="conf-val">${conf} %</output>${locked ? '' : '<button type="button" class="icon" data-act="conf-clear" title="Clear the confidence" aria-label="Clear the confidence">✕</button>'}</div>`}
    </div>`;

    const amends = t.amendments.length ? `<details class="amends"><summary>Amended ${t.amendments.length} time${t.amendments.length > 1 ? 's' : ''} after locking</summary><ul>
      ${t.amendments.map((a) => `<li><b>${esc(D(a.at, true))}</b> — ${esc(a.reason)}<br><span class="hint">Before: ${esc(a.previous.prediction || '(no prediction)')}${a.previous.confidence != null ? ` · confidence ${a.previous.confidence} %` : ''}</span></li>`).join('')}
    </ul></details>` : '';

    // Follows from: the main parent, then extra links
    const reach = M.reachable(plan, n.id);
    const eligible = idx.order.filter((id) => id !== n.id && !reach.has(id));
    const main = n.parentId
      ? `<div class="nx-row"><span class="nx-b b-${n.branch}">${M.ICON[n.branch]} ${idx.tag(n.parentId)} ${n.branch}</span><span class="hint">main parent: places it in the tree</span></div>`
      : plan.questions.length > 1
        ? `<div class="nx-row"><label for="f-rq" class="hint">A first-level hypothesis of</label>
            <select id="f-rq" aria-label="Research question">${plan.questions.map((q, i) => `<option value="${q.id}"${q.id === n.rq ? ' selected' : ''}>RQ${i + 1}${q.text.trim() ? ' — ' + esc(short(q.text, 40)) : ''}</option>`).join('')}</select></div>`
        : '<div class="nx-row"><span class="hint">A first-level hypothesis: it follows from the research question.</span></div>';
    const links = n.links.map((l, i) => `<div class="nx-row"><span class="nx-b b-${l.branch}">${M.ICON[l.branch]} ${idx.tag(l.from)} ${l.branch}</span>
      <a href="#" class="linklike" data-act="goto" data-id="${l.from}">show</a><span class="spacer"></span>
      <button type="button" data-act="link-del" data-i="${i}">Remove</button></div>`).join('');
    const linkAdd = eligible.length ? `<div class="link-add">
      <select id="f-link-from" aria-label="Hypothesis">${eligible.map((id) => `<option value="${id}">${idx.tag(id)} — ${esc(short(plan.nodes[id].hypothesis || '(not written)', 40))}</option>`).join('')}</select>
      <select id="f-link-branch" aria-label="Outcome">${M.OUTCOMES.map((o) => `<option value="${o}">if ${o}</option>`).join('')}</select>
      <button type="button" data-act="link-add">Add</button></div>` : '';

    const kids = idx.children(n.id);
    const linkedKids = Object.values(plan.nodes).filter((k) => k.links.some((l) => l.from === n.id));
    const next = M.OUTCOMES.map((b) => {
      const ks = kids.filter((k) => k.branch === b).concat(linkedKids.filter((k) => k.links.some((l) => l.from === n.id && l.branch === b)));
      return `<div class="nx-row"><span class="nx-b b-${b}">${M.ICON[b]} If ${b}</span>
        ${ks.map((k) => `<a href="#" class="linklike" data-act="goto" data-id="${k.id}" title="${esc(k.hypothesis)}">${idx.tag(k.id)}</a>`).join(' ')}
        <button type="button" data-act="add-child" data-b="${b}">+ Add</button></div>`;
    }).join('');

    const desc = M.descendants(plan, n.id).length;

    return `<div class="panel-inner st-${M.visual(n)}">
      <div class="p-head"><span class="p-id">${tag('H')}</span><span class="p-badge">${M.badge(n)}</span></div>
      <nav class="crumbs">${crumbs.join(' ')}</nav>
      ${field('f-hyp', 'hypothesis', 'Hypothesis', '', 'A statement a test can support or refute', n.hypothesis, 2)}
      ${confHTML}

      <div class="section"><h3><span class="tag">${tag('T')}</span>Test</h3>
        ${locked ? `<div class="lockbar">🔒 Prediction locked on ${esc(D(t.lockedAt, true))}<span class="spacer"></span><button type="button" data-act="amend">Amend…</button></div>` : ''}
        ${field('f-method', 'test.method', 'Method', 'how you will test it', 'Design, sample, measurements, analysis…', t.method, 2)}
        ${field('f-pred', 'test.prediction', 'Prediction', 'what you expect to observe', 'If the hypothesis is true, we will see…', t.prediction, 2)}
        ${field('f-sup', 'test.supportedIf', 'Counts as supported if', '', 'e.g. difference ≥ 20 %, p < 0.05', t.supportedIf, 1)}
        ${field('f-ref', 'test.refutedIf', 'Counts as refuted if', '', 'e.g. difference < 5 %', t.refutedIf, 1)}
        <div class="field"><label for="f-est">Estimate <span class="hint">time, cost, resources</span></label>
          <input type="text" id="f-est" data-bind="test.estimate" value="${esc(t.estimate)}" placeholder="e.g. 2 weeks, €300, the lab's PCR machine"${dis}></div>
        ${!locked && !n.outcome ? `<div class="lock-row"><button type="button" data-act="lock">🔒 Lock prediction</button>
          <span class="hint">Freezes the test, prediction and confidence with today's date, before you run it.</span></div>` : ''}
        ${amends}
      </div>

      <div class="section"><h3>Status</h3><div class="chips">
        ${M.STATUSES.map((s) => chip('status', s, M.STATUS_LABEL[s], n.status === s, s)).join('')}
      </div></div>

      <div class="section"><h3>Outcome</h3><div class="chips">
        ${M.OUTCOMES.map((o) => chip('outcome', o, M.ICON[o] + ' ' + M.OUTCOME_LABEL[o], n.outcome === o, o)).join('')}
      </div>
      ${n.outcome && !locked ? '<p class="warn">⚠ The prediction was not locked before this outcome was recorded. The research story will say so.</p>' : ''}
      ${n.outcome && n.concludedAt ? `<p class="hint">Outcome recorded ${esc(D(n.concludedAt, true))}</p>` : ''}
      </div>

      <div class="section"><h3><span class="tag">${tag('C')}</span>Conclusion</h3>
        <textarea id="f-concl" data-bind="conclusion" rows="3" placeholder="What did you learn? What does it mean for the research question?">${esc(n.conclusion)}</textarea>
        <div class="cbox-row">${n.conclusionBox
          ? `<button type="button" data-act="cbox-off">Remove the box from the tree</button><span class="hint">The tree shows this conclusion as a box between ${tag('H')} and its follow-ups.</span>`
          : `<button type="button" data-act="cbox-on">+ Show as a box in the tree</button><span class="hint">Between ${tag('H')} and its follow-ups, so they read as coming from this conclusion.</span>`}</div></div>

      <div class="section"><h3>Evidence</h3>
        ${n.evidence.map((e, i) => `<div class="ev-row">
          <input type="text" data-ev="${i}" data-evf="label" value="${esc(e.label)}" placeholder="Label" aria-label="Label">
          <input type="text" data-ev="${i}" data-evf="url" value="${esc(e.url)}" placeholder="Link, DOI or file path" aria-label="Link">
          ${/^https?:\/\//i.test(e.url) ? `<a href="${esc(e.url)}" target="_blank" rel="noopener" title="Open">↗</a>` : ''}
          <button type="button" class="icon" data-act="ev-del" data-i="${i}" title="Remove" aria-label="Remove">✕</button></div>`).join('')}
        <button type="button" data-act="ev-add">+ Add a link or file</button></div>

      <div class="section"><h3>Notes</h3>
        <textarea id="f-notes" data-bind="notes" rows="2" placeholder="Problems, ideas, people to ask…">${esc(n.notes)}</textarea></div>

      ${commentsHTML(n.comments)}

      <div class="section"><h3>Follows from</h3>${main}${links}
        ${linkAdd ? `<p class="hint">When another result also leads to this hypothesis, add it here. It is drawn as a dashed line.</p>${linkAdd}` : ''}</div>

      <div class="section"><h3>Next hypotheses</h3>${next}</div>

      <div class="section"><button type="button" class="danger-btn" data-act="delete">Delete ${tag('H')}${desc ? ` and its ${desc} follow-up${desc > 1 ? 's' : ''}` : ''}</button></div>
    </div>`;
  }

  /* ---------- events ---------- */
  function current() {
    const plan = h.getPlan(), sel = h.getSelection();
    return { plan, n: sel ? plan.nodes[sel] || null : null };
  }

  function onChange(e) {
    if (e.target.id !== 'f-rq') return;
    const { n } = current();
    if (!n || n.parentId) return;
    n.rq = e.target.value;
    h.change();
    render();
  }

  function onInput(e) {
    const t = e.target;
    if (t.tagName === 'TEXTAREA') grow(t);
    const { plan, n } = current();
    const b = t.dataset.bind;
    if (b === 'confidence') {
      if (!n) return;
      n.confidence = Number(t.value);
      const out = host.querySelector('.conf-val');
      if (out) out.textContent = t.value + ' %';
      h.change({ typing: true });
      return;
    }
    if (b && b.startsWith('q:')) {
      const q = M.question(plan, b.slice(2));
      if (q) { q.text = t.value; h.change({ typing: true }); }
      return;
    }
    if (b) {
      const [head, key] = b.split('.');
      const obj = head === 'plan' ? plan : head === 'test' ? n && n.test : n;
      const k = head === 'plan' || head === 'test' ? key : head;
      if (!obj) return;
      obj[k] = t.value;
      h.change({ typing: true });
      return;
    }
    if (t.dataset.ev != null && n) {
      const ev = n.evidence[+t.dataset.ev];
      if (ev) { ev[t.dataset.evf] = t.value; h.change({ typing: true }); }
    }
  }

  async function onClick(e) {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const act = a.dataset.act, v = a.dataset.v;
    const { plan, n } = current();
    if (a.tagName === 'A') e.preventDefault();
    if (act === 'goto') { h.select(a.dataset.id, true); return; }
    if (act === 'goto-comments') { h.select(a.dataset.id, true); focusComments(); return; }
    if (act === 'add-root') { h.addHypothesis(null, null, a.dataset.rq || null); return; }
    if (act === 'add-q') { h.addQuestion(); return; }
    if ((act === 'cbox-on' || act === 'cbox-off') && n) { h.conclusionBox(n.id, act === 'cbox-on'); render(); return; }
    if (act === 'q-show') { h.select(a.dataset.rq, true); return; }
    if (act === 'q-del') {
      const i = plan.questions.findIndex((q) => q.id === a.dataset.rq);
      const k = M.index(plan).order.filter((id) => M.rqOf(plan, plan.nodes[id]) === a.dataset.rq).length;
      if (i < 0 || !(await RT.ui.confirm(`Remove RQ${i + 1}${k ? ` and its ${k} hypothes${k > 1 ? 'es' : 'is'}` : ''}? You can undo this with ⌘Z.`, { title: 'Remove a research question', okLabel: 'Remove', danger: true }))) return;
      M.removeQuestion(plan, a.dataset.rq);
      h.select(null);
      h.change(); render();
      return;
    }
    if (act === 'c-author') { await RT.ui.askAuthor(); render(); return; }

    const list = n ? n.comments : plan.comments;
    if (act === 'c-add') {
      const box = host.querySelector('#f-comment');
      const text = box ? box.value.trim() : '';
      if (!text) { if (box) box.focus(); return; }
      const who = RT.ui.author() || await RT.ui.askAuthor();
      if (!who) return;
      M.addComment(list, who, text);
      box.value = '';
      h.change(); render(); focusComments();
      return;
    }
    if (act === 'c-resolve' || act === 'c-del') {
      const i = list.findIndex((c) => c.id === a.dataset.cid);
      if (i < 0) return;
      if (act === 'c-resolve') list[i].resolved = !list[i].resolved;
      else list.splice(i, 1);
      h.change(); render();
      return;
    }
    if (!n) return;

    switch (act) {
      case 'status': M.setStatus(n, v); break;
      case 'outcome': M.setOutcome(n, v); break;
      case 'lock': M.lock(n); break;
      case 'conf-set': n.confidence = 50; break;
      case 'conf-clear': n.confidence = null; break;
      case 'amend': {
        const r = await RT.ui.prompt('Why are you changing the locked prediction? This note and the old prediction stay in the record.', { title: 'Amend the prediction', okLabel: 'Unlock' });
        if (r === null) return;
        M.amend(n, r.trim() || '(no reason given)');
        break;
      }
      case 'ev-add': n.evidence.push({ label: '', url: '' }); break;
      case 'ev-del': n.evidence.splice(+a.dataset.i, 1); break;
      case 'link-add': {
        const from = host.querySelector('#f-link-from').value, br = host.querySelector('#f-link-branch').value;
        if (!M.addLink(plan, n, from, br)) { h.toast('That link already exists.'); return; }
        break;
      }
      case 'link-del': n.links.splice(+a.dataset.i, 1); break;
      case 'add-child': h.addHypothesis(n.id, a.dataset.b); return;
      case 'delete': {
        const L = M.index(plan).tag(n.id);
        const d = M.removeNode(JSON.parse(JSON.stringify(plan)), n.id) - 1;   // follow-ups linked from elsewhere stay
        const kept = M.descendants(plan, n.id).length - d;
        const ok = await RT.ui.confirm(`Delete ${L}${d ? ` and ${d} follow-up${d > 1 ? 's' : ''}` : ''}?${kept ? ` ${kept} follow-up${kept > 1 ? 's' : ''} also linked from elsewhere will stay, moved there.` : ''} You can undo this with ⌘Z.`, { title: 'Delete', okLabel: 'Delete', danger: true });
        if (ok) h.deleteNode(n.id);
        return;
      }
      default: return;
    }
    h.change();
    render();
    if (act === 'ev-add') { const ins = host.querySelectorAll('[data-evf="label"]'); if (ins.length) ins[ins.length - 1].focus(); }
  }

  RT.panel = { init, render, focusFirst, focusComments, focusConclusion };
})(window.RT);
