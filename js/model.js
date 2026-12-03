/* Research Tree — data model.
 * A plan is one JSON object: a research question, and hypotheses stored flat
 * in `nodes`, each pointing to its parent and to the parent's outcome (the
 * branch) that leads to it. IDs shown to the user (H1.2, T1.2, C1.2) are
 * computed from the tree, never stored, so they stay right when the tree changes.
 */
window.RT = window.RT || {};
(function (RT) {
  'use strict';

  const FORMAT = 'research-tree';
  const VERSION = 1;
  const OUTCOMES = ['supported', 'refuted', 'inconclusive'];
  const SLOT = { supported: 1, refuted: 2, inconclusive: 3 };
  const OUTCOME_LABEL = { supported: 'Supported', refuted: 'Refuted', inconclusive: 'Inconclusive' };
  const STATUSES = ['planned', 'running', 'done', 'abandoned'];
  const STATUS_LABEL = { planned: 'Planned', running: 'Running', done: 'Done', abandoned: 'Abandoned' };
  const ICON = { supported: '✓', refuted: '✗', inconclusive: '?' };

  const now = () => new Date().toISOString();
  const str = (v) => (typeof v === 'string' ? v : '');

  function emptyTest() {
    return { method: '', prediction: '', supportedIf: '', refutedIf: '', estimate: '', lockedAt: null, amendments: [] };
  }

  function newPlan() {
    const t = now();
    return {
      format: FORMAT, version: VERSION,
      title: 'Untitled research plan', question: '', context: '',
      createdAt: t, updatedAt: t, seq: 0, nodes: {},
    };
  }

  function makeNode(id, parentId, branch, seq) {
    return {
      id, parentId, branch, seq,
      hypothesis: '', test: emptyTest(),
      status: 'planned', outcome: null,
      conclusion: '', concludedAt: null,
      evidence: [], notes: '', collapsed: false, createdAt: now(),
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

  function descendants(plan, id) {
    const out = [];
    const kids = {};
    for (const n of Object.values(plan.nodes)) if (n.parentId) (kids[n.parentId] = kids[n.parentId] || []).push(n.id);
    const stack = [...(kids[id] || [])];
    while (stack.length) { const k = stack.pop(); out.push(k); stack.push(...(kids[k] || [])); }
    return out;
  }

  function removeNode(plan, id) {
    for (const k of descendants(plan, id)) delete plan.nodes[k];
    delete plan.nodes[id];
  }

  /* Children sorted by outcome slot, then creation order; labels by path:
   * H1 → H1.1 (if supported), H1.2 (if refuted), H1.3 (if inconclusive);
   * two follow-ups on the same outcome get letters: H1.2a, H1.2b. */
  function index(plan) {
    const kids = new Map();
    const roots = [];
    for (const n of Object.values(plan.nodes)) {
      if (n.parentId) { if (!kids.has(n.parentId)) kids.set(n.parentId, []); kids.get(n.parentId).push(n); }
      else roots.push(n);
    }
    roots.sort((a, b) => a.seq - b.seq);
    for (const arr of kids.values()) arr.sort((a, b) => (SLOT[a.branch] - SLOT[b.branch]) || (a.seq - b.seq));
    const label = {}, depth = {};
    const assign = (n, num, d) => {
      label[n.id] = num; depth[n.id] = d;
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
    return { roots, children: (id) => kids.get(id) || [], label, depth };
  }

  /* 'path': every ancestor's outcome led here. 'pending': an ancestor is not
   * tested yet. 'off': an ancestor went the other way or was abandoned. */
  function pathState(plan, n) {
    let pending = false;
    while (n.parentId) {
      const p = plan.nodes[n.parentId];
      if (p.status === 'abandoned') return 'off';
      if (!p.outcome) pending = true;
      else if (p.outcome !== n.branch) return 'off';
      n = p;
    }
    return pending ? 'pending' : 'path';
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
      previous: { method: t.method, prediction: t.prediction, supportedIf: t.supportedIf, refutedIf: t.refutedIf, estimate: t.estimate, lockedAt: t.lockedAt },
    });
    t.lockedAt = null;
  }

  function stats(plan) {
    const s = { total: 0, planned: 0, running: 0, supported: 0, refuted: 0, inconclusive: 0, abandoned: 0, tested: 0 };
    for (const n of Object.values(plan.nodes)) { s.total++; s[visual(n)]++; if (n.outcome) s.tested++; }
    return s;
  }

  /* Reads any JSON that claims to be a plan, fills what is missing and repairs
   * broken links, so a hand-edited file still opens. */
  function normalize(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('this is not a research plan file');
    if (raw.format !== FORMAT) throw new Error('this file is not a Research Tree plan');
    if (Number(raw.version) > VERSION) throw new Error('this plan was saved by a newer version of Research Tree');
    const p = newPlan();
    for (const k of ['title', 'question', 'context', 'createdAt', 'updatedAt']) if (typeof raw[k] === 'string') p[k] = raw[k];
    const src = raw.nodes && typeof raw.nodes === 'object' ? raw.nodes : {};
    let maxSeq = 0;
    for (const id of Object.keys(src)) {
      const r = src[id] || {};
      const n = makeNode(id, r.parentId || null, OUTCOMES.includes(r.branch) ? r.branch : null, Number(r.seq) || 0);
      n.hypothesis = str(r.hypothesis);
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
      n.collapsed = !!r.collapsed;
      n.createdAt = typeof r.createdAt === 'string' ? r.createdAt : p.createdAt;
      p.nodes[id] = n;
      maxSeq = Math.max(maxSeq, n.seq);
    }
    for (const n of Object.values(p.nodes)) {
      if (n.parentId && !p.nodes[n.parentId]) n.parentId = null;
      if (!n.parentId) n.branch = null;
      else if (!n.branch) n.branch = 'supported';
      if (!n.seq) n.seq = ++maxSeq;
    }
    for (const n of Object.values(p.nodes)) { // break cycles
      const seen = new Set([n.id]);
      let c = n;
      while (c.parentId) {
        if (seen.has(c.parentId)) { c.parentId = null; c.branch = null; break; }
        seen.add(c.parentId); c = p.nodes[c.parentId];
      }
    }
    p.seq = Math.max(maxSeq, Number(raw.seq) || 0);
    return p;
  }

  function serialize(plan) { return JSON.stringify(plan, null, 2) + '\n'; }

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
    setStatus, setOutcome, lock, amend, stats, normalize, serialize,
  };
})(window.RT);
