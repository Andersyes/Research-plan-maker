/* Research Tree — History: snapshots of the plan (kept in the file) and a
 * comparison of a snapshot with the plan now: results since, hypotheses
 * added, changed, moved and removed. */
(function (RT) {
  'use strict';

  const M = RT.model;
  const esc = (s) => RT.util.esc(s);
  const D = (iso, t) => RT.util.date(iso, t);
  const VLABEL = { planned: 'Planned', running: 'Running', supported: 'Supported', refuted: 'Refuted', inconclusive: 'Inconclusive', abandoned: 'Abandoned' };
  const show = (v) => (v === '' || v == null ? '—' : String(v));
  const fmt = (f, v) => (f === 'confidence' && v !== '' ? v + ' %' : show(v));

  let host = null, h = null, chosen = null;

  function init(handlers) {
    h = handlers;
    host = document.getElementById('history');
    host.addEventListener('click', onClick);
    host.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.id === 'f-snap') { e.preventDefault(); take(); }
    });
  }

  function current(plan) {
    if (!plan.snapshots.some((s) => s.id === chosen)) chosen = plan.snapshots.length ? plan.snapshots[plan.snapshots.length - 1].id : null;
    return plan.snapshots.find((s) => s.id === chosen) || null;
  }

  function render() {
    const plan = h.getPlan(), snap = current(plan);
    const o = [];
    o.push('<h1>History</h1>');
    o.push('<p class="meta">Take a snapshot when you commit to a plan: a proposal, a committee meeting, the start of a year. Later, compare it with what actually happened. Snapshots are saved in the plan file.</p>');
    o.push(`<div class="snap-take"><input type="text" id="f-snap" placeholder="Name, e.g. Thesis proposal" aria-label="Snapshot name">
      <button type="button" class="primary" data-act="snap">Take a snapshot</button></div>`);
    if (!plan.snapshots.length) {
      o.push('<p class="empty">No snapshots yet.</p>');
      o.push(BACKUPS_SLOT);
      host.innerHTML = o.join('');
      fillBackups();
      return;
    }
    o.push('<h2>Snapshots</h2><ul class="snaps">');
    for (const s of plan.snapshots.slice().reverse()) {
      o.push(`<li class="${s.id === chosen ? 'on' : ''}"><button type="button" class="snap-name" data-act="pick" data-id="${s.id}">${esc(s.name)}</button>
        <span class="hint">${esc(D(s.at, true))} · ${Object.keys(s.data.nodes).length} hypotheses</span><span class="spacer"></span>
        <button type="button" data-act="snap-del" data-id="${s.id}">Delete</button></li>`);
    }
    o.push('</ul>');
    if (snap) o.push(compareHTML(M.compare(plan, snap)));
    o.push(BACKUPS_SLOT);
    host.innerHTML = o.join('');
    fillBackups();
  }

  /* Saved versions: copies kept on this computer each time a file is opened
   * or saved (store.js), to get back a version after a bad save. */
  const BACKUPS_SLOT = '<section id="backups"></section>';
  const REASON = { opened: 'opened', saved: 'saved', autosaved: 'autosaved', replaced: 'before reloading' };
  let backups = [], showAll = false;

  async function fillBackups() {
    backups = await RT.store.listBackups();
    const slot = host.querySelector('#backups');
    if (!slot) return;
    const name = h.currentFileName();
    const mine = backups.filter((b) => b.name === name);
    const list = showAll || !name ? backups : mine;
    const o = ['<h2>Saved versions on this computer</h2>'];
    o.push('<p class="meta">Each time a plan is opened or saved, a copy is kept here (the last 30 of each file), so a bad save or a damaged file can be undone. They stay on this computer and are not in the plan file.</p>');
    if (!list.length) o.push(`<p class="empty">${backups.length ? 'No saved versions of this file yet.' : 'No saved versions yet.'}</p>`);
    else {
      o.push('<ul class="backups">');
      for (const b of list.slice(0, 60)) {
        o.push(`<li>${showAll || !name ? `<span class="bname">${esc(b.name)}</span>` : ''}<span>${esc(D(b.at, true))}</span>
          <span class="hint">${REASON[b.reason] || esc(b.reason)} · ${Math.max(1, Math.round(b.size / 1024))} KB</span><span class="spacer"></span>
          <button type="button" data-act="bk-open" data-id="${b.id}">Open as a copy</button>
          <button type="button" data-act="bk-dl" data-id="${b.id}">Download</button></li>`);
      }
      o.push('</ul>');
    }
    if (name && backups.length > mine.length) o.push(`<p><button type="button" data-act="bk-all">${showAll ? 'Only this file' : 'All files (' + backups.length + ')'}</button></p>`);
    slot.innerHTML = o.join('');
  }

  function compareHTML(c) {
    const L = c.label, W = c.oldLabel;
    const lbl = (n) => `<a href="#" class="lbl" data-goto="${n.id}">H${L[n.id]}</a>`;
    const was = (n) => (W[n.id] && W[n.id] !== L[n.id] ? ` <span class="hint">(was H${W[n.id]})</span>` : '');
    const vchip = (v) => `<span class="vchip st-${v}">${VLABEL[v]}</span>`;
    const short = (s) => esc(s.length > 140 ? s.slice(0, 140) + '…' : s);
    const o = [];
    o.push(`<h2>Since “${esc(c.snap.name)}” <span class="hint">${esc(D(c.snap.at))}</span></h2>`);
    const parts = [
      [c.results.length, 'new result'], [c.added.length, 'added'], [c.changed.length, 'changed'],
      [c.moved.length, 'moved'], [c.removed.length, 'removed'],
    ].filter(([k]) => k).map(([k, w]) => `${k} ${w}${w === 'new result' && k > 1 ? 's' : ''}`);
    o.push(`<p class="meta">${parts.length ? parts.join(' · ') : 'Nothing has changed since this snapshot.'}
      <span class="spacer"></span></p><p><button type="button" data-act="copy-md">Copy as Markdown</button></p>`);

    if (c.meta.length) {
      o.push('<h3>The plan</h3>');
      for (const m of c.meta) o.push(`<div class="chg"><span class="k">${m.f}</span><del>${esc(show(m.before))}</del><ins>${esc(show(m.after))}</ins></div>`);
    }
    if (c.results.length) {
      o.push('<h3>Results since</h3><ul class="clist">');
      o.push(c.results.map((r) => `<li>${lbl(r.n)} ${vchip(r.before)} → ${vchip(r.after)} ${short(r.n.hypothesis)}</li>`).join(''));
      o.push('</ul>');
    }
    if (c.added.length) {
      o.push('<h3>Added</h3><ul class="clist">');
      o.push(c.added.map((n) => `<li>${lbl(n)} ${short(n.hypothesis || '(not written)')}</li>`).join(''));
      o.push('</ul>');
    }
    if (c.changed.length) {
      o.push('<h3>Changed</h3>');
      for (const ch of c.changed) {
        o.push(`<div class="chg-node"><div>${lbl(ch.n)}${was(ch.n)}</div>`);
        for (const f of ch.fields) o.push(`<div class="chg"><span class="k">${f.label}</span><del>${esc(fmt(f.f, f.before))}</del><ins>${esc(fmt(f.f, f.after))}</ins></div>`);
        o.push('</div>');
      }
    }
    if (c.moved.length) {
      o.push('<h3>Moved</h3><ul class="clist">');
      o.push(c.moved.map(({ n, o: old }) => `<li>${lbl(n)} now follows ${n.parentId ? `H${L[n.parentId]} if ${n.branch}` : 'the research question'}; it followed ${old.parentId ? `H${W[old.parentId]} if ${old.branch}` : 'the research question'}.</li>`).join(''));
      o.push('</ul>');
    }
    if (c.removed.length) {
      o.push('<h3>Removed</h3><ul class="clist">');
      o.push(c.removed.map((n) => `<li><span class="lbl gone">H${W[n.id]}</span> ${short(n.hypothesis || '(not written)')} <span class="hint">${VLABEL[M.visual(n)].toLowerCase()} when removed</span></li>`).join(''));
      o.push('</ul>');
    }
    return o.join('');
  }

  function markdown(c) {
    const L = c.label, W = c.oldLabel;
    const o = [`## Since “${c.snap.name}” (${D(c.snap.at)})`, ''];
    for (const m of c.meta) o.push(`- **${m.f}:** ~~${show(m.before)}~~ → ${show(m.after)}`);
    if (c.meta.length) o.push('');
    if (c.results.length) { o.push('### Results since', ''); c.results.forEach((r) => o.push(`- **H${L[r.n.id]}** ${VLABEL[r.before]} → ${VLABEL[r.after]}: ${r.n.hypothesis}`)); o.push(''); }
    if (c.added.length) { o.push('### Added', ''); c.added.forEach((n) => o.push(`- **H${L[n.id]}** ${n.hypothesis || '(not written)'}`)); o.push(''); }
    if (c.changed.length) {
      o.push('### Changed', '');
      c.changed.forEach((ch) => {
        o.push(`- **H${L[ch.n.id]}**${W[ch.n.id] !== L[ch.n.id] ? ` (was H${W[ch.n.id]})` : ''}`);
        ch.fields.forEach((f) => o.push(`  - ${f.label}: ~~${fmt(f.f, f.before)}~~ → ${fmt(f.f, f.after)}`));
      });
      o.push('');
    }
    if (c.moved.length) { o.push('### Moved', ''); c.moved.forEach(({ n }) => o.push(`- **H${L[n.id]}** now follows ${n.parentId ? `H${L[n.parentId]} if ${n.branch}` : 'the research question'}`)); o.push(''); }
    if (c.removed.length) { o.push('### Removed', ''); c.removed.forEach((n) => o.push(`- ~~H${W[n.id]}~~ ${n.hypothesis || '(not written)'}`)); o.push(''); }
    return o.join('\n');
  }

  async function take() {
    const plan = h.getPlan();
    const box = host.querySelector('#f-snap');
    const name = (box && box.value.trim()) || 'Snapshot of ' + D(new Date().toISOString());
    const s = M.takeSnapshot(plan, name);
    chosen = s.id;
    h.change();
    render();
    h.toast(`Snapshot “${name}” taken. It is saved with the plan.`);
  }

  async function onClick(e) {
    const g = e.target.closest('[data-goto]');
    if (g) { e.preventDefault(); h.showInTree(g.dataset.goto); return; }
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const plan = h.getPlan();
    switch (a.dataset.act) {
      case 'snap': take(); break;
      case 'pick': chosen = a.dataset.id; render(); break;
      case 'snap-del': {
        const s = plan.snapshots.find((x) => x.id === a.dataset.id);
        if (!s || !(await RT.ui.confirm(`Delete the snapshot “${s.name}”? You can undo this with ⌘Z.`, { title: 'Delete snapshot', okLabel: 'Delete', danger: true }))) return;
        plan.snapshots = plan.snapshots.filter((x) => x !== s);
        h.change(); render();
        break;
      }
      case 'bk-open': case 'bk-dl': {
        const b = backups.find((x) => String(x.id) === a.dataset.id);
        if (!b) return;
        if (a.dataset.act === 'bk-open') h.openBackup(b.id, b); else h.downloadBackup(b.id, b);
        break;
      }
      case 'bk-all': showAll = !showAll; fillBackups(); break;
      case 'copy-md': {
        const snap = current(plan);
        if (snap) h.copy(markdown(M.compare(plan, snap)), 'Comparison copied as Markdown.');
        break;
      }
      default:
    }
  }

  RT.history = { init, render };
})(window.RT);
