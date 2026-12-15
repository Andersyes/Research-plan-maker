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
    // plots dropped or pasted on the Evidence section of a hypothesis
    const imagesOf = (dt) => [...(dt && dt.files ? dt.files : [])].filter((f) => /^image\//.test(f.type));
    host.addEventListener('dragover', (e) => { if (e.target.closest('.ev-section')) { e.preventDefault(); e.target.closest('.ev-section').classList.add('drop'); } });
    host.addEventListener('dragleave', (e) => { const s = e.target.closest('.ev-section'); if (s) s.classList.remove('drop'); });
    host.addEventListener('drop', (e) => {
      const sec = e.target.closest('.ev-section'), { n } = current();
      if (!sec || !n) return;
      e.preventDefault(); e.stopPropagation(); sec.classList.remove('drop');
      const files = imagesOf(e.dataTransfer);
      if (files.length) addPlots(n, files); else h.toast('Drop an image file (PNG, JPG, SVG…).');
    });
    host.addEventListener('paste', (e) => {
      const { n } = current();
      if (!n || !e.target.closest('.ev-section')) return;
      const files = imagesOf(e.clipboardData);
      if (files.length) { e.preventDefault(); addPlots(n, files); }
    });
  }

  const grow = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };

  function render() {
    const plan = h.getPlan(), sel = h.getSelection();
    const n = sel ? plan.nodes[sel] || null : null;
    const ev = !n && sel ? M.eventOf(plan, sel) : null;
    const scroll = scroller.scrollTop;
    const draft = host.querySelector('#f-comment');
    const keep = draft && lastSel === sel ? draft.value : '';
    host.innerHTML = n ? (n.final ? finalHTML(plan, n) : nodeHTML(plan, n)) : ev ? eventHTML(plan, ev) : planHTML(plan, sel);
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
  /* One question among several: its text, its study or paper when the project has any, and its actions. */
  function questionItem(plan, q, sel, idx) {
    const label = M.rqLabel(plan, q.id), i = plan.questions.indexOf(q), only = plan.questions.length < 2;
    const short = (s) => (s.length > 34 ? s.slice(0, 34) + '…' : s);
    return `<div class="q-item${q.id === sel ? ' on' : ''}">
        <label for="f-q-${q.id}" class="q-label">${label}</label>
        <textarea id="f-q-${q.id}" data-bind="q:${q.id}" rows="2" placeholder="What do you want to find out?">${esc(q.text)}</textarea>
        ${plan.studies.length ? `<label class="q-in">Part of <select data-q-study="${q.id}" aria-label="Study or paper of ${label}">
          ${plan.studies.map((s) => `<option value="${s.id}"${q.study === s.id ? ' selected' : ''}>${M.studyLabel(plan, s.id)}${s.title.trim() ? ' — ' + esc(short(s.title.trim())) : ''}</option>`).join('')}
          <option value=""${q.study ? '' : ' selected'}>No study or paper</option></select></label>` : ''}
        <div class="q-actions"><span class="hint" title="How this question’s hypotheses are numbered">${idx.rootsOf(q.id).length ? `${i ? `Q${i + 1}·` : ''}H1…` : 'empty'}</span><span class="spacer"></span>
          <button type="button" data-act="add-root" data-rq="${q.id}">+ Hypothesis</button>
          <button type="button" data-act="q-show" data-rq="${q.id}">Show</button>
          <button type="button" data-act="clip-copy-rq" data-rq="${q.id}" title="Copy this question with its whole tree, to paste it as a new question (here or in another project)">Copy</button>
          ${only ? '' : `<button type="button" class="icon" data-act="q-del" data-rq="${q.id}" title="Remove this question and its hypotheses" aria-label="Remove ${label}">✕</button>`}</div>
      </div>`;
  }

  const ADD_STUDY = `<div class="q-actions"><button type="button" data-act="add-study" data-kind="study">+ Study</button>
        <button type="button" data-act="add-study" data-kind="paper">+ Paper</button>`;

  function questionsHTML(plan, sel, idx) {
    const qs = plan.questions;
    if (plan.studies.length) {
      const last = plan.studies.length - 1, loose = M.questionsOf(plan, null);
      return `<div class="field"><label>Studies and papers <span class="hint">— each with its research questions</span></label>
      ${plan.studies.map((s, i) => `<div class="s-item${s.id === sel ? ' on' : ''}">
        <div class="s-head"><label class="s-label" for="f-s-${s.id}">${M.studyLabel(plan, s.id)}</label>
          <span class="seg" role="group" aria-label="Study or paper">${M.STUDY_KINDS.map((k) => `<button type="button" class="${s.kind === k ? 'on' : ''}" data-act="s-kind" data-s="${s.id}" data-v="${k}">${M.STUDY_LABEL[k]}</button>`).join('')}</span><span class="spacer"></span>
          ${last ? `<button type="button" class="icon" data-act="s-move" data-s="${s.id}" data-v="-1" title="Move up, with its questions" aria-label="Move up"${i ? '' : ' disabled'}>↑</button>
          <button type="button" class="icon" data-act="s-move" data-s="${s.id}" data-v="1" title="Move down, with its questions" aria-label="Move down"${i < last ? '' : ' disabled'}>↓</button>` : ''}
          <button type="button" class="icon" data-act="s-del" data-s="${s.id}" title="Remove this ${s.kind}; its research questions stay" aria-label="Remove ${M.studyLabel(plan, s.id)}">✕</button></div>
        <textarea id="f-s-${s.id}" data-bind="s:${s.id}" rows="1" placeholder="Title of the ${s.kind}">${esc(s.title)}</textarea>
        ${M.questionsOf(plan, s.id).map((q) => questionItem(plan, q, sel, idx)).join('')}
        <button type="button" data-act="add-q" data-s="${s.id}">+ Add a research question</button></div>`).join('')}
      ${loose.length ? `<div class="s-none">In no study or paper</div>${loose.map((q) => questionItem(plan, q, sel, idx)).join('')}` : ''}
      ${ADD_STUDY}<button type="button" data-act="add-q" title="A question of the project that is in no study or paper">+ Question on its own</button></div></div>`;
    }
    const group = `<div class="section">${ADD_STUDY}<span class="hint">optional: a level above the research questions, to group them</span></div></div>`;
    if (qs.length < 2) {
      return `<div class="field"><label for="f-q-${qs[0].id}">Research question <span class="hint">— the root of the tree</span></label>
        <textarea id="f-q-${qs[0].id}" data-bind="q:${qs[0].id}" rows="2" placeholder="What do you want to find out?">${esc(qs[0].text)}</textarea></div>
      <div class="section q-actions"><button type="button" data-act="add-root" data-rq="${qs[0].id}">+ ${idx.roots.length ? 'Add an alternative hypothesis' : 'Add a first hypothesis'}</button>
        <button type="button" data-act="add-q" title="Another question studied at the same time, with its own tree">+ Add a parallel research question</button>
        <button type="button" data-act="clip-copy-rq" data-rq="${qs[0].id}" title="Copy the question with its whole tree, to paste it as a new question (here or in another project)">Copy the tree</button></div>
      ${group}`;
    }
    return `<div class="field"><label>Research questions <span class="hint">— studied in parallel, each with its own tree</span></label>
      ${qs.map((q) => questionItem(plan, q, sel, idx)).join('')}
      <button type="button" data-act="add-q">+ Add a parallel research question</button></div>
      ${group}`;
  }

  function planHTML(plan, sel) {
    const s = M.stats(plan), idx = M.index(plan);
    const stat = (k, label) => `<div class="stat st-${k}"><b>${s[k]}</b><span>${label}</span></div>`;
    const full = !RT.mode.simple;
    const open = full ? M.openComments(plan).filter((o) => o.node) : [];
    return `<div class="panel-inner">
      <div class="p-kicker">Research project</div>
      <div class="field"><label for="f-title">Title <span class="hint">one file per project: a PhD, a postdoc, a contract…</span></label>
        <input type="text" id="f-title" data-bind="plan.title" value="${esc(plan.title)}" placeholder="e.g. PhD: aerosols and low clouds"></div>
      ${questionsHTML(plan, sel, idx)}
      <div class="field"><label for="f-ctx">Context <span class="hint">background, motivation, constraints</span></label>
        <textarea id="f-ctx" data-bind="plan.context" rows="3" placeholder="Why this project matters, what is already known, what you can and cannot do…">${esc(plan.context)}</textarea></div>
      ${s.total ? `<div class="section"><h3>Progress</h3><div class="stats">
        ${stat('planned', 'planned')}${stat('running', 'running')}${stat('supported', 'supported')}
        ${stat('refuted', 'refuted')}${stat('inconclusive', 'inconclusive')}${stat('abandoned', 'abandoned')}
      </div></div>` : ''}
      ${open.length ? `<div class="section"><h3>Open comments on hypotheses <span class="count">${open.length}</span></h3>
        ${open.map(({ node, comment }) => `<div class="c-link"><a href="#" class="linklike" data-act="goto-comments" data-id="${node.id}">${idx.tag(node.id)}</a>
          <b>${esc(comment.author)}:</b> ${esc(comment.text.length > 90 ? comment.text.slice(0, 90) + '…' : comment.text)}</div>`).join('')}
      </div>` : ''}
      ${full ? commentsHTML(plan.comments) : ''}
      <div class="section help"><h3>How it works</h3><ol>
        <li>This file is one <b>project</b>: your PhD, postdoc or contract. It holds one or more <b>research questions</b>, which you can group into <b>studies</b> or <b>papers</b>.</li>
        <li>Each card is a <b>hypothesis</b> (H) with the <b>test</b> (T) that will decide it.</li>
        ${full ? `<li>Before running the test, write your prediction, what would count as supported or refuted, and how confident you are, then <b>lock</b> it. The date is kept.</li>
        <li>When the test is done, record the <b>outcome</b> — supported, refuted or inconclusive — and write the <b>conclusion</b> (C).</li>
        <li>Each outcome opens a branch for the next hypothesis. Add one only when you need it. A hypothesis can also follow from several results.</li>
        <li>The path your results actually took becomes the <b>research story</b>. <b>History</b> compares the plan with what happened.</li>
        <li>For a lighter view while framing the plan, switch to <b>Simple</b> at the top.</li>`
        : `<li>Each outcome of a test opens a branch for the next hypothesis: what you would look at next if it is supported, or refuted.</li>
        <li>This is the <b>Simple</b> view: the questions and the hypotheses, with their status and outcome, to frame what matters most. <b>Full</b>, at the top, adds the tests, conclusions and recaps, the calendar, requirements, plots, comments and History. Nothing is deleted when you switch.</li>`}
      </ol></div>
    </div>`;
  }

  /* ---------- evidence: links, files and plots ---------- */
  const IMG_URL = /^(https?:\/\/\S+\.(png|jpe?g|gif|webp|svg)(\?\S*)?|data:image\/[\w+.-]+[;,]\S+)$/i;
  function evidenceRow(e, i) {
    const src = e.image ? M.asset(e.image) : IMG_URL.test(e.url.trim()) ? e.url.trim() : null;
    const pic = e.image || src
      ? `<button type="button" class="ev-thumb" data-act="ev-view" data-i="${i}" title="Show at full size">${src ? `<img src="${esc(src)}" alt="${esc(e.label || 'plot')}">` : '<span class="hint">image missing</span>'}</button>` : '';
    return `<div class="ev-item">${pic}<div class="ev-row">
      <input type="text" data-ev="${i}" data-evf="label" value="${esc(e.label)}" placeholder="${e.image ? 'Caption' : 'Label'}" aria-label="Label">
      ${e.image ? '<span class="hint ev-kind">plot in the file</span>' : `<input type="text" data-ev="${i}" data-evf="url" value="${esc(e.url)}" placeholder="Link, DOI or file path" aria-label="Link">`}
      ${/^https?:\/\//i.test(e.url) ? `<a href="${esc(e.url)}" target="_blank" rel="noopener" title="Open">↗</a>` : ''}
      <button type="button" class="icon" data-act="ev-del" data-i="${i}" title="Remove" aria-label="Remove">✕</button></div></div>`;
  }

  async function addPlots(n, files) {
    let added = 0;
    for (const f of files) {
      try {
        const url = await RT.ui.readImage(f);
        n.evidence.push({ label: (f.name || 'Plot').replace(/\.[^.]+$/, ''), url: '', image: M.putAsset(url) });
        added++;
      } catch (err) { h.toast(err.message); }
    }
    if (added) { h.change(); render(); }
  }

  function pickPlots(n) {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/*'; input.multiple = true;
    input.onchange = () => addPlots(n, [...input.files]);
    input.click();
  }

  /* ---------- requirements (a hypothesis's or an event's) ---------- */
  const REQ_ICON = { met: '✓', waiting: '⏳', failed: '⚠', missing: '?' };
  function reqName(plan, idx, r) {
    if (plan.nodes[r.id]) return `${r.need === 'done' ? idx.tag(r.id, 'T') : idx.tag(r.id)} ${M.NEED_LABEL[r.need]}`;
    const e = M.eventOf(plan, r.id);
    return `${esc(e ? e.title || M.EVENT_LABEL[e.kind] : 'event')} done`;
  }
  function reqHTML(plan, ho, idx) {
    const short = (s, k) => (s.length > k ? s.slice(0, k) + '…' : s);
    const rows = ho.requires.map((r, i) => {
      const st = M.reqState(plan, r), t = plan.nodes[r.id];
      const why = st === 'met' ? 'met' : st === 'waiting' ? 'not yet' : st === 'missing' ? 'no longer in the project'
        : t ? (t.status === 'abandoned' ? 'it was abandoned' : `it was ${t.outcome}`) : '';
      return `<div class="nx-row req req-${st}"><span class="req-b">${REQ_ICON[st]} ${reqName(plan, idx, r)}</span><span class="hint">${why}</span>
        <a href="#" class="linklike" data-act="goto" data-id="${r.id}">show</a><span class="spacer"></span>
        <button type="button" data-act="req-del" data-i="${i}">Remove</button></div>`;
    }).join('');
    const hyps = idx.order.filter((id) => M.canRequire(plan, ho.id, id, 'done'));
    const evs = plan.events.filter((e) => M.canRequire(plan, ho.id, e.id, 'done'));
    const add = hyps.length || evs.length ? `<div class="link-add">
      <select id="f-req-target" aria-label="What it needs">
        ${hyps.length ? `<optgroup label="Hypotheses">${hyps.map((id) => `<option value="${id}">${idx.tag(id)} — ${esc(short(plan.nodes[id].hypothesis || '(not written)', 36))}</option>`).join('')}</optgroup>` : ''}
        ${evs.length ? `<optgroup label="Events">${evs.map((e) => `<option value="${e.id}">${esc(short(e.title || M.EVENT_LABEL[e.kind], 44))}</option>`).join('')}</optgroup>` : ''}
      </select>
      <select id="f-req-need" aria-label="What must happen"${hyps.length ? '' : ' disabled'}>${M.NEEDS.map((k) => `<option value="${k}">${M.NEED_LABEL[k]}</option>`).join('')}</select>
      <button type="button" data-act="req-add">Add</button></div>` : '';
    return `<div class="section"><h3>Requirements</h3>${rows || '<p class="hint">Nothing needed first.</p>'}
      ${add ? `<p class="hint">What must happen before this can go ahead: another test done, a hypothesis supported or refuted, or an event done. Shown as a dotted line in the tree and in the timeline.</p>${add}` : ''}</div>`;
  }

  /* ---------- an event of the calendar ---------- */
  function eventHTML(plan, e) {
    const idx = M.index(plan);
    const chip = (k) => `<button type="button" class="chip${e.kind === k ? ' on' : ''}" data-act="ev-kind" data-v="${k}" style="--c:var(--k-${k});--c-bg:var(--surface-2)">${M.EVENT_LABEL[k]}</button>`;
    const waiting = plan.events.filter((x) => x.requires.some((r) => r.id === e.id)).map((x) => x.id)
      .concat(Object.values(plan.nodes).filter((n) => n.requires.some((r) => r.id === e.id)).map((n) => n.id));
    return `<div class="panel-inner ev-panel k-${e.kind}">
      <div class="p-head"><span class="p-id">${M.EVENT_LABEL[e.kind]}</span><span class="p-badge">${e.done ? 'Done' : e.milestone ? '◆ Milestone' : 'Event'}</span></div>
      <div class="field"><label for="f-ev-title">Title</label>
        <input type="text" id="f-ev-title" data-bind="ev.title" value="${esc(e.title)}" placeholder="e.g. Draft the methods chapter, Lab meeting talk"></div>
      <div class="section"><h3>Kind</h3><div class="chips">${M.EVENT_KINDS.map(chip).join('')}</div></div>
      ${plan.studies.length || plan.questions.length > 1 ? `<div class="field"><label for="f-ev-about">Part of <span class="hint">the calendar can show or hide each one</span></label>
        <select id="f-ev-about">${[`<option value="">The whole project</option>`].concat(M.outline(plan).map(({ id, label, text, sub }) => `<option value="${id}"${M.aboutOf(plan, e) === id ? ' selected' : ''}>${sub ? '&nbsp;&nbsp;&nbsp;' : ''}${label}${text ? ' — ' + esc(text.length > 40 ? text.slice(0, 40) + '…' : text) : ''}</option>`)).join('')}</select></div>` : ''}
      <div class="field"><label>When</label>
        <div class="date-row"><input type="date" data-bind="ev.start" value="${e.start}" aria-label="Start">
          <span class="hint">to</span><input type="date" data-bind="ev.end" value="${e.end}" aria-label="End">
          ${e.start || e.end ? '<button type="button" class="linklike" data-act="dates-clear" title="Take this event off the calendar without deleting it">Clear dates</button>' : ''}</div></div>
      <div class="field date-row">
        <label class="check"><input type="checkbox" id="f-ev-done"${e.done ? ' checked' : ''}> Done</label>
        <label class="check" title="Show as a milestone (◆) in the calendar and the timeline"><input type="checkbox" id="f-ev-ms"${e.milestone ? ' checked' : ''}> ◆ Milestone</label></div>
      <div class="field"><label for="f-ev-notes">Notes</label>
        <textarea id="f-ev-notes" data-bind="ev.notes" rows="3" placeholder="Where, who, what to prepare…">${esc(e.notes)}</textarea></div>
      ${reqHTML(plan, e, idx)}
      ${waiting.length ? `<div class="section"><h3>Waiting on this</h3><p>${waiting.map((id) => `<a href="#" class="linklike" data-act="goto" data-id="${id}">${plan.nodes[id] ? idx.tag(id) : esc(M.eventOf(plan, id).title || 'event')}</a>`).join(', ')}</p></div>` : ''}
      <div class="section">${M.span(e) ? '<button type="button" data-act="dates-clear">Remove from the calendar</button> ' : ''}<button type="button" class="danger-btn" data-act="ev-delete">Delete this event</button></div>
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
    const eligible = idx.order.filter((id) => id !== n.id && !reach.has(id) && !plan.nodes[id].final);
    const main = n.parentId
      ? `<div class="nx-row"><span class="nx-b b-${n.branch}">${M.ICON[n.branch]} ${idx.tag(n.parentId)}</span>
          <select id="f-branch" aria-label="Which result of ${idx.tag(n.parentId)} it follows" title="Change which result of ${idx.tag(n.parentId)} this hypothesis follows">${M.OUTCOMES.map((o) => `<option value="${o}"${o === n.branch ? ' selected' : ''}>if ${o}</option>`).join('')}</select>
          <span class="hint">main parent: places it in the tree</span></div>`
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
    const inCal = h.getView() === 'calendar';
    const full = !RT.mode.simple;   // Simple: the hypothesis, its status and outcome, and what follows from it
    const only = (html) => (full ? html : '');

    return `<div class="panel-inner st-${M.visual(n)}">
      <div class="p-head"><span class="p-id">${tag('H')}</span><span class="p-badge">${M.badge(n)}</span></div>
      <nav class="crumbs">${crumbs.join(' ')}</nav>
      ${field('f-hyp', 'hypothesis', 'Hypothesis', '', 'A statement a test can support or refute', n.hypothesis, 2)}
      ${only(confHTML)}

      ${only(`<div class="section"><h3><span class="tag">${tag('T')}</span>Test</h3>
        ${locked ? `<div class="lockbar">🔒 Prediction locked on ${esc(D(t.lockedAt, true))}<span class="spacer"></span><button type="button" data-act="amend">Amend…</button></div>` : ''}
        ${field('f-method', 'test.method', 'Method', 'how you will test it', 'Design, sample, measurements, analysis…', t.method, 2)}
        ${field('f-pred', 'test.prediction', 'Prediction', 'what you expect to observe', 'If the hypothesis is true, we will see…', t.prediction, 2)}
        ${field('f-sup', 'test.supportedIf', 'Counts as supported if', '', 'e.g. difference ≥ 20 %, p < 0.05', t.supportedIf, 1)}
        ${field('f-ref', 'test.refutedIf', 'Counts as refuted if', '', 'e.g. difference < 5 %', t.refutedIf, 1)}
        ${only(`<div class="field"><label for="f-est">Estimate <span class="hint">time, cost, resources</span></label>
          <input type="text" id="f-est" data-bind="test.estimate" value="${esc(t.estimate)}" placeholder="e.g. 2 weeks, €300, the lab's PCR machine"${dis}></div>
        <div class="field"><label>When <span class="hint">planned dates of the test, for the calendar</span></label>
          <div class="date-row"><input type="date" data-bind="test.start" value="${t.start}" aria-label="Planned start">
            <span class="hint">to</span><input type="date" data-bind="test.end" value="${t.end}" aria-label="Planned end">
            <label class="check" title="Show this test as a milestone (◆) in the calendar and the timeline"><input type="checkbox" id="f-milestone"${n.milestone ? ' checked' : ''}> ◆ Milestone</label>
            ${t.start || t.end ? '<button type="button" class="linklike" data-act="dates-clear" title="Take this test off the calendar. The hypothesis stays.">Clear dates</button>' : ''}</div></div>
        ${!locked && !n.outcome ? `<div class="lock-row"><button type="button" data-act="lock">🔒 Lock prediction</button>
          <span class="hint">Freezes the test, prediction and confidence with today's date, before you run it.</span></div>` : ''}
        ${amends}`)}
      </div>`)}

      <div class="section"><h3>Status</h3><div class="chips">
        ${M.STATUSES.map((s) => chip('status', s, M.STATUS_LABEL[s], n.status === s, s)).join('')}
      </div></div>

      <div class="section"><h3>Outcome</h3><div class="chips">
        ${M.OUTCOMES.map((o) => chip('outcome', o, M.ICON[o] + ' ' + M.OUTCOME_LABEL[o], n.outcome === o, o)).join('')}
      </div>
      ${full && n.outcome && !locked ? '<p class="warn">⚠ The prediction was not locked before this outcome was recorded. The research story will say so.</p>' : ''}
      ${n.outcome && n.concludedAt ? `<p class="hint">Outcome recorded ${esc(D(n.concludedAt, true))}</p>` : ''}
      </div>

      ${only(`<div class="section"><h3><span class="tag">${tag('C')}</span>Conclusion</h3>
        <textarea id="f-concl" data-bind="conclusion" rows="3" placeholder="What did you learn? What does it mean for the research question?">${esc(n.conclusion)}</textarea>
        <div class="cbox-row">${n.conclusionBox
          ? `<button type="button" data-act="cbox-off">Remove the box from the tree</button><span class="hint">The tree shows this conclusion as a box between ${tag('H')} and its follow-ups.</span>`
          : `<button type="button" data-act="cbox-on">+ Show as a box in the tree</button><span class="hint">Between ${tag('H')} and its follow-ups, so they read as coming from this conclusion.</span>`}</div></div>

      ${only(`<div class="section ev-section"><h3>Evidence</h3>
        ${n.evidence.map((e, i) => evidenceRow(e, i)).join('')}
        <div class="ev-actions"><button type="button" data-act="ev-add">+ Add a link or file</button>
          <button type="button" data-act="ev-plot">+ Add a plot</button></div>
        <p class="hint ev-drop">Plots (PNG, JPG, SVG) are kept inside the project file. You can also drop or paste an image here.</p></div>

      <div class="section"><h3>Notes</h3>
        <textarea id="f-notes" data-bind="notes" rows="2" placeholder="Problems, ideas, people to ask…">${esc(n.notes)}</textarea></div>

      ${commentsHTML(n.comments)}`)}

      <div class="section"><h3>Follows from</h3>${main}${links}
        ${linkAdd ? `<p class="hint">When another result also leads to this hypothesis, add it here. It is drawn as a dashed line.</p>${linkAdd}` : ''}</div>`)}

      ${only(reqHTML(plan, n, idx))}

      <div class="section"><h3>Next hypotheses</h3>${next}${finalOffer(plan, n, kids.length + linkedKids.length)}</div>

      <div class="section clip-row"><button type="button" data-act="clip-copy" title="Copy ${tag('H')} and everything below it (⌘C)">Copy</button>
        ${inCal ? '' : `<button type="button" data-act="clip-cut" title="Cut ${tag('H')} and everything below it, to paste it elsewhere (⌘X)">Cut</button>`}
        <button type="button" data-act="clip-paste" title="Paste what you copied as a follow-up of ${tag('H')} (⌘V)">Paste here…</button>
        <span class="hint">⌘C ⌘X ⌘V on a selected card</span></div>

      <div class="section">${inCal
        ? `${M.span(n) ? `<button type="button" data-act="dates-clear">Remove ${tag('H')} from the calendar</button> ` : ''}<p class="hint">The calendar only changes dates. ${tag('H')} can be deleted in the <a href="#" class="linklike" data-act="show-tree">Tree</a>.</p>`
        : `<button type="button" class="danger-btn" data-act="delete">Delete ${tag('H')}${desc ? ` and its ${desc} follow-up${desc > 1 ? 's' : ''}` : ''}</button>`}</div>
    </div>`;
  }

  /* On a hypothesis at the end of a branch: end the pathway with a final conclusion instead. */
  function finalOffer(plan, n, follow) {
    if (follow) return '';
    const why = M.whyNotFinal(plan, n.id);
    return `<div class="fin-row"><button type="button" data-act="final-on"${why ? ` disabled title="Not possible: ${esc(why)}"` : ''}>${M.FINAL_ICON} Make it a final conclusion</button>
      <span class="hint">${why ? `Not possible: ${esc(why)}.` : 'If this pathway ends here with an answer to the research question. It needs no test and has no follow-ups; you can turn it back.'}</span></div>`;
  }

  /* ---------- a final conclusion: the end of a pathway ---------- */
  function finalHTML(plan, n) {
    const idx = M.index(plan), tag = idx.tag(n.id, 'C'), rq = M.rqOf(plan, n), ps = M.pathState(plan, n);
    const short = (s, k) => (s.length > k ? s.slice(0, k) + '…' : s);
    const crumbs = [];
    for (let c = n; c.parentId; c = plan.nodes[c.parentId]) {
      const p = plan.nodes[c.parentId];
      crumbs.unshift(`<a href="#" data-act="goto" data-id="${p.id}">${idx.tag(p.id)}</a><span class="cr-b b-${c.branch}" title="if ${c.branch}">${M.ICON[c.branch]}</span>›`);
    }
    crumbs.unshift(`<a href="#" data-act="goto" data-id="${rq}">${M.rqLabel(plan, rq)}</a>›`);
    crumbs.push(`<span>${tag}</span>`);
    const where = ps === 'path' ? 'The results lead here: this is an answer the project has reached.'
      : ps === 'pending' ? 'Reached if the results on the way lead here.' : 'The results went another way: this pathway was not taken.';
    const full = !RT.mode.simple;
    const main = n.parentId
      ? `<div class="nx-row"><span class="nx-b b-${n.branch}">${M.ICON[n.branch]} ${idx.tag(n.parentId)}</span>
          <select id="f-branch" aria-label="Which result of ${idx.tag(n.parentId)} it follows">${M.OUTCOMES.map((o) => `<option value="${o}"${o === n.branch ? ' selected' : ''}>if ${o}</option>`).join('')}</select>
          <span class="hint">main parent</span></div>`
      : `<div class="nx-row"><span class="hint">Follows from the research question directly.</span></div>`;
    const links = n.links.map((l, i) => `<div class="nx-row"><span class="nx-b b-${l.branch}">${M.ICON[l.branch]} ${idx.tag(l.from)} ${l.branch}</span>
      <a href="#" class="linklike" data-act="goto" data-id="${l.from}">show</a><span class="spacer"></span>
      <button type="button" data-act="link-del" data-i="${i}">Remove</button></div>`).join('');
    const reach = M.reachable(plan, n.id);
    const eligible = idx.order.filter((id) => id !== n.id && !reach.has(id) && !plan.nodes[id].final);
    const linkAdd = eligible.length ? `<div class="link-add">
      <select id="f-link-from" aria-label="Hypothesis">${eligible.map((id) => `<option value="${id}">${idx.tag(id)} — ${esc(short(plan.nodes[id].hypothesis || '(not written)', 40))}</option>`).join('')}</select>
      <select id="f-link-branch" aria-label="Outcome">${M.OUTCOMES.map((o) => `<option value="${o}">if ${o}</option>`).join('')}</select>
      <button type="button" data-act="link-add">Add</button></div>` : '';
    const inCal = h.getView() === 'calendar';
    return `<div class="panel-inner fin-panel fs-${ps}">
      <div class="p-head"><span class="p-id">${tag}</span><span class="p-badge">${M.FINAL_ICON} Final conclusion · ${M.FINAL_LABEL[ps]}</span></div>
      <nav class="crumbs">${crumbs.join(' ')}</nav>
      <div class="field"><label for="f-concl">Conclusion <span class="hint">the answer this pathway gives to ${M.rqLabel(plan, rq)}</span></label>
        <textarea id="f-concl" data-bind="conclusion" rows="4" placeholder="What the research question's answer is, if the results lead here">${esc(n.conclusion)}</textarea></div>
      <p class="hint">${where} A final conclusion ends its pathway: it has no test and no follow-ups. The recap lists it once it is reached.</p>
      <div class="section fin-row"><button type="button" data-act="final-off">Turn back into a hypothesis</button>
        <span class="hint">Its hypothesis${n.hypothesis.trim() ? ` (“${esc(short(n.hypothesis.trim(), 60))}”)` : ''}, test and result were kept.</span></div>
      ${full ? `<div class="section"><h3>Follows from</h3>${main}${links}
        ${linkAdd ? `<p class="hint">When another result also leads to this conclusion, add it here. It is drawn as a dashed line.</p>${linkAdd}` : ''}</div>
      <div class="section"><h3>Notes</h3>
        <textarea id="f-notes" data-bind="notes" rows="2" placeholder="Caveats, what would change it…">${esc(n.notes)}</textarea></div>
      ${commentsHTML(n.comments)}` : ''}
      <div class="section clip-row"><button type="button" data-act="clip-copy" title="Copy ${tag} (⌘C)">Copy</button>
        ${inCal ? '' : `<button type="button" data-act="clip-cut" title="Cut ${tag}, to paste it elsewhere (⌘X)">Cut</button>`}</div>
      <div class="section">${inCal ? '' : `<button type="button" class="danger-btn" data-act="delete">Delete ${tag}</button>`}</div>
    </div>`;
  }

  /* ---------- events ---------- */
  function current() {
    const plan = h.getPlan(), sel = h.getSelection();
    const n = sel ? plan.nodes[sel] || null : null;
    return { plan, n, ev: !n && sel ? M.eventOf(plan, sel) : null };
  }

  function onChange(e) {
    const { plan, n, ev } = current(), id = e.target.id;
    if (id === 'f-branch' && n) { if (M.setBranch(plan, n.id, e.target.value)) { h.change(); render(); } return; }
    if (id === 'f-milestone' && n) { n.milestone = e.target.checked; h.change(); render(); return; }
    if ((id === 'f-ev-done' || id === 'f-ev-ms') && ev) { ev[id === 'f-ev-done' ? 'done' : 'milestone'] = e.target.checked; h.change(); render(); return; }
    if (id === 'f-req-target') {
      const need = host.querySelector('#f-req-need');
      if (need) { need.disabled = !plan.nodes[e.target.value]; if (need.disabled) need.value = 'done'; }
      return;
    }
    if (e.target.type === 'date') { h.change(); return; }
    if (e.target.dataset.qStudy) {
      if (M.setStudy(plan, e.target.dataset.qStudy, e.target.value || null)) { h.change(); render(); }
      return;
    }
    if (id === 'f-ev-about' && ev) {
      ev.about = e.target.value || null;
      RT.calendar.reveal(ev.about);
      h.change(); render();
      return;
    }
    if (id !== 'f-rq') return;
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
    if (b && b.startsWith('s:')) {
      const s = M.study(plan, b.slice(2));
      if (s) { s.title = t.value; h.change({ typing: true }); }
      return;
    }
    if (b) {
      const [head, key] = b.split('.');
      const ev = !n ? M.eventOf(plan, h.getSelection()) : null;
      const obj = head === 'plan' ? plan : head === 'test' ? n && n.test : head === 'ev' ? ev : n;
      const k = head === 'plan' || head === 'test' || head === 'ev' ? key : head;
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
    if (act === 'dates-clear') { h.unschedule(h.getSelection()); return; }
    if (act === 'show-tree') { h.showInTree(h.getSelection()); return; }
    if (act === 'goto-comments') { h.select(a.dataset.id, true); focusComments(); return; }
    if (act === 'add-root') { h.addHypothesis(null, null, a.dataset.rq || null); return; }
    if (act === 'add-q') { h.addQuestion(a.dataset.s || null); return; }
    if (act === 'add-study') { h.addStudy(a.dataset.kind); return; }
    if (act === 's-kind' || act === 's-move') {
      const s = M.study(plan, a.dataset.s);
      if (!s || (act === 's-kind' ? s.kind === v : !M.moveStudy(plan, s.id, +v))) return;
      if (act === 's-kind') s.kind = v;
      h.change(); render();
      return;
    }
    if (act === 's-del') {   // its questions stay: nothing to confirm, and ⌘Z brings it back
      const label = M.studyLabel(plan, a.dataset.s);
      if (!M.removeStudy(plan, a.dataset.s)) return;
      h.select(null); h.change(); render();
      h.toast(`${label} removed; its research questions stay. ⌘Z to undo.`);
      return;
    }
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
    const ev = !n ? M.eventOf(plan, h.getSelection()) : null;
    const ho = n || ev;
    if (act === 'req-add' && ho) {
      const target = host.querySelector('#f-req-target').value, needSel = host.querySelector('#f-req-need');
      const need = plan.nodes[target] ? needSel.value : 'done';
      if (!M.addRequirement(plan, ho.id, target, need)) { h.toast('That would make a circle, or it is already required.'); return; }
      h.change(); render(); return;
    }
    if (act === 'req-del' && ho) { ho.requires.splice(+a.dataset.i, 1); h.change(); render(); return; }
    if (ev) {
      if (act === 'ev-kind') { ev.kind = v; h.change(); render(); }
      if (act === 'ev-delete') {
        const ok = await RT.ui.confirm(`Delete “${ev.title || M.EVENT_LABEL[ev.kind]}”? You can undo this with ⌘Z.`, { title: 'Delete an event', okLabel: 'Delete', danger: true });
        if (ok) { M.removeEvent(plan, ev.id); h.select(null); h.change(); }
      }
      return;
    }
    if (act === 'clip-copy-rq') { h.clip('copy', a.dataset.rq); return; }
    if (!n) return;
    if (act === 'clip-copy' || act === 'clip-cut') { h.clip(act === 'clip-copy' ? 'copy' : 'cut', n.id); return; }
    if (act === 'clip-paste') { h.paste(a); return; }
    if (act === 'ev-plot') { pickPlots(n); return; }
    if (act === 'ev-view') {
      const e2 = n.evidence[+a.dataset.i], src = e2 && (e2.image ? M.asset(e2.image) : e2.url.trim());
      if (src) RT.ui.lightbox(src, e2.label);
      return;
    }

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
      case 'ev-add': n.evidence.push({ label: '', url: '', image: null }); break;
      case 'ev-del': n.evidence.splice(+a.dataset.i, 1); break;
      case 'link-add': {
        const from = host.querySelector('#f-link-from').value, br = host.querySelector('#f-link-branch').value;
        if (!M.addLink(plan, n, from, br)) { h.toast('That link already exists.'); return; }
        break;
      }
      case 'link-del': n.links.splice(+a.dataset.i, 1); break;
      case 'add-child': h.addHypothesis(n.id, a.dataset.b); return;
      case 'final-on': case 'final-off': h.setFinal(n.id, act === 'final-on'); return;
      case 'delete': {
        if (h.getView() === 'calendar') return;   // hypotheses are deleted in the tree only
        const L = M.index(plan).tag(n.id, n.final ? 'C' : 'H');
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
