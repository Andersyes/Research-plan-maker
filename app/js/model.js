/* Research Tree — data model.
 * A plan is one JSON object: a research question, and hypotheses stored flat
 * in `nodes`. Each hypothesis has one main parent (`parentId` + `branch`, the
 * parent's outcome that leads to it), which places it in the tree and gives it
 * its ID, and may have more parents in `links` (the graph case: two lines of
 * inquiry meeting on the same hypothesis). IDs shown to the user (H1.2, T1.2,
 * C1.2) are computed from the main parents, never stored.
 */
window.RT = window.RT || {};
(function (RT) {
  'use strict';

  const FORMAT = 'research-tree';
  const VERSION = 2;
  const OUTCOMES = ['supported', 'refuted', 'inconclusive'];
  const SLOT = { supported: 1, refuted: 2, inconclusive: 3 };
  const OUTCOME_LABEL = { supported: 'Supported', refuted: 'Refuted', inconclusive: 'Inconclusive' };
  const STATUSES = ['planned', 'running', 'done', 'abandoned'];
  const STATUS_LABEL = { planned: 'Planned', running: 'Running', done: 'Done', abandoned: 'Abandoned' };
  const ICON = { supported: '✓', refuted: '✗', inconclusive: '?' };

  const now = () => new Date().toISOString();
  const str = (v) => (typeof v === 'string' ? v : '');
  const rid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const clone = (v) => JSON.parse(JSON.stringify(v));

  function emptyTest() {
    return { method: '', prediction: '', supportedIf: '', refutedIf: '', estimate: '', lockedAt: null, amendments: [] };
  }

  function newPlan() {
    const t = now();
    return {
      format: FORMAT, version: VERSION,
      title: 'Untitled research plan', question: '', context: '',
      createdAt: t, updatedAt: t, seq: 0,
      comments: [], snapshots: [], nodes: {},
    };
  }

  function makeNode(id, parentId, branch, seq) {
    return {
      id, parentId, branch, seq, links: [],
      hypothesis: '', confidence: null, test: emptyTest(),
      status: 'planned', outcome: null,
      conclusion: '', concludedAt: null,
      evidence: [], notes: '', comments: [], collapsed: false, createdAt: now(),
    };
  }

  function addHypothesis(plan, parentId, branch) {
    if (parentId && !plan.nodes[parentId]) throw new Error('Unknown parent ' + parentId);
    if (parentId && !OUTCOMES.includes(branch)) throw new Error('A follow-up needs an outcome branch');
    const seq = ++plan.seq;
    const id = 'h' + seq + '-' + Math.random().toString(36).slice(2, 6);
    const n = makeNode(id, parentId || null, parentId ? branch : null, seq);
    plan.nodes[id] = n;
    return n;
  }

  /* ---------- graph ---------- */

  /* Every parent of a node: the main one first, then the links. */
  function parentsOf(plan, n) {
    const out = [];
    if (n.parentId && plan.nodes[n.parentId]) out.push({ from: n.parentId, branch: n.branch, primary: true });
    for (const l of n.links || []) if (plan.nodes[l.from]) out.push({ from: l.from, branch: l.branch, primary: false });
    return out;
  }

  /* id → [{to, branch, primary}] over main parents and links. */
  function edgesOut(plan) {
    const m = new Map();
    for (const n of Object.values(plan.nodes)) {
      for (const p of parentsOf(plan, n)) {
        if (!m.has(p.from)) m.set(p.from, []);
        m.get(p.from).push({ to: n.id, branch: p.branch, primary: p.primary });
      }
    }
    return m;
  }

  /* Everything that follows from a node, through main parents and links. */
  function reachable(plan, id) {
    const out = edgesOut(plan), seen = new Set(), stack = [id];
    while (stack.length) {
      for (const e of out.get(stack.pop()) || []) if (!seen.has(e.to)) { seen.add(e.to); stack.push(e.to); }
    }
    return seen;
  }

  /* Main-parent descendants only: what moves, hides and numbers with a node. */
  function descendants(plan, id) {
    const kids = {};
    for (const n of Object.values(plan.nodes)) if (n.parentId) (kids[n.parentId] = kids[n.parentId] || []).push(n.id);
    const out = [], stack = [...(kids[id] || [])];
    while (stack.length) { const k = stack.pop(); out.push(k); stack.push(...(kids[k] || [])); }
    return out;
  }

  function canLink(plan, n, fromId, branch) {
    if (!plan.nodes[fromId] || fromId === n.id || !OUTCOMES.includes(branch)) return false;
    if (reachable(plan, n.id).has(fromId)) return false;                 // would make a loop
    return !parentsOf(plan, n).some((p) => p.from === fromId && p.branch === branch);
  }

  function addLink(plan, n, fromId, branch) {
    if (!canLink(plan, n, fromId, branch)) return false;
    n.links.push({ from: fromId, branch });
    return true;
  }

  /* Deletes a node and its main-parent subtree. A hypothesis in that subtree
   * that is also linked from outside it survives: the link becomes its main
   * parent. Returns how many hypotheses were deleted. */
  function removeNode(plan, id) {
    const doomed = new Set([id, ...descendants(plan, id)]);
    for (let changed = true; changed;) {
      changed = false;
      for (const k of doomed) {
        if (k === id) continue;
        const n = plan.nodes[k];
        const i = n.links.findIndex((l) => plan.nodes[l.from] && !doomed.has(l.from));
        if (i < 0) continue;
        const l = n.links.splice(i, 1)[0];
        n.parentId = l.from; n.branch = l.branch;
        doomed.delete(k);
        for (const d of descendants(plan, k)) doomed.delete(d);
        changed = true;
        break;
      }
    }
    for (const k of doomed) delete plan.nodes[k];
    for (const n of Object.values(plan.nodes)) n.links = n.links.filter((l) => plan.nodes[l.from]);
    return doomed.size;
  }

  /* Children sorted by outcome slot, then creation order; labels by path:
   * H1 → H1.1 (if supported), H1.2 (if refuted), H1.3 (if inconclusive);
   * two follow-ups on the same outcome get letters: H1.2a, H1.2b.
   * `order` lists the ids depth first, for sorting lists the way the tree reads. */
  function index(plan) {
    const kids = new Map();
    const roots = [];
    for (const n of Object.values(plan.nodes)) {
      if (n.parentId && plan.nodes[n.parentId]) { if (!kids.has(n.parentId)) kids.set(n.parentId, []); kids.get(n.parentId).push(n); }
      else roots.push(n);
    }
    roots.sort((a, b) => a.seq - b.seq);
    for (const arr of kids.values()) arr.sort((a, b) => (SLOT[a.branch] - SLOT[b.branch]) || (a.seq - b.seq));
    const label = {}, depth = {}, order = [];
    const assign = (n, num, d) => {
      label[n.id] = num; depth[n.id] = d; order.push(n.id);
      const arr = kids.get(n.id) || [];
      const count = {}, seen = {};
      arr.forEach((k) => { count[k.branch] = (count[k.branch] || 0) + 1; });
      arr.forEach((k) => {
        const i = seen[k.branch] = (seen[k.branch] || 0) + 1;
        const letter = count[k.branch] > 1 ? String.fromCharCode(96 + i) : '';
        assign(k, num + '.' + SLOT[k.branch] + letter, d + 1);
      });
    };
    roots.forEach((r, i) => assign(r, String(i + 1), 1));
    const pos = {};
    order.forEach((id, i) => { pos[id] = i; });
    return { roots, children: (id) => kids.get(id) || [], label, depth, order, pos };
  }

  /* 'path': the results lead here. 'pending': a parent is not tested yet.
   * 'off': every way here went the other way or was abandoned. With several
   * parents, the best of them counts. Pass the same `memo` for a whole render. */
  const RANK = { off: 0, pending: 1, path: 2 };
  function pathState(plan, n, memo) {
    memo = memo || {};
    if (memo[n.id]) return memo[n.id];
    memo[n.id] = 'off';
    const ps = parentsOf(plan, n);
    if (!ps.length) return (memo[n.id] = 'path');
    let best = 'off';
    for (const r of ps) {
      const p = plan.nodes[r.from];
      let s;
      if (p.status === 'abandoned') s = 'off';
      else {
        const up = pathState(plan, p, memo);
        if (up === 'off') s = 'off';
        else if (!p.outcome) s = 'pending';
        else if (p.outcome !== r.branch) s = 'off';
        else s = up;
      }
      if (RANK[s] > RANK[best]) best = s;
    }
    return (memo[n.id] = best);
  }

  /* The colour key of a node. */
  function visual(n) {
    if (n.status === 'abandoned') return 'abandoned';
    if (n.outcome) return n.outcome;
    if (n.status === 'running' || n.status === 'done') return 'running';
    return 'planned';
  }

  function badge(n) {
    if (n.status === 'abandoned') return 'Abandoned';
    if (n.outcome) return OUTCOME_LABEL[n.outcome];
    if (n.status === 'done') return 'Needs outcome';
    return STATUS_LABEL[n.status];
  }

  function setStatus(n, s) {
    if (!STATUSES.includes(s)) return;
    n.status = s;
    if (s !== 'done') { n.outcome = null; n.concludedAt = null; }
  }

  function setOutcome(n, o) {
    if (n.outcome === o) { n.outcome = null; n.concludedAt = null; return; }
    if (!OUTCOMES.includes(o)) return;
    n.outcome = o; n.status = 'done'; n.concludedAt = now();
  }

  function lock(n) { n.test.lockedAt = now(); }

  function amend(n, reason) {
    const t = n.test;
    t.amendments.push({
      at: now(), reason,
      previous: { method: t.method, prediction: t.prediction, supportedIf: t.supportedIf, refutedIf: t.refutedIf, estimate: t.estimate, confidence: n.confidence, lockedAt: t.lockedAt },
    });
    t.lockedAt = null;
  }

  function stats(plan) {
    const s = { total: 0, planned: 0, running: 0, supported: 0, refuted: 0, inconclusive: 0, abandoned: 0, tested: 0 };
    for (const n of Object.values(plan.nodes)) { s.total++; s[visual(n)]++; if (n.outcome) s.tested++; }
    return s;
  }

  /* ---------- comments ---------- */
  function addComment(list, author, text) {
    const c = { id: rid('c'), author, at: now(), text, resolved: false };
    list.push(c);
    return c;
  }

  /* Open comments across the plan, in tree order: [{node|null, comment}]. */
  function openComments(plan) {
    const idx = index(plan), out = [];
    for (const c of plan.comments) if (!c.resolved) out.push({ node: null, comment: c });
    for (const id of idx.order) for (const c of plan.nodes[id].comments) if (!c.resolved) out.push({ node: plan.nodes[id], comment: c });
    return out;
  }

  /* ---------- snapshots: the plan as it was, to compare with now ---------- */
  function takeSnapshot(plan, name) {
    const nodes = {};
    for (const n of Object.values(plan.nodes)) {
      const c = clone(n);
      delete c.comments; delete c.collapsed;
      nodes[n.id] = c;
    }
    const s = { id: rid('s'), name, at: now(), data: { title: plan.title, question: plan.question, context: plan.context, nodes } };
    plan.snapshots.push(s);
    return s;
  }

  const COMPARED = [
    ['hypothesis', 'Hypothesis'], ['confidence', 'Confidence'],
    ['test.method', 'Method'], ['test.prediction', 'Prediction'],
    ['test.supportedIf', 'Supported if'], ['test.refutedIf', 'Refuted if'], ['test.estimate', 'Estimate'],
    ['conclusion', 'Conclusion'],
  ];
  const field = (n, path) => { const [a, b] = path.split('.'); const v = b ? n[a] && n[a][b] : n[a]; return v == null ? '' : v; };

  function compare(plan, snap) {
    const old = snap.data;
    const cur = index(plan), was = index({ nodes: old.nodes });
    const added = [], removed = [], changed = [], results = [], moved = [];
    for (const id of cur.order) {
      const n = plan.nodes[id], o = old.nodes[id];
      if (!o) { added.push(n); continue; }
      const fields = COMPARED
        .filter(([f]) => String(field(o, f)) !== String(field(n, f)))
        .map(([f, label]) => ({ f, label, before: field(o, f), after: field(n, f) }));
      if (fields.length) changed.push({ n, o, fields });
      if (visual(o) !== visual(n)) results.push({ n, o, before: visual(o), after: visual(n) });
      if (o.parentId !== n.parentId || o.branch !== n.branch) moved.push({ n, o });
    }
    for (const id of was.order) if (!plan.nodes[id]) removed.push(old.nodes[id]);
    const meta = ['title', 'question', 'context']
      .filter((k) => (old[k] || '') !== (plan[k] || ''))
      .map((k) => ({ f: k, before: old[k] || '', after: plan[k] || '' }));
    return { snap, added, removed, changed, results, moved, meta, label: cur.label, oldLabel: was.label };
  }

  /* ---------- reading files ---------- */
  function normComments(list) {
    return Array.isArray(list) ? list.filter((c) => c && typeof c.text === 'string').map((c) => ({
      id: typeof c.id === 'string' ? c.id : rid('c'), author: str(c.author) || 'Someone',
      at: typeof c.at === 'string' ? c.at : now(), text: c.text, resolved: !!c.resolved,
    })) : [];
  }

  function normNode(id, r, fallbackDate) {
    const n = makeNode(id, r.parentId || null, OUTCOMES.includes(r.branch) ? r.branch : null, Number(r.seq) || 0);
    n.hypothesis = str(r.hypothesis);
    const c = Number(r.confidence);
    n.confidence = r.confidence == null || r.confidence === '' || isNaN(c) ? null : Math.max(0, Math.min(100, Math.round(c)));
    const t = Object.assign(emptyTest(), r.test && typeof r.test === 'object' ? r.test : {});
    for (const k of ['method', 'prediction', 'supportedIf', 'refutedIf', 'estimate']) t[k] = str(t[k]);
    t.lockedAt = typeof t.lockedAt === 'string' ? t.lockedAt : null;
    if (!Array.isArray(t.amendments)) t.amendments = [];
    n.test = t;
    n.status = STATUSES.includes(r.status) ? r.status : 'planned';
    n.outcome = OUTCOMES.includes(r.outcome) ? r.outcome : null;
    if (n.outcome) n.status = 'done';
    n.conclusion = str(r.conclusion);
    n.concludedAt = typeof r.concludedAt === 'string' ? r.concludedAt : null;
    n.evidence = Array.isArray(r.evidence) ? r.evidence.map((e) => ({ label: str(e && e.label), url: str(e && e.url) })) : [];
    n.notes = str(r.notes);
    n.comments = normComments(r.comments);
    n.collapsed = !!r.collapsed;
    n.createdAt = typeof r.createdAt === 'string' ? r.createdAt : fallbackDate;
    n.links = Array.isArray(r.links)
      ? r.links.filter((l) => l && typeof l.from === 'string' && OUTCOMES.includes(l.branch)).map((l) => ({ from: l.from, branch: l.branch }))
      : [];
    return n;
  }

  /* Fills what is missing and repairs broken parents, loops and links. */
  function normNodes(src, fallbackDate) {
    const nodes = {};
    let maxSeq = 0;
    for (const id of Object.keys(src && typeof src === 'object' ? src : {})) {
      nodes[id] = normNode(id, src[id] || {}, fallbackDate);
      maxSeq = Math.max(maxSeq, nodes[id].seq);
    }
    const all = Object.values(nodes);
    for (const n of all) {
      if (n.parentId && !nodes[n.parentId]) n.parentId = null;
      if (!n.parentId) n.branch = null;
      else if (!n.branch) n.branch = 'supported';
      if (!n.seq) n.seq = ++maxSeq;
    }
    for (const n of all) { // loops through main parents
      const seen = new Set([n.id]);
      for (let c = n; c.parentId; c = nodes[c.parentId]) {
        if (seen.has(c.parentId)) { c.parentId = null; c.branch = null; break; }
        seen.add(c.parentId);
      }
    }
    const view = { nodes };
    for (const n of all) {
      const keep = n.links;
      n.links = [];
      for (const l of keep) {
        if (!nodes[l.from] || l.from === n.id) continue;
        if (l.from === n.parentId && l.branch === n.branch) continue;
        if (n.links.some((x) => x.from === l.from && x.branch === l.branch)) continue;
        n.links.push(l);
        if (reachable(view, n.id).has(l.from)) n.links.pop(); // would make a loop
      }
    }
    return { nodes, maxSeq };
  }

  function normalize(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('this is not a research plan file');
    if (raw.format !== FORMAT) throw new Error('this file is not a Research Tree plan');
    if (Number(raw.version) > VERSION) throw new Error('this plan was saved by a newer version of Research Tree');
    const p = newPlan();
    for (const k of ['title', 'question', 'context', 'createdAt', 'updatedAt']) if (typeof raw[k] === 'string') p[k] = raw[k];
    const { nodes, maxSeq } = normNodes(raw.nodes, p.createdAt);
    p.nodes = nodes;
    p.seq = Math.max(maxSeq, Number(raw.seq) || 0);
    p.comments = normComments(raw.comments);
    p.snapshots = Array.isArray(raw.snapshots) ? raw.snapshots.filter((s) => s && s.data).map((s) => {
      const d = s.data;
      const nodes = normNodes(d.nodes, p.createdAt).nodes;
      for (const n of Object.values(nodes)) { delete n.comments; delete n.collapsed; } // as takeSnapshot stores them
      return {
        id: typeof s.id === 'string' ? s.id : rid('s'), name: str(s.name) || 'Snapshot', at: typeof s.at === 'string' ? s.at : p.createdAt,
        data: { title: str(d.title), question: str(d.question), context: str(d.context), nodes },
      };
    }) : [];
    return p;
  }

  /* The file text: indented JSON, hypotheses in creation order, so two
   * versions of a plan compare line by line (git, diff tools). */
  function serialize(plan) {
    const nodes = {};
    Object.values(plan.nodes).sort((a, b) => a.seq - b.seq).forEach((n) => { nodes[n.id] = n; });
    return JSON.stringify(Object.assign({}, plan, { nodes }), null, 2) + '\n';
  }

  /* A shared page carries the plan in <script type="application/json"
   * id="research-tree-plan">, with "<" escaped so the page cannot be broken. */
  const PAGE_RE = /<script[^>]*\bid=["']research-tree-plan["'][^>]*>([\s\S]*?)<\/script>/i;
  function pagePayload(plan) { return serialize(plan).replace(/</g, '\\u003c'); }

  /* Reads a plan from file text: a .research.json file or a shared page. */
  function parseText(text) {
    text = String(text || '').replace(/^﻿/, '');
    if (/^\s*</.test(text)) {
      const m = text.match(PAGE_RE);
      if (!m) throw new Error('this page does not contain a Research Tree plan');
      text = m[1];
    }
    let raw;
    try { raw = JSON.parse(text); } catch (e) { throw new Error('the file is damaged or is not a plan (it is not valid JSON)'); }
    return normalize(raw);
  }

  /* Small helpers shared by the views. */
  const util = {
    esc: (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    date(iso, withTime) {
      if (!iso) return '';
      const d = new Date(iso);
      if (isNaN(d)) return '';
      const o = { year: 'numeric', month: 'short', day: 'numeric' };
      if (withTime) { o.hour = '2-digit'; o.minute = '2-digit'; }
      return d.toLocaleString(undefined, o);
    },
  };

  RT.util = util;
  RT.model = {
    FORMAT, VERSION, OUTCOMES, SLOT, OUTCOME_LABEL, STATUSES, STATUS_LABEL, ICON,
    newPlan, addHypothesis, removeNode, descendants, index, pathState, visual, badge,
    parentsOf, edgesOut, reachable, canLink, addLink,
    setStatus, setOutcome, lock, amend, stats,
    addComment, openComments, takeSnapshot, compare,
    normalize, serialize, parseText, pagePayload,
  };
})(window.RT);
