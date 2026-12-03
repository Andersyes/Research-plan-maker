/* Research Tree — the app: state, undo, autosave, files, views, shortcuts. */
(function (RT) {
  'use strict';

  const M = RT.model;
  const DRAFT_KEY = 'research-tree:draft:v1';
  const HISTORY = 200;

  const S = {
    plan: null,
    sel: null,                                          // null, 'question' or a node id
    file: { name: null, handle: null, lastModified: null },
    saved: '',                                          // snapshot at the last save/open
    past: [], present: '', future: [],                  // undo history (JSON snapshots)
    view: 'tree',
    reveal: null,                                       // node to scroll into view after the next render
    fitNext: false,
    seenOutside: null,                                  // outside change already reported
  };
  let typingTimer = null, renderQueued = false;

  const $ = (id) => document.getElementById(id);
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage off or full */ } },
  };

  /* ---------- state & history ---------- */
  const snap = () => JSON.stringify(S.plan);
  const isDirty = () => snap() !== S.saved;

  function commit() {
    clearTimeout(typingTimer); typingTimer = null;
    const now = snap();
    if (now === S.present) return;
    S.past.push(S.present);
    if (S.past.length > HISTORY) S.past.shift();
    S.present = now; S.future = [];
    persistDraft();
    chrome();
  }

  /* Every edit goes through here. Typing is grouped into one undo step. */
  function change(opts) {
    queueRender();
    chrome();
    if (opts && opts.typing) { clearTimeout(typingTimer); typingTimer = setTimeout(commit, 500); }
    else commit();
  }

  function persistDraft() {
    store.set(DRAFT_KEY, JSON.stringify({
      plan: S.present, name: S.file.name, lastModified: S.file.lastModified, saved: S.present === S.saved,
    }));
  }

  function restore() {
    S.plan = JSON.parse(S.present);
    if (S.sel && S.sel !== 'question' && !S.plan.nodes[S.sel]) S.sel = null;
    persistDraft();
    RT.panel.render();
    queueRender();
    chrome();
  }
  function undo() { commit(); if (!S.past.length) return; S.future.push(S.present); S.present = S.past.pop(); restore(); }
  function redo() { commit(); if (!S.future.length) return; S.past.push(S.present); S.present = S.future.pop(); restore(); }

  function load(plan, file, opts) {
    opts = opts || {};
    S.plan = plan;
    S.file = Object.assign({ name: null, handle: null, lastModified: null }, file || {});
    S.present = snap(); S.past = []; S.future = [];
    S.saved = opts.dirty ? '' : S.present;
    S.sel = null; S.fitNext = true; S.seenOutside = null;
    persistDraft();
    if (!opts.keepRemembered) RT.files.remember(S.file);
    RT.panel.render();
    queueRender();
    chrome();
  }

  /* ---------- rendering ---------- */
  function queueRender() {
    if (renderQueued) return;
    renderQueued = true;
    let done = false;
    const run = () => {
      if (done) return;
      done = true;
      renderQueued = false;
      if (S.view === 'tree') {
        RT.tree.render();
        if (S.fitNext) { S.fitNext = false; RT.tree.fit(); }
        if (S.reveal) { RT.tree.ensureVisible(S.reveal); S.reveal = null; }
      }
      if (S.view === 'story') RT.story.render();
      if (S.view === 'history') RT.history.render();
      $('emptyHint').hidden = Object.keys(S.plan.nodes).length > 0 || !!S.plan.question.trim();
    };
    requestAnimationFrame(run);
    setTimeout(run, 60); // animation frames pause in background tabs
  }

  function chrome() {
    const title = S.plan.title.trim() || 'Untitled research plan';
    const dirty = isDirty();
    $('docTitle').textContent = title;
    $('fileName').textContent = S.file.name || 'not saved to a file yet';
    $('dirty').hidden = !dirty;
    document.title = (dirty ? '• ' : '') + title + ' — Research Tree';
    $('btnUndo').disabled = !S.past.length && !typingTimer;
    $('btnRedo').disabled = !S.future.length;
  }

  let toastTimer = null;
  function toast(msg, ms, action) {
    const t = $('toast');
    t.textContent = msg;
    if (action) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = action.label;
      b.onclick = () => { t.hidden = true; action.run(); };
      t.appendChild(b);
    }
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, ms || (action ? 12000 : 3200));
  }

  async function copy(text, msg) {
    try { await navigator.clipboard.writeText(text); toast(msg); }
    catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove();
      toast(ok ? msg : 'Copy failed. Use a download button instead.');
    }
  }

  /* ---------- actions ---------- */
  function select(id, reveal) {
    S.sel = id;
    RT.panel.render();
    if (reveal && id) S.reveal = id;
    queueRender();
  }

  function addHypothesis(parentId, branch) {
    if (parentId && S.plan.nodes[parentId]) S.plan.nodes[parentId].collapsed = false;
    const n = M.addHypothesis(S.plan, parentId, branch);
    S.sel = n.id; S.reveal = n.id;
    change();
    RT.panel.render();
    RT.panel.focusFirst();
  }

  function deleteNode(id) {
    const n = S.plan.nodes[id];
    if (!n) return;
    const parent = n.parentId;
    M.removeNode(S.plan, id);
    S.sel = parent && S.plan.nodes[parent] ? parent : null;
    change();
    RT.panel.render();
    toast('Deleted. ⌘Z to undo.');
  }

  function toggleCollapse(id) {
    const n = S.plan.nodes[id];
    if (!n) return;
    n.collapsed = !n.collapsed;
    if (n.collapsed && S.sel && S.sel !== 'question' && M.descendants(S.plan, id).includes(S.sel)) select(id);
    change();
  }

  async function discardOK() {
    commit();
    return !isDirty() || RT.ui.confirm('You have unsaved changes. Discard them?', { title: 'Unsaved changes', okLabel: 'Discard', danger: true });
  }

  async function newPlan() {
    if (!(await discardOK())) return;
    load(M.newPlan());
    select('question');
    RT.panel.focusFirst();
  }

  async function openExample() {
    if (!(await discardOK())) return;
    load(RT.example());
    toast('Example plan opened. Save it under a new name to keep your changes.');
  }

  async function open() {
    if (!(await discardOK())) return;
    let r;
    try { r = await RT.files.openFile(); } catch (e) { toast('Could not open the file: ' + e.message, 5000); return; }
    if (!r) return;
    let plan;
    try { plan = M.normalize(JSON.parse(r.text)); }
    catch (e) { toast(`Could not open ${r.file.name}: ${e instanceof SyntaxError ? 'it is not valid JSON' : e.message}.`, 6000); return; }
    load(plan, r.file);
    toast('Opened ' + r.file.name);
  }

  /* The file was changed by someone else (a co-author, a sync folder). */
  async function reloadFromDisk() {
    if (isDirty() && !(await RT.ui.confirm('Reloading replaces your unsaved changes with the version on disk.', { title: 'Reload the file', okLabel: 'Reload', danger: true }))) return;
    try {
      const plan = M.normalize(JSON.parse(await RT.files.read(S.file)));
      const lm = await RT.files.lastModified(S.file, true);
      load(plan, Object.assign({}, S.file, { lastModified: lm }), { keepRemembered: true });
      toast('Reloaded ' + S.file.name);
    } catch (e) { toast('Could not reload: ' + e.message, 6000); }
  }

  async function checkOutside() {
    if (!S.file.handle || S.file.lastModified == null) return;
    const lm = await RT.files.lastModified(S.file, false);
    if (lm == null || lm <= S.file.lastModified || lm === S.seenOutside) return;
    S.seenOutside = lm;
    toast(`${S.file.name} was changed outside Research Tree, maybe by a co-author.`, 0, { label: 'Reload it', run: reloadFromDisk });
  }

  const suggested = () => RT.files.slug(S.plan.title) + '.research.json';
  let warnedDownload = false;

  async function save(as) {
    commit();
    if (!as && S.file.handle && S.file.lastModified != null) {
      const lm = await RT.files.lastModified(S.file, true);
      if (lm != null && lm > S.file.lastModified) {
        const replace = await RT.ui.confirm(`${S.file.name} was changed outside Research Tree since you opened it, maybe by a co-author. Saving now replaces their version. To keep both, cancel and use Save as… first, then open theirs.`, { title: 'The file changed on disk', okLabel: 'Replace their version', danger: true });
        if (!replace) return;
      }
    }
    S.plan.updatedAt = new Date().toISOString();
    const text = M.serialize(S.plan);
    let f;
    try { f = as ? await RT.files.saveAs(text, S.file.name || suggested()) : await RT.files.save(text, S.file, suggested()); }
    catch (e) { toast('Could not save: ' + e.message, 6000); return; }
    if (!f) return;
    S.file = f;
    S.present = snap(); S.saved = S.present;
    persistDraft();
    RT.files.remember(f);
    chrome();
    if (f.handle) toast('Saved to ' + f.name);
    else if (!warnedDownload) { warnedDownload = true; toast(`Downloaded ${f.name}. This browser cannot write back to the same file, so each save is a new download. Chrome, Edge and the desktop app can.`, 7000); }
    else toast('Downloaded ' + f.name);
  }

  function setView(v) {
    S.view = v;
    for (const [view, tab] of [['tree', 'tabTree'], ['story', 'tabStory'], ['history', 'tabHistory']]) {
      $(view + 'View').hidden = v !== view;
      $(tab).classList.toggle('on', v === view);
      $(tab).setAttribute('aria-selected', v === view);
    }
    queueRender();
  }

  function showInTree(id) { setView('tree'); select(id, true); }

  async function exportImage(kind) {
    const name = RT.files.slug(S.plan.title) + '-tree.' + kind;
    try {
      const data = kind === 'svg' ? RT.exporter.svg(S.plan) : await RT.exporter.png(S.plan);
      if (await RT.files.download(name, data, kind === 'svg' ? 'image/svg+xml' : 'image/png')) toast('Exported ' + name);
    } catch (e) { toast('Could not export the image: ' + e.message, 6000); }
  }

  /* ---------- start ---------- */
  async function start() {
    const handlers = {
      getPlan: () => S.plan,
      getSelection: () => S.sel,
      change, select, addHypothesis, deleteNode, toggleCollapse, openExample, showInTree, toast, copy,
    };
    RT.tree.init(handlers);
    RT.panel.init(handlers);
    RT.story.init(handlers);
    RT.history.init(handlers);

    $('btnNew').onclick = newPlan;
    $('btnOpen').onclick = open;
    $('btnSave').onclick = () => save(false);
    $('btnSaveAs').onclick = () => save(true);
    $('btnExample').onclick = openExample;
    $('btnUndo').onclick = undo;
    $('btnRedo').onclick = redo;
    $('tabTree').onclick = () => setView('tree');
    $('tabStory').onclick = () => setView('story');
    $('tabHistory').onclick = () => setView('history');
    $('btnCopyMd').onclick = () => copy(RT.story.markdown(S.plan), 'Research story copied as Markdown.');
    $('btnDownloadMd').onclick = () => RT.files.download(RT.files.slug(S.plan.title) + '-story.md', RT.story.markdown(S.plan), 'text/markdown');
    $('btnPrint').onclick = () => { RT.story.render(); window.print(); };
    $('btnSvg').onclick = () => exportImage('svg');
    $('btnPng').onclick = () => exportImage('png');

    const typing = (t) => t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.tagName === 'SELECT');
    document.addEventListener('keydown', (e) => {
      if (document.querySelector('dialog[open]')) return;
      const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
      if (mod && k === 's') { e.preventDefault(); save(e.shiftKey); }
      else if (mod && k === 'o') { e.preventDefault(); open(); }
      else if (mod && k === 'z' && !typing(e.target)) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (mod && k === 'y' && !typing(e.target)) { e.preventDefault(); redo(); }
      else if (e.key === 'Escape' && !typing(e.target)) select(null);
    });
    window.addEventListener('beforeunload', (e) => {
      commit();
      if (isDirty()) { e.preventDefault(); e.returnValue = ''; }
    });
    window.addEventListener('resize', () => queueRender());
    window.addEventListener('focus', checkOutside);

    if (RT.files.desktop) document.documentElement.classList.add('desktop');

    // Pick up where the last session left off (the draft lives in this browser only).
    let draft = null;
    try { draft = JSON.parse(store.get(DRAFT_KEY) || 'null'); } catch (e) { draft = null; }
    if (draft && draft.plan) {
      try {
        const remembered = await RT.files.recall();
        const file = { name: draft.name || null, handle: null, lastModified: draft.lastModified || null };
        if (remembered && remembered.name === draft.name) file.handle = remembered.handle;
        load(M.normalize(JSON.parse(draft.plan)), file, { dirty: !draft.saved, keepRemembered: true });
        if (!draft.saved) toast('Restored your unsaved work from last time.');
        return;
      } catch (e) { /* fall through to a new plan */ }
    }
    load(M.newPlan());
  }

  start();
})(window.RT);
