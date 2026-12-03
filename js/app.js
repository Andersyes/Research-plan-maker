/* Research Tree — the app: state, undo, autosave, files, views, shortcuts. */
(function (RT) {
  'use strict';

  const M = RT.model;
  const DRAFT_KEY = 'research-tree:draft:v1';
  const HISTORY = 200;

  const S = {
    plan: null,
    sel: null,                              // null, 'question' or a node id
    file: { name: null, handle: null },     // where the plan is saved
    saved: '',                              // snapshot at the last save/open
    past: [], present: '', future: [],      // undo history (JSON snapshots)
    view: 'tree',
    reveal: null,                           // node to scroll into view after the next render
    fitNext: false,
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
    store.set(DRAFT_KEY, JSON.stringify({ plan: S.present, name: S.file.name, saved: S.present === S.saved }));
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
    S.plan = plan; S.file = file || { name: null, handle: null };
    S.present = snap(); S.past = []; S.future = [];
    S.saved = opts.dirty ? '' : S.present;
    S.sel = null; S.fitNext = true;
    persistDraft();
    RT.panel.render();
    queueRender();
    chrome();
  }

  /* ---------- rendering ---------- */
  function queueRender() {
    if (renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(() => {
      renderQueued = false;
      RT.tree.render();
      if (S.fitNext) { S.fitNext = false; RT.tree.fit(); }
      if (S.reveal) { RT.tree.ensureVisible(S.reveal); S.reveal = null; }
      if (S.view === 'story') RT.story.render();
      $('emptyHint').hidden = Object.keys(S.plan.nodes).length > 0 || !!S.plan.question.trim();
    });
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
  function toast(msg, ms) {
    const t = $('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, ms || 3200);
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
    M.removeNode(S.plan, id);
    S.sel = n.parentId || null;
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

  const discardOK = () => { commit(); return !isDirty() || window.confirm('You have unsaved changes. Discard them?'); };

  function newPlan() {
    if (!discardOK()) return;
    load(M.newPlan());
    select('question');
    RT.panel.focusFirst();
  }

  function openExample() {
    if (!discardOK()) return;
    load(RT.example());
    toast('Example plan opened. Save it under a new name to keep your changes.');
  }

  async function open() {
    if (!discardOK()) return;
    let r;
    try { r = await RT.files.openFile(); } catch (e) { toast('Could not open the file: ' + e.message, 5000); return; }
    if (!r) return;
    let plan;
    try { plan = M.normalize(JSON.parse(r.text)); }
    catch (e) { toast(`Could not open ${r.name}: ${e instanceof SyntaxError ? 'it is not valid JSON' : e.message}.`, 6000); return; }
    load(plan, { name: r.name, handle: r.handle });
    toast('Opened ' + r.name);
  }

  const suggested = () => RT.files.slug(S.plan.title) + '.research.json';
  let warnedDownload = false;

  async function save(as) {
    commit();
    S.plan.updatedAt = new Date().toISOString();
    const text = M.serialize(S.plan);
    let f;
    try { f = as ? await RT.files.saveAs(text, S.file.name || suggested()) : await RT.files.save(text, S.file, suggested()); }
    catch (e) { toast('Could not save: ' + e.message, 6000); return; }
    if (!f) return;
    S.file = f;
    S.present = snap(); S.saved = S.present;
    persistDraft();
    chrome();
    if (f.handle) toast('Saved to ' + f.name);
    else if (!warnedDownload) { warnedDownload = true; toast(`Downloaded ${f.name}. This browser cannot write back to the same file, so each save is a new download. Chrome and Edge can.`, 7000); }
    else toast('Downloaded ' + f.name);
  }

  function setView(v) {
    S.view = v;
    $('treeView').hidden = v !== 'tree';
    $('storyView').hidden = v !== 'story';
    $('tabTree').classList.toggle('on', v === 'tree');
    $('tabStory').classList.toggle('on', v === 'story');
    $('tabTree').setAttribute('aria-selected', v === 'tree');
    $('tabStory').setAttribute('aria-selected', v === 'story');
    if (v === 'story') RT.story.render();
    else queueRender();
  }

  function showInTree(id) { setView('tree'); select(id, true); }

  async function copyMarkdown() {
    const md = RT.story.markdown(S.plan);
    try { await navigator.clipboard.writeText(md); toast('Research story copied as Markdown.'); }
    catch (e) {
      const ta = document.createElement('textarea');
      ta.value = md; document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove();
      toast(ok ? 'Research story copied as Markdown.' : 'Copy failed. Use Download .md instead.');
    }
  }

  /* ---------- start ---------- */
  function start() {
    const handlers = {
      getPlan: () => S.plan,
      getSelection: () => S.sel,
      change, select, addHypothesis, deleteNode, toggleCollapse, openExample, showInTree,
    };
    RT.tree.init(handlers);
    RT.panel.init(handlers);
    RT.story.init(handlers);

    $('btnNew').onclick = newPlan;
    $('btnOpen').onclick = open;
    $('btnSave').onclick = () => save(false);
    $('btnSaveAs').onclick = () => save(true);
    $('btnExample').onclick = openExample;
    $('btnUndo').onclick = undo;
    $('btnRedo').onclick = redo;
    $('tabTree').onclick = () => setView('tree');
    $('tabStory').onclick = () => setView('story');
    $('btnCopyMd').onclick = copyMarkdown;
    $('btnDownloadMd').onclick = () => RT.files.download(RT.files.slug(S.plan.title) + '-story.md', RT.story.markdown(S.plan), 'text/markdown');
    $('btnPrint').onclick = () => { RT.story.render(); window.print(); };

    const typing = (t) => t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT');
    document.addEventListener('keydown', (e) => {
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

    // Pick up where the last session left off (the draft lives in this browser only).
    let draft = null;
    try { draft = JSON.parse(store.get(DRAFT_KEY) || 'null'); } catch (e) { draft = null; }
    if (draft && draft.plan) {
      try {
        load(M.normalize(JSON.parse(draft.plan)), { name: draft.name || null, handle: null }, { dirty: !draft.saved });
        if (!draft.saved) toast('Restored your unsaved work from last time.');
        return;
      } catch (e) { /* fall through to a new plan */ }
    }
    load(M.newPlan());
  }

  start();
})(window.RT);
