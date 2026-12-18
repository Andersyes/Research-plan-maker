/* Research Tree — the calendar: when each hypothesis is tested, the milestones
 * and the plan's other events (tasks, writing, talks…), as a month grid or as
 * a timeline with the links between them and a line for today, so you can
 * see where you are in the plan. Dates are days (YYYY-MM-DD), worked out in
 * UTC so no time zone moves a day. */
(function (RT) {
  'use strict';

  const M = RT.model;
  const esc = (s) => RT.util.esc(s);
  const DAY = 86400000, ROW = 30, HEAD = 46, LABEL_W = 290;
  /* The timeline's rows stretch to fill the height on screen (never below ROW); the bars, diamonds and text grow
     with them, up to BAR_MAX. */
  const BAR_MAX = 30;
  const SCALES = { day: { px: 30, label: 'Days', pad: 10 }, week: { px: 10, label: 'Weeks', pad: 21 }, month: { px: 3.2, label: 'Months', pad: 45 } };
  const PREF = 'research-tree:calendar';
  const prefs = (() => { try { return Object.assign({ view: 'timeline', scale: 'week' }, JSON.parse(localStorage.getItem(PREF) || '{}')); } catch (e) { return { view: 'timeline', scale: 'week' }; } })();
  const savePrefs = () => { try { localStorage.setItem(PREF, JSON.stringify(prefs)); } catch (e) { /* this session only */ } };

  /* ---------- whose planning is shown ----------
   * Each item belongs to a research question, to a study or paper (its own events), or to the whole project. The ids
   * hidden are a setting of this computer, kept for each project (by its creation date), not saved in the file. */
  const HIDDEN_KEY = 'research-tree:calendar-hidden', PROJECT = 'project';
  const allHidden = (() => { try { const o = JSON.parse(localStorage.getItem(HIDDEN_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } })();
  const owner = (x) => x.rq || x.about || PROJECT;
  /* every id that can be hidden: the questions, the studies that have events of their own, the whole project's events */
  function owners(plan) {
    const about = new Set(plan.events.map((e) => M.aboutOf(plan, e) || PROJECT));
    return plan.studies.filter((s) => about.has(s.id)).map((s) => s.id).concat(plan.questions.map((q) => q.id), about.has(PROJECT) ? [PROJECT] : []);
  }
  const hiddenIn = (plan) => new Set(allHidden[plan.createdAt] || []);
  function setHidden(plan, set) {
    const known = new Set([PROJECT, ...plan.questions.map((q) => q.id), ...plan.studies.map((s) => s.id)]);
    const ids = [...set].filter((id) => known.has(id));
    delete allHidden[plan.createdAt];
    if (ids.length) allHidden[plan.createdAt] = ids;
    for (const k of Object.keys(allHidden).slice(0, -60)) delete allHidden[k];   // the latest projects are enough
    try { localStorage.setItem(HIDDEN_KEY, JSON.stringify(allHidden)); } catch (e) { /* this session only */ }
  }
  /* Shows the planning of a question, a study or (null) the project again, when it was hidden. */
  function reveal(id) {
    const plan = h.getPlan(), set = hiddenIn(plan);
    if (set.delete(id || PROJECT)) setHidden(plan, set);
  }
  /* "Paper 1, RQ3": what is shown when something is hidden, else ''. A study shown whole stands for its questions. */
  function shownText(plan) {
    const hid = hiddenIn(plan), all = owners(plan);
    if (!all.some((id) => hid.has(id))) return '';
    const on = new Set(all.filter((id) => !hid.has(id))), out = [];
    for (const s of plan.studies) {
      const ids = [s.id, ...M.questionsOf(plan, s.id).map((q) => q.id)].filter((id) => all.includes(id));
      if (ids.length && ids.every((id) => on.has(id))) { out.push(M.studyLabel(plan, s.id)); ids.forEach((id) => on.delete(id)); }
      else if (on.delete(s.id)) out.push(M.studyLabel(plan, s.id) + ' events');
      for (const q of M.questionsOf(plan, s.id)) if (on.delete(q.id)) out.push(M.rqLabel(plan, q.id));
    }
    for (const q of plan.questions) if (on.has(q.id)) out.push(M.rqLabel(plan, q.id));
    if (on.has(PROJECT)) out.push('project events');
    return out.join(', ') || 'nothing';
  }

  const pad2 = (v) => String(v).padStart(2, '0');
  const toDay = (d) => d.toISOString().slice(0, 10);
  const fromDay = (s) => new Date(s + 'T00:00:00Z');
  const addDays = (s, k) => toDay(new Date(fromDay(s).getTime() + k * DAY));
  const diff = (a, b) => Math.round((fromDay(b) - fromDay(a)) / DAY);
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
  const fmt = (s, o) => fromDay(s).toLocaleDateString(undefined, Object.assign({ timeZone: 'UTC' }, o));
  const min = (a, b) => (a < b ? a : b), max = (a, b) => (a > b ? a : b);
  const firstOfMonth = (s) => s.slice(0, 8) + '01';
  const nextMonth = (s, k) => { const d = fromDay(firstOfMonth(s)); return toDay(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + (k == null ? 1 : k), 1))); };

  /* ---------- the colour of each kind of event ----------
   * The user's own choice, kept in this browser for every plan (it is a taste, not part of the plan), else the
   * theme's. A chosen colour is the same in light and dark. The exports use the chosen colour, else the light one. */
  const COLORS_KEY = 'research-tree:event-colors';
  const KIND_LIGHT = { task: '#4a6fa5', writing: '#8a5a9e', presentation: '#c06a2b', meeting: '#2f8f8f', deadline: '#b03a5b', other: '#6b7280' };
  const PRESETS = [
    { label: 'Default', colors: null },
    { label: 'Colour-blind safe', colors: { task: '#0072b2', writing: '#cc79a7', presentation: '#e69f00', meeting: '#009e73', deadline: '#d55e00', other: '#7f7f7f' } },
    { label: 'Bright', colors: { task: '#2563eb', writing: '#9333ea', presentation: '#f97316', meeting: '#0d9488', deadline: '#e11d48', other: '#64748b' } },
    { label: 'Soft', colors: { task: '#7c9cc4', writing: '#a98bbf', presentation: '#d49a6a', meeting: '#6fb3a8', deadline: '#c97b8e', other: '#9a9ea6' } },
  ];
  const HEX = /^#[0-9a-f]{6}$/i;
  const custom = (() => {
    try {
      const o = JSON.parse(localStorage.getItem(COLORS_KEY) || '{}'), out = {};
      for (const k of Object.keys(KIND_LIGHT)) if (HEX.test(o[k] || '')) out[k] = o[k].toLowerCase();
      return out;
    } catch (e) { return {}; }
  })();
  const saveColors = () => { try { localStorage.setItem(COLORS_KEY, JSON.stringify(custom)); } catch (e) { /* this session only */ } };
  /* text that reads on a filled bar of colour c: white, or ink on a light colour */
  function onColor(c) {
    const n = parseInt(c.slice(1), 16), lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const L = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
    return (1.05 / (L + 0.05)) >= 3 ? '#ffffff' : '#1f2328';
  }
  /* a kind's colour for the exports (light) */
  const kindColor = (k) => { const t = RT.theme.kinds() || KIND_LIGHT; return custom[k] || t[k] || t.other; };
  function applyColors() {
    const st = document.documentElement.style;
    for (const k of Object.keys(KIND_LIGHT)) {
      if (custom[k]) { st.setProperty('--k-' + k, custom[k]); st.setProperty('--k-' + k + '-on', onColor(custom[k])); }
      else { st.removeProperty('--k-' + k); st.removeProperty('--k-' + k + '-on'); }
    }
    const b = document.getElementById('calColors');
    if (b) b.querySelector('.kc-dots').innerHTML = Object.keys(KIND_LIGHT).map((k) => `<i style="background:var(--k-${k})"></i>`).join('');
  }
  applyColors();

  /* The colours, edited in a small window by the Colours button: a picker per kind, presets, reset. */
  function openColors(anchor) {
    const d = document.createElement('dialog');
    d.className = 'popmenu kc-pop';
    const cur = (k) => custom[k] || getComputedStyle(document.documentElement).getPropertyValue('--k-' + k).trim() || KIND_LIGHT[k];
    const fill = () => {
      d.innerHTML = `<div class="pm-title">Colour of each kind of event. Yours, kept in this browser for every project; the exports use them too.</div>
        ${M.EVENT_KINDS.map((k) => `<div class="kc-row"><label><input type="color" data-k="${k}" value="${cur(k)}"> <span>${M.EVENT_LABEL[k]}</span></label>
          <span class="kc-sample" style="--c:var(--k-${k});--on:var(--k-${k}-on, #fff)"><span class="kc-a">planned</span><span class="kc-b">done</span></span>
          ${custom[k] ? `<button type="button" class="linklike" data-reset="${k}" title="Back to the default colour">Default</button>` : '<span class="kc-def">default</span>'}</div>`).join('')}
        <div class="kc-presets"><span class="hint">Sets:</span>${PRESETS.map((p, i) => `<button type="button" data-preset="${i}">${p.label}</button>`).join('')}</div>
        <div class="kc-foot"><button type="button" class="primary" data-close>Done</button></div>`;
    };
    const commit = () => { saveColors(); applyColors(); };
    fill();
    d.addEventListener('input', (e) => {
      const k = e.target.dataset && e.target.dataset.k;
      if (!k || !HEX.test(e.target.value)) return;
      custom[k] = e.target.value.toLowerCase(); commit();
    });
    d.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.k) fill(); });   // the picker closed: show "Default"
    d.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b && b.dataset.reset) { delete custom[b.dataset.reset]; commit(); fill(); }
      else if (b && b.dataset.preset) {
        const p = PRESETS[+b.dataset.preset].colors;
        for (const k of Object.keys(KIND_LIGHT)) { if (p) custom[k] = p[k]; else delete custom[k]; }
        commit(); fill();
      } else if ((b && b.hasAttribute('data-close')) || e.target === d) d.close();
    });
    d.addEventListener('close', () => d.remove());
    document.body.appendChild(d);
    d.showModal();
    const r = anchor.getBoundingClientRect(), w = d.offsetWidth;
    d.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + 'px';
    d.style.top = r.bottom + 6 + 'px';
  }

  const state = { month: firstOfMonth(today()), scrollToToday: true, tl: null };
  const el = {};
  let h = null;

  /* What to show, in a small window by the Show button: a box per study or paper, question, and for the project's events. */
  function openShow(anchor) {
    const d = document.createElement('dialog');
    d.className = 'popmenu kc-pop cs-pop';
    const plan = h.getPlan(), hid = hiddenIn(plan), all = owners(plan);
    const count = {};
    for (const x of items(plan, M.index(plan))) if (x.span) count[owner(x)] = (count[owner(x)] || 0) + 1;
    const idsOf = (r) => (r.kind === 'study' ? [r.id, ...M.questionsOf(plan, r.id).map((q) => q.id)] : [r.id]).filter((id) => all.includes(id));
    const rows = M.outline(plan).flatMap((r) => (r.kind === 'study' && all.includes(r.id) && M.questionsOf(plan, r.id).length
      ? [r, { id: r.id, own: true, label: 'Its own events', text: '', sub: true }] : [r]));
    if (all.includes(PROJECT)) rows.push({ id: PROJECT, label: 'Events of the whole project', text: '' });
    const fill = () => {
      d.innerHTML = `<div class="pm-title">The planning to show, in the month, the timeline and their exports. Kept on this computer, not in the file.</div>
        ${rows.map((r, i) => {
          const ids = r.own ? [r.id] : idsOf(r), k = ids.reduce((s, id) => s + (count[id] || 0), 0);
          return `<div class="cs-row${r.sub ? ' sub' : ''}${r.kind === 'study' ? ' st' : ''}"><label title="${esc(r.label + (r.text ? ' — ' + r.text : ''))}"><input type="checkbox" data-i="${i}"${ids.length && ids.every((id) => !hid.has(id)) ? ' checked' : ''}${ids.length ? '' : ' disabled'}>
            <span class="cs-t">${r.own || r.id === PROJECT ? esc(r.label) : `<b>${esc(r.label)}</b> ${esc(r.text)}`}</span></label><span class="hint">${k || ''}</span>
            ${ids.length ? `<button type="button" class="linklike" data-only="${i}" title="Show this and hide the rest">Only</button>` : '<span class="cs-gap"></span>'}</div>`;
        }).join('')}
        <div class="kc-foot"><button type="button" data-all>Show all</button><span class="spacer"></span><button type="button" class="primary" data-close>Done</button></div>`;
      d.querySelectorAll('input[data-i]').forEach((c) => {   // partly shown
        const r = rows[+c.dataset.i], ids = r.own ? [r.id] : idsOf(r), on = ids.filter((id) => !hid.has(id)).length;
        c.indeterminate = on > 0 && on < ids.length;
      });
    };
    const apply = () => { setHidden(plan, hid); fill(); render(); };
    const rowIds = (i) => (rows[i].own ? [rows[i].id] : idsOf(rows[i]));
    fill();
    d.addEventListener('change', (e) => {
      if (!e.target.dataset.i) return;
      const i = e.target.dataset.i;
      for (const id of rowIds(+i)) { if (e.target.checked) hid.delete(id); else hid.add(id); }
      apply();
      const again = d.querySelector(`input[data-i="${i}"]`);
      if (again) again.focus();
    });
    d.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b && b.dataset.only) {
        const keep = rowIds(+b.dataset.only);
        hid.clear(); all.filter((id) => !keep.includes(id)).forEach((id) => hid.add(id));
        apply();
      } else if (b && b.hasAttribute('data-all')) { hid.clear(); apply(); }
      else if ((b && b.hasAttribute('data-close')) || e.target === d) d.close();
    });
    d.addEventListener('close', () => d.remove());
    document.body.appendChild(d);
    d.showModal();
    const r = anchor.getBoundingClientRect(), w = d.offsetWidth;
    d.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + 'px';
    d.style.top = r.bottom + 6 + 'px';
  }

  function init(handlers) {
    h = handlers;
    for (const id of ['calBody', 'calTitle', 'calScale', 'calUndated', 'calMonth', 'calTimeline']) el[id] = document.getElementById(id);
    el.calMonth.onclick = () => { prefs.view = 'month'; savePrefs(); render(); };
    el.calTimeline.onclick = () => { prefs.view = 'timeline'; state.scrollToToday = true; savePrefs(); render(); };
    document.getElementById('calPrev').onclick = () => step(-1);
    document.getElementById('calNext').onclick = () => step(1);
    document.getElementById('calToday').onclick = () => { state.month = firstOfMonth(today()); state.scrollToToday = true; render(); };
    document.getElementById('calAdd').onclick = () => addEvent();
    const cb = document.getElementById('calColors');
    cb.onclick = () => openColors(cb);
    el.show = document.getElementById('calShow');
    el.show.onclick = () => openShow(el.show);
    applyColors();
    el.calBody.addEventListener('click', onClick);
    el.calBody.addEventListener('dblclick', onDblClick);
    el.calBody.addEventListener('pointerdown', onPointerDown);
    el.calUndated.addEventListener('click', onClick);
    // the timeline's rows follow the height: redraw when it changes (the window, the panel)
    let lastH = 0, queued = false;
    new ResizeObserver(() => {
      const hh = el.calBody.clientHeight;
      if (!hh || hh === lastH || queued) return;
      lastH = hh;
      if (prefs.view === 'month' || !el.calBody.classList.contains('timeline')) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; if (!el.calBody.querySelector('.dragging')) render(); });
    }).observe(el.calBody);
  }

  /* The thickness of a horizontal scrollbar here (0 with overlay scrollbars). */
  let sbH = null;
  function scrollbarH() {
    if (sbH == null) {
      const d = document.createElement('div');
      d.style.cssText = 'position:absolute;top:-999px;width:100px;height:100px;overflow:scroll';
      document.body.appendChild(d); sbH = d.offsetHeight - d.clientHeight; d.remove();
    }
    return sbH;
  }

  function step(dir) {
    if (prefs.view === 'month') { state.month = nextMonth(state.month, dir); render(); return; }
    const sc = el.calBody.querySelector('.tl-scroll');
    if (sc) sc.scrollBy({ left: dir * (sc.clientWidth - LABEL_W) * 0.7, behavior: 'smooth' });
  }

  /* Everything that can be on the calendar, hypotheses in tree order first. */
  function items(plan, idx) {
    const out = [];
    for (const id of idx.order) {
      const n = plan.nodes[id];
      if (n.final) continue;   // a final conclusion has no test to schedule
      out.push({ id, kind: 'hyp', tag: idx.tag(id), title: n.hypothesis.trim() || '(hypothesis not written)', span: M.span(n), milestone: n.milestone,
        color: M.visual(n), done: !!n.outcome || n.status === 'abandoned', rq: idx.rq[id], depth: idx.depth[id], requires: n.requires, node: n });
    }
    const evs = plan.events.slice().sort((a, b) => ((M.span(a) || ['9'])[0] < (M.span(b) || ['9'])[0] ? -1 : 1));
    for (const e of evs) {
      out.push({ id: e.id, kind: 'ev', tag: M.EVENT_LABEL[e.kind], title: e.title.trim() || M.EVENT_LABEL[e.kind], span: M.span(e), milestone: e.milestone,
        color: 'k-' + e.kind, done: e.done, about: M.aboutOf(plan, e), requires: e.requires, ev: e });
    }
    const t = today();
    for (const it of out) it.late = !it.done && it.span && it.span[1] < t;
    return out;
  }

  /* The items whose planning is shown. */
  function shown(plan, idx) {
    const hid = hiddenIn(plan);
    return items(plan, idx).filter((x) => !hid.has(owner(x)));
  }

  /* The timeline's rows, also for the export: each study or paper with its own events, then its questions, each with its
   * hypotheses and its events; the questions in no study; the whole project's events. Headings: {group, level, text, id}. */
  function rowsOf(plan, list) {
    const hid = hiddenIn(plan), rows = [], multi = plan.studies.length > 0 || plan.questions.length > 1;
    const evs = (id) => list.filter((x) => x.kind === 'ev' && x.about === id);
    const head = (o) => rows.push(Object.assign({ group: true, span: null }, o));
    const name = (label, text) => label + (text.trim() ? ' · ' + text.trim() : '');
    const addQ = (q, sub) => {
      if (hid.has(q.id)) return;
      head({ level: 'question', text: name(M.rqLabel(plan, q.id), q.text), id: q.id, about: q.id, sub, multi });
      rows.push(...list.filter((x) => x.kind === 'hyp' && x.rq === q.id), ...evs(q.id));
    };
    for (const s of plan.studies) {
      const qs = M.questionsOf(plan, s.id), own = hid.has(s.id) ? [] : evs(s.id);
      if (!own.length && (qs.length ? qs.every((q) => hid.has(q.id)) : hid.has(s.id))) continue;
      head({ level: 'study', text: name(M.studyLabel(plan, s.id), s.title), id: s.id, about: s.id, multi });
      rows.push(...own);
      qs.forEach((q) => addQ(q, true));
    }
    M.questionsOf(plan, null).forEach((q) => addQ(q, false));
    if (!hid.has(PROJECT)) {
      head({ level: 'project', text: multi ? 'Whole project · events' : 'Events', id: null, about: null, multi });
      rows.push(...evs(null));
    }
    return rows;
  }

  function render() {
    const plan = h.getPlan(), idx = M.index(plan), list = shown(plan, idx);
    const only = shownText(plan);
    el.show.hidden = plan.studies.length === 0 && plan.questions.length < 2 && !only;   // one question: nothing to choose
    el.show.classList.toggle('on', !!only);
    el.show.querySelector('.cs-n').textContent = only ? '· ' + only : '· all';
    el.show.title = only ? `Shown: ${only}. The rest of the planning is hidden: click to choose` : 'Choose the studies, papers and research questions whose planning is shown';
    const tl = prefs.view !== 'month';
    el.calMonth.classList.toggle('on', !tl); el.calTimeline.classList.toggle('on', tl);
    el.calScale.hidden = !tl;
    el.calScale.innerHTML = Object.entries(SCALES).map(([k, s]) => `<button type="button" data-scale="${k}" class="${prefs.scale === k ? 'on' : ''}">${s.label}</button>`).join('');
    el.calScale.onclick = (e) => { const b = e.target.closest('[data-scale]'); if (b) { prefs.scale = b.dataset.scale; state.scrollToToday = true; savePrefs(); render(); } };
    if (tl) timeline(plan, idx, list); else month(list);
    const undated = list.filter((x) => !x.span);
    el.calUndated.innerHTML = undated.length && !tl
      ? `<span class="hint">Not on the calendar yet:</span> ${undated.map((x) => `<button type="button" class="cal-chip" data-sel="${x.id}" style="--c:var(--${x.color})">${esc(x.kind === 'hyp' ? x.tag : x.title)}</button>`).join(' ')}
         <span class="hint">— select one and give it dates in the panel, or click its row in the timeline.</span>`
      : '';
  }

  const barLabel = (x) => `${x.milestone ? '◆ ' : ''}${x.kind === 'hyp' ? `<b>${esc(x.tag)}</b> ` : ''}${esc(x.title)}`;
  const barTitle = (x) => `${x.kind === 'hyp' ? x.tag + ' — ' : x.tag + ': '}${x.title}${x.span ? `\n${fmt(x.span[0], { day: 'numeric', month: 'short', year: 'numeric' })}${x.span[1] !== x.span[0] ? ' → ' + fmt(x.span[1], { day: 'numeric', month: 'short', year: 'numeric' }) : ''}` : ''}${x.done ? '\nDone' : x.late ? '\nLate: past its end date and not done' : ''}`;
  const barCls = (x, sel) => `${x.kind} c-${x.color} ${x.done ? 'done' : ''} ${x.late ? 'late' : ''} ${x.milestone ? 'ms' : ''} ${sel === x.id ? 'sel' : ''}`;

  /* ---------- month: one row per week, items as bars across their days ---------- */
  function month(list) {
    const m0 = state.month, mNext = nextMonth(m0), t = today(), sel = h.getSelection();
    el.calTitle.textContent = fmt(m0, { month: 'long', year: 'numeric' });
    const lead = (fromDay(m0).getUTCDay() + 6) % 7; // weeks start on Monday
    const weeks = [];
    for (let w = addDays(m0, -lead); w < mNext; w = addDays(w, 7)) weeks.push(w);
    const dated = list.filter((x) => x.span);
    const names = [0, 1, 2, 3, 4, 5, 6].map((k) => fmt(addDays('2024-01-01', k), { weekday: 'short' })); // a Monday
    const out = [`<div class="mgrid"><div class="mhead">${names.map((n) => `<div>${esc(n)}</div>`).join('')}</div>`];
    for (const ws of weeks) {
      const we = addDays(ws, 6);
      const segs = dated.filter((x) => x.span[0] <= we && x.span[1] >= ws)
        .map((x) => ({ x, a: max(x.span[0], ws), b: min(x.span[1], we) }))
        .sort((p, q) => (p.a < q.a ? -1 : p.a > q.a ? 1 : diff(q.a, q.b) - diff(p.a, p.b)));
      const lanes = [];
      for (const s of segs) {
        let l = lanes.findIndex((end) => end < s.a);
        if (l < 0) { l = lanes.length; lanes.push(''); }
        lanes[l] = s.b; s.lane = l;
      }
      const cells = [0, 1, 2, 3, 4, 5, 6].map((k) => {
        const d = addDays(ws, k);
        return `<div class="mday${d.slice(0, 7) !== m0.slice(0, 7) ? ' out' : ''}${d === t ? ' today' : ''}${k > 4 ? ' we' : ''}" style="grid-column:${k + 1};grid-row:1 / -1" data-day="${d}"><span class="mnum">${Number(d.slice(8))}</span></div>`;
      }).join('');
      const bars = segs.map((s) => `<button type="button" class="mbar ${barCls(s.x, sel)}${s.a > s.x.span[0] ? ' cont-l' : ''}${s.b < s.x.span[1] ? ' cont-r' : ''}" data-sel="${s.x.id}"
        style="grid-column:${diff(ws, s.a) + 1} / ${diff(ws, s.b) + 2};grid-row:${s.lane + 2};--c:var(--${s.x.color});--on:var(--${s.x.color}-on, #fff)" title="${esc(barTitle(s.x))}"><span class="mb-t">${barLabel(s.x)}</span></button>`).join('');
      out.push(`<div class="mweek" style="grid-template-rows:24px repeat(${Math.max(lanes.length, 1)}, 22px) minmax(14px, 1fr)">${cells}${bars}</div>`);
    }
    out.push('</div>');
    el.calBody.innerHTML = out.join('');
    el.calBody.className = 'cal-body month';
  }

  const indent = (plan, r) => (r.kind === 'hyp' ? (r.depth - 1) * 12 : 0) + (r.rq && M.question(plan, r.rq).study || (r.about && M.question(plan, r.about) && M.question(plan, r.about).study) ? 10 : 0);

  /* ---------- timeline: one row per item, bars on a scale of days ---------- */
  function timeline(plan, idx, list) {
    const sc = SCALES[prefs.scale] || SCALES.week, px = sc.px, t = today(), sel = h.getSelection();
    const dated = list.filter((x) => x.span);
    let a = dated.reduce((m, x) => min(m, x.span[0]), t), b = dated.reduce((m, x) => max(m, x.span[1]), t);
    a = addDays(a, -sc.pad); b = addDays(b, sc.pad * 2);
    if (prefs.scale === 'month') { a = firstOfMonth(a); b = addDays(nextMonth(b), -1); }
    else a = addDays(a, -((fromDay(a).getUTCDay() + 6) % 7));    // from a Monday
    const days = diff(a, b) + 1, W = Math.round(days * px);
    const X = (d) => diff(a, d) * px;
    el.calTitle.textContent = `${fmt(a, { month: 'short', year: 'numeric' })} – ${fmt(b, { month: 'short', year: 'numeric' })}`;

    const rows = rowsOf(plan, list);
    const avail = el.calBody.clientHeight - HEAD - (LABEL_W + W > el.calBody.clientWidth ? scrollbarH() : 0) - 1;
    const RH = Math.max(ROW, Math.floor(avail / Math.max(1, rows.length)));
    const BH = Math.round(Math.min(BAR_MAX, 18 + (RH - ROW) * 0.4));     // bar height
    const MS = BH - 2, bt = (RH - BH) / 2, mt = (RH - MS) / 2;           // diamond size; tops of bars and diamonds
    const grow = (BH - 18) / (BAR_MAX - 18);                             // 0 → 1
    rows.forEach((r, i) => { r.y = i * RH; });
    const H = rows.length * RH;

    // the scale: months on top; weeks or days below
    const head = [], grid = [];
    for (let m = firstOfMonth(a); m <= b; m = nextMonth(m)) {
      const x0 = Math.max(0, X(m)), x1 = Math.min(W, X(nextMonth(m)));
      head.push(`<div class="tl-m" style="left:${x0}px;width:${x1 - x0}px">${esc(fmt(m, { month: prefs.scale === 'month' ? 'short' : 'long', year: 'numeric' }))}</div>`);
      grid.push(`<div class="tl-line m" style="left:${X(m)}px"></div>`);
    }
    if (prefs.scale === 'day') {
      for (let d = a; d <= b; d = addDays(d, 1)) {
        const dow = fromDay(d).getUTCDay();
        head.push(`<div class="tl-d${dow % 6 === 0 ? ' we' : ''}" style="left:${X(d)}px;width:${px}px">${Number(d.slice(8))}</div>`);
        if (dow % 6 === 0) grid.push(`<div class="tl-we" style="left:${X(d)}px;width:${px}px"></div>`);
      }
    } else if (prefs.scale === 'week') {
      for (let d = a; d <= b; d = addDays(d, 7)) {
        head.push(`<div class="tl-d" style="left:${X(d)}px;width:${7 * px}px">${Number(d.slice(8))}</div>`);
        grid.push(`<div class="tl-line" style="left:${X(d)}px"></div>`);
      }
    }

    // bars
    const byId = new Map(rows.filter((r) => !r.group).map((r) => [r.id, r]));
    const bars = [], labels = [];
    for (const r of rows) {
      if (r.group) {
        labels.push(`<div class="tl-lab grp g-${r.level}${r.sub ? ' sub' : ''}" style="top:${r.y}px" title="${esc(r.text)}"><span class="g-t">${esc(r.text)}</span>
          <button type="button" class="linklike${r.level === 'project' ? '' : ' g-act'}" data-act="add-ev" data-about="${r.about || ''}" title="Add an event${r.multi && r.about ? ' for ' + esc(M.aboutLabel(plan, r.about)) : ''}">+ ${r.level === 'project' ? 'add' : 'event'}</button>${r.multi ? `<button type="button" class="linklike g-act" data-hide="${r.id || PROJECT}" title="Hide from the calendar; Show, at the top, brings it back">Hide</button>` : ''}</div>`);
        bars.push(`<div class="tl-row grp g-${r.level}" style="top:${r.y}px"></div>`);
        continue;
      }
      labels.push(`<button type="button" class="tl-lab ${r.kind}${r.span ? ' dated' : ''}${sel === r.id ? ' sel' : ''}" style="top:${r.y}px;padding-left:${10 + indent(plan, r)}px" data-sel="${r.id}" title="${esc(barTitle(r))}">
        ${r.kind === 'hyp' ? `<span class="tl-tag" style="--c:var(--${r.color})">${esc(r.tag)}</span>` : `<span class="tl-kind" style="--c:var(--${r.color})">${esc(r.tag)}</span>`}<span class="tl-t">${esc(r.title)}</span></button>`);
      if (r.span) labels.push(`<button type="button" class="tl-clear" style="top:${r.y}px" data-clear="${r.id}" title="Remove from the calendar: the dates go, the ${r.kind === 'hyp' ? 'hypothesis stays in the tree' : 'event stays, undated'}" aria-label="Remove ${esc(r.tag)} from the calendar">✕</button>`);
      bars.push(`<div class="tl-row${r.span ? '' : ' empty'}" style="top:${r.y}px" data-row="${r.id}"${r.span ? '' : ' title="Click on a day to schedule it"'}></div>`);
      if (!r.span) continue;
      const x0 = X(r.span[0]), w = Math.max(px, (diff(r.span[0], r.span[1]) + 1) * px);
      r.x0 = x0; r.x1 = x0 + w;
      const single = r.span[0] === r.span[1];
      if (r.milestone && single) {
        bars.push(`<div class="tl-ms ${barCls(r, sel)}" data-sel="${r.id}" data-drag="move" style="left:${x0 + w / 2 - MS / 2}px;top:${r.y + mt}px;--c:var(--${r.color})" title="${esc(barTitle(r))}"></div>`);
        r.x0 = x0 + w / 2 - MS / 2; r.x1 = x0 + w / 2 + MS / 2;
        bars.push(`<span class="tl-after" style="left:${r.x1 + 4}px;top:${r.y + RH / 2}px">${barLabel(r)}</span>`);
        continue;
      }
      bars.push(`<div class="tl-bar ${barCls(r, sel)}" data-sel="${r.id}" data-drag="move" style="left:${x0}px;width:${w}px;top:${r.y + bt}px;--c:var(--${r.color});--on:var(--${r.color}-on, #fff)" title="${esc(barTitle(r))}">
        <span class="tl-h l" data-drag="start"></span><span class="tl-bt">${w > 60 ? barLabel(r) : ''}</span><span class="tl-h r" data-drag="end"></span></div>`);
      if (r.milestone) { bars.push(`<div class="tl-ms ${barCls(r, sel)}" data-sel="${r.id}" style="left:${x0 + w - MS / 2}px;top:${r.y + mt}px;--c:var(--${r.color})"></div>`); r.x1 += MS / 2; }
      if (w <= 60) bars.push(`<span class="tl-after" style="left:${r.x1 + 4}px;top:${r.y + RH / 2}px">${barLabel(r)}</span>`);
    }

    // links: a follow-up after its parent, and every requirement
    const paths = [];
    const arrow = (p, q, cls, title) => {
      if (p.x1 == null || q.x0 == null) return;
      const x1 = p.x1, y1 = p.y + RH / 2, x2 = q.x0, y2 = q.y + RH / 2;
      const d = x2 - x1 >= 16
        ? `M${x1},${y1} H${x1 + 8} V${y2} H${x2}`
        : `M${x1},${y1} h8 V${y2 + (y2 > y1 ? -RH / 2 : RH / 2)} H${x2 - 8} V${y2} H${x2}`;
      paths.push(`<path d="${d}" class="${cls}${x2 < x1 ? ' late' : ''}" marker-end="url(#tl-arr)"><title>${esc(title)}</title></path>`);
    };
    for (const r of rows) {
      if (r.group || r.kind !== 'hyp') continue;
      const n = r.node;
      for (const pr of M.parentsOf(plan, n)) {
        const p = byId.get(pr.from);
        if (p) arrow(p, r, `tl-link b-${pr.branch}`, `${r.tag} follows ${p.tag} if ${pr.branch}`);
      }
    }
    for (const r of rows) {
      if (r.group) continue;
      for (const q of r.requires) {
        const p = byId.get(q.id);
        if (p) arrow(p, r, `tl-req st-${M.reqState(plan, q)}`, `${r.kind === 'hyp' ? r.tag : r.title} needs ${p.kind === 'hyp' ? p.tag : p.title} ${plan.nodes[q.id] ? M.NEED_LABEL[q.need] : 'done'}`);
      }
    }

    const tx = X(t) + px / 2;
    const prevScroll = el.calBody.querySelector('.tl-scroll');
    const keep = prevScroll && !state.scrollToToday ? { l: prevScroll.scrollLeft, t: prevScroll.scrollTop, a: state.tl && state.tl.a } : null;
    el.calBody.className = 'cal-body timeline';
    el.calBody.innerHTML = `<div class="tl-scroll"><div class="tl" style="width:${LABEL_W + W}px;--row:${RH}px;--bar:${BH}px;--ms:${MS}px;--grow:${grow.toFixed(3)};--step:${(prefs.scale === 'day' ? 1 : 7) * px}px">
      <div class="tl-top"><div class="tl-corner"><span class="hint">${dated.length} of ${list.length} on the calendar · drag a bar to move it, its ends to change its dates</span></div>
        <div class="tl-head" style="width:${W}px">${head.join('')}</div></div>
      <div class="tl-mid"><div class="tl-labels" style="height:${H}px">${labels.join('')}</div>
        <div class="tl-chart" style="width:${W}px;height:${H}px">
          ${grid.join('')}${bars.join('')}
          <svg class="tl-links" width="${W}" height="${H}"><defs><marker id="tl-arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 z"/></marker></defs>${paths.join('')}</svg>
          <div class="tl-today" style="left:${tx}px" title="Today, ${esc(fmt(t, { day: 'numeric', month: 'long', year: 'numeric' }))}"><span>Today</span></div>
        </div></div></div></div>`;
    state.tl = { a, px, rows: byId };
    const sc2 = el.calBody.querySelector('.tl-scroll');
    if (keep && keep.a === a) { sc2.scrollLeft = keep.l; sc2.scrollTop = keep.t; }
    else if (keep) { sc2.scrollLeft = keep.l + diff(a, keep.a) * px; sc2.scrollTop = keep.t; }
    else { sc2.scrollLeft = Math.max(0, tx - (sc2.clientWidth - LABEL_W) * 0.3); state.scrollToToday = false; }
  }

  /* ---------- editing ---------- */
  function setSpan(id, s, e) {
    const plan = h.getPlan(), n = plan.nodes[id], ev = M.eventOf(plan, id);
    const t = n ? n.test : ev;
    if (!t) return;
    if (e < s) [s, e] = [e, s];
    t.start = s; t.end = e;
    h.change();
    if (h.getSelection() === id) h.select(id); // the panel shows the new dates
  }

  function addEvent(day, about) {
    const plan = h.getPlan();
    if (about === undefined) {   // with one study or question on show, the event is for it
      const out = M.outline(plan), hid = hiddenIn(plan), on = owners(plan).filter((id) => !hid.has(id));
      const st = out.find((r) => r.kind === 'study' && on.length && on.every((id) => id === r.id || M.questionsOf(plan, r.id).some((q) => q.id === id)));
      about = hid.size === 0 ? null : on.length === 1 && on[0] !== PROJECT ? on[0] : st ? st.id : null;
    }
    reveal(about);
    const t = today();
    const d = day || (prefs.view === 'month' && state.month.slice(0, 7) !== t.slice(0, 7) ? state.month : t);
    const e = M.addEvent(plan, { start: d, end: d, about: about || null });
    h.select(e.id);
    h.change();
    setTimeout(() => { const f = document.getElementById('f-ev-title'); if (f) f.focus(); }, 30);
  }

  function onClick(e) {
    if (state.dragged) { state.dragged = false; return; }
    const add = e.target.closest('[data-act="add-ev"]');
    if (add) { addEvent(null, add.dataset.about || null); return; }
    const hide = e.target.closest('[data-hide]');
    if (hide) {
      const plan = h.getPlan(), set = hiddenIn(plan), id = hide.dataset.hide;
      set.add(id);
      M.questionsOf(plan, id).forEach((q) => { if (M.study(plan, id)) set.add(q.id); });
      setHidden(plan, set);
      render();
      h.toast(`${id === PROJECT ? 'The project’s events are' : M.aboutLabel(plan, id) + ' is'} hidden from the calendar. Show, at the top, brings it back.`);
      return;
    }
    const clear = e.target.closest('[data-clear]');
    if (clear) { h.unschedule(clear.dataset.clear); return; }
    const s = e.target.closest('[data-sel]');
    if (s) { h.select(s.dataset.sel); return; }
    const row = e.target.closest('.tl-row.empty[data-row]');
    if (row && state.tl) {   // schedule an item from where its row was clicked
      const r = row.getBoundingClientRect();
      const d = addDays(state.tl.a, Math.floor((e.clientX - r.left) / state.tl.px));
      const id = row.dataset.row, isHyp = !!h.getPlan().nodes[id];
      h.select(id);
      setSpan(id, d, addDays(d, isHyp ? 13 : 0));
    }
  }

  function onDblClick(e) {
    const day = e.target.closest('.mday[data-day]');
    if (day && !e.target.closest('[data-sel]')) addEvent(day.dataset.day);
  }

  /* Drag a timeline bar to move it, or one of its ends to change a date. */
  function onPointerDown(e) {
    const bar = e.target.closest('[data-sel][data-drag]');
    if (!bar || e.button !== 0 || !state.tl) return;
    const id = bar.dataset.sel, r = state.tl.rows.get(id);
    if (!r || !r.span) return;
    const mode = e.target.closest('[data-drag]').dataset.drag;
    const sx = e.clientX, px = state.tl.px, left0 = parseFloat(bar.style.left), w0 = parseFloat(bar.style.width) || 0;
    let k = 0;
    try { bar.setPointerCapture(e.pointerId); } catch (err) { /* moves still reach the bar */ }
    const move = (ev) => {
      k = Math.round((ev.clientX - sx) / px);
      if (!k && !bar.classList.contains('dragging')) return;
      bar.classList.add('dragging');
      if (mode === 'move') bar.style.left = left0 + k * px + 'px';
      else if (mode === 'start') { const kk = Math.min(k, Math.round(w0 / px) - 1); bar.style.left = left0 + kk * px + 'px'; bar.style.width = w0 - kk * px + 'px'; }
      else bar.style.width = Math.max(px, w0 + k * px) + 'px';
      const [s, en] = shifted(r.span, mode, k);
      bar.title = `${fmt(s, { day: 'numeric', month: 'short' })} → ${fmt(en, { day: 'numeric', month: 'short' })}`;
    };
    const up = () => {
      bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up);
      if (!k) return;
      state.dragged = true; setTimeout(() => { state.dragged = false; }, 0);
      const [s, en] = shifted(r.span, mode, k);
      setSpan(id, s, en);
    };
    bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
  }

  function shifted(span, mode, k) {
    if (mode === 'move') return [addDays(span[0], k), addDays(span[1], k)];
    if (mode === 'start') return [min(addDays(span[0], k), span[1]), span[1]];
    return [span[0], max(addDays(span[1], k), span[0])];
  }

  /* What the export draws: the view on screen, its scale and its month. */
  const view = () => ({ view: prefs.view === 'month' ? 'month' : 'timeline', scale: SCALES[prefs.scale] ? prefs.scale : 'week', month: state.month });
  RT.calendar = { init, render, items, shown, rowsOf, shownText, reveal, indent, today, view, SCALES, kindColor, onColor, days: { toDay, fromDay, addDays, diff, fmt, firstOfMonth, nextMonth } };
})(window.RT);
