/* Research Tree — the welcome shown the first time the app opens, and the
 * guided tour: the greenhouse example grows step by step, to show the logic of
 * a research tree rather than its buttons. The user's own project is set aside
 * meanwhile (beginTour and endTour in app.js), so nothing of it is touched. */
(function (RT) {
  'use strict';

  const KEY = 'research-tree:welcome';
  const M = RT.model;

  /* The example at one moment of the study: only `ids`, those in `todo` still
   * without a result, those in `open` with nothing locked yet either. */
  function at(ids, todo, open) {
    const p = RT.example();
    p.questions = p.questions.slice(0, 1);
    p.studies = []; p.questions[0].study = null;   // the level above comes in a step of its own
    p.events = []; p.snapshots = [];
    for (const id of Object.keys(p.nodes)) if (!ids.includes(id)) delete p.nodes[id];
    for (const n of Object.values(p.nodes)) {
      n.requires = n.requires.filter((r) => ids.includes(r.id));
      n.links = n.links.filter((l) => ids.includes(l.from));
      n.comments = [];
      if (![...(todo || []), ...(open || [])].includes(n.id)) continue;
      Object.assign(n, { status: 'planned', outcome: null, conclusion: '', concludedAt: null, evidence: [], conclusionBox: false });
      if ((open || []).includes(n.id)) n.test.lockedAt = null;
    }
    return M.normalize(p);
  }
  const card = (...ids) => ids.map((id) => `#cards [data-id="${id}"]`);

  /* Each step: the plan as it stands, the card selected, what is lit, and why it matters.
   * field: what is lit is in the side panel. views: the step has the two views to try.
   * tools: the tree's tools stay in sight, with the tour's card above them. */
  const STEPS = [
    { title: 'It starts with a question',
      text: 'Tomatoes in greenhouse B grow slowly, and nobody knows why. Everything in the tree is there to answer this one question.',
      plan: () => at([]), sel: 'q1', lit: card('q1') },
    { title: 'Make a guess you can test',
      text: 'A hypothesis is a possible answer, written so that a measurement can prove it wrong: “B receives less light.” A guess that nothing could contradict would teach you nothing.',
      plan: () => at(['ex-light'], [], ['ex-light']), sel: 'ex-light', lit: card('ex-light') },
    { title: 'Decide in advance what counts',
      text: 'Before measuring, write which result would support the hypothesis and which would refute it, then lock it. The data decides, not hindsight.',
      plan: () => { const p = at(['ex-light'], ['ex-light']); p.nodes['ex-light'].status = 'running'; return p; }, sel: 'ex-light', lit: ['#f-sup', '#f-ref'], field: true },
    { title: 'Plan for every answer',
      text: 'Less light in B? Look at the shade of the new shed. Same light? Look at nitrogen. If every result would lead to the same next step, the test is not worth doing.',
      plan: () => { const p = at(['ex-light', 'ex-shade', 'ex-nitrogen'], ['ex-light'], ['ex-shade', 'ex-nitrogen']); p.nodes['ex-light'].status = 'running'; return p; }, sel: 'ex-light', lit: card('ex-shade', 'ex-nitrogen') },
    { title: 'Refuted is progress',
      text: 'The light was the same in both. The guess was wrong, but the test did its job: one cause is ruled out, and the path goes on to nitrogen. The other branch fades.',
      plan: () => at(['ex-light', 'ex-shade', 'ex-nitrogen'], [], ['ex-nitrogen']), sel: 'ex-light', lit: card('ex-light', 'ex-shade', 'ex-nitrogen') },
    { title: 'Show your proof',
      text: 'Attach what backs each result: a plot, a data file, a report. Here the light curves of the two greenhouses almost overlap, so anyone can check the conclusion. Drop or paste a plot here; it also appears in your story.',
      plan: () => at(['ex-light', 'ex-shade', 'ex-nitrogen'], [], ['ex-nitrogen']), sel: 'ex-light', lit: ['#panel .ev-section'], field: true },
    { title: 'Each step follows from the last',
      text: 'B does lack nitrogen. The conclusion says what was learned, and the next hypothesis asks why it is missing. Read any branch backwards and you see why each test was done.',
      plan: () => at(['ex-light', 'ex-shade', 'ex-nitrogen', 'ex-clog'], [], ['ex-clog']), sel: 'ex-nitrogen', lit: [...card('ex-nitrogen', 'ex-clog'), '#cards [data-cbox="ex-nitrogen"]'] },
    { title: 'See where you stand',
      text: 'Each card shows its status: planned, running, supported or refuted. The recap at the end lists what the question has taught you so far, and how many tests are done.',
      plan: () => at(['ex-light', 'ex-shade', 'ex-nitrogen', 'ex-clog', 'ex-leach']), recap: true, sel: null, lit: ['#cards .recap'] },
    { title: 'Group questions into papers',
      text: 'A project often has several questions. Put those you will answer together into a paper or a study: here, a paper on the slow tomatoes and a study for the spring crop. This level is optional.',
      plan: () => RT.example(), recap: true, sel: null, lit: card('ex-paper', 'ex-study', 'q1', 'q-spring') },
    { title: 'Simple or Full',
      text: 'Simple keeps only the logic: the questions, the hypotheses and their results. Full adds the tests, conclusions, proofs and recaps. Switch whenever you like, nothing is lost. Try it:',
      plan: () => RT.example(), recap: true, sel: null, lit: ['.mode-seg'], views: true },
    { title: 'The tree writes your story',
      text: 'The path your results took becomes a text for a report, a paper or a supervisor. The dead ends stay in it: they show why the answer holds.',
      plan: () => at(['ex-light', 'ex-shade', 'ex-nitrogen', 'ex-clog', 'ex-leach']), view: 'story', sel: null, lit: ['#story'] },
    { title: 'Put it in your slides and papers',
      text: 'One click turns the tree into an image (SVG, PNG) or a PowerPoint slide whose cards you can still edit. The calendar exports the same way, the story as text or PDF. Share page makes a web page that anyone can read, with nothing to install.',
      plan: () => RT.example(), recap: true, sel: null, lit: ['.tree-export'], tools: true },
    { title: 'Now, your question',
      text: 'Write your question, a first hypothesis and its test, then what each result would lead to. The tree grows as you learn. When you need more, there are also:',
      more: ['Calendar and timeline', 'Final conclusions', 'Requirements between tests', 'Comments', 'History of the plan', 'Themes'],
      plan: () => RT.example(), recap: true, sel: null, lit: [] },
  ];

  const seen = () => { try { return !!localStorage.getItem(KEY); } catch (e) { return true; } };   // no storage: it would come back every time
  function markSeen() { try { localStorage.setItem(KEY, 'seen'); } catch (e) { /* ignore */ } }

  /* ---------- the welcome ---------- */
  const FIG = `<svg viewBox="0 0 600 150" class="hello-fig" role="img" aria-label="A question leads to a hypothesis and its test. Each result leads to its own next step: supported, go deeper; refuted, try another idea; inconclusive, test it better">
    <g fill="none" stroke-width="2"><path d="M112 75H144" stroke="var(--ink-3)"/><path d="M276 75C312 75 304 25 340 25" stroke="var(--supported)"/><path d="M276 75H340" stroke="var(--refuted)"/><path d="M276 75C312 75 304 125 340 125" stroke="var(--inconclusive)"/></g>
    <g stroke="var(--line)"><rect x="2" y="49" width="110" height="52" rx="9" fill="var(--ink)" stroke="none"/><rect x="144" y="43" width="132" height="64" rx="9" fill="var(--surface)"/><rect x="340" y="6" width="258" height="38" rx="9" fill="var(--supported-bg)"/><rect x="340" y="56" width="258" height="38" rx="9" fill="var(--refuted-bg)"/><rect x="340" y="106" width="258" height="38" rx="9" fill="var(--inconclusive-bg)"/></g>
    <g font-size="14" fill="var(--ink)"><g text-anchor="middle"><text x="57" y="80" fill="var(--surface)" font-weight="650">Question</text><text x="210" y="71" font-weight="650">Hypothesis</text><text x="210" y="91" fill="var(--ink-2)" font-size="13">and its test</text></g>
    ${[['supported', '✓ Supported:', 'go deeper'], ['refuted', '✗ Refuted:', 'try another idea'], ['inconclusive', '? Inconclusive:', 'test it better']].map(([k, a, b], i) => `<text x="354" y="${30 + i * 50}"><tspan fill="var(--${k})" font-weight="650">${a}</tspan> ${b}</text>`).join('')}</g></svg>`;

  /* Resolves with 'tour' or 'start'. */
  function hello() {
    return new Promise((resolve) => {
      const d = document.createElement('dialog');
      d.className = 'modal hello';
      d.setAttribute('aria-labelledby', 'hello-t');
      d.innerHTML = `<h2 id="hello-t">Welcome to Research Tree</h2>
        <p>Research is a chain: you have an idea, you test it, and the result tells you what to ask next. Research Tree draws that chain, so you can plan it before you start, follow it as you go, and explain it at the end.</p>
        ${FIG}
        <p class="hint">The tour follows a small made-up study in ${STEPS.length} short steps. You can take it later from <b>Example</b>.</p>
        <div class="m-actions"><button type="button" data-go="start">Start my project</button><button type="button" class="primary" data-go="tour">Take the tour</button></div>`;
      const finish = (v) => { markSeen(); if (d.open) d.close(); d.remove(); resolve(v); };
      d.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) finish(b.dataset.go); });
      d.addEventListener('cancel', (e) => { e.preventDefault(); finish('start'); });
      document.body.appendChild(d);
      d.showModal();
      d.querySelector('.primary').focus();
    });
  }

  /* ---------- the tour ---------- */
  let cur = null;   // {d, i, app, done, known}

  /* app: {show(plan, sel, view, recap, simple)} draws a step, {end()} puts the user's
   * project back; resolves with how it ended:
   * 'start', 'explore', or 'stop' when it is left before the end. */
  function run(app) {
    return new Promise((resolve) => {
      const d = document.createElement('dialog');
      d.className = 'tour';
      d.setAttribute('aria-labelledby', 'tour-t'); d.setAttribute('aria-describedby', 'tour-x');
      d.innerHTML = `<div class="tour-lit" aria-hidden="true"></div>
        <div class="tour-card"><div class="tour-top"><span class="tour-n"></span><span class="tour-bar" aria-hidden="true"><i></i></span><button type="button" class="icon" data-t="stop" aria-label="Leave the tour" title="Leave the tour (Esc)">✕</button></div>
        <div aria-live="polite"><h2 id="tour-t"></h2><p id="tour-x"></p><ul class="tour-more"></ul></div>
        <div class="tour-btns"><button type="button" data-t="back">Back</button><span class="spacer"></span><span class="seg tour-views" role="group" aria-label="Try the two views"><button type="button" data-t="simple">Simple</button><button type="button" data-t="full">Full</button></span><span class="spacer"></span><button type="button" data-t="explore">Explore this example</button><button type="button" class="primary" data-t="next">Next</button></div></div>`;
      cur = { d, i: 0, app, known: new Set(), done: (how) => {
        if (!cur) return;
        cur = null;
        window.removeEventListener('resize', onResize);
        if (d.open) d.close();
        d.remove();
        document.documentElement.classList.remove('touring', 'tour-tree', 'tour-tools');
        app.end();   // at once: the window may be closing
        resolve(how);
      } };
      const go = (t) => {
        if (!cur) return;
        if (t === 'stop' || t === 'explore') cur.done(t);
        else if (t === 'simple' || t === 'full') view(t === 'simple');
        else if (t === 'back') { if (cur.i) step(cur.i - 1); }
        else if (cur.i === STEPS.length - 1) cur.done('start');
        else step(cur.i + 1);
      };
      d.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) go(b.dataset.t); });
      d.addEventListener('cancel', (e) => { e.preventDefault(); go('stop'); });
      d.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' && cur && cur.i < STEPS.length - 1) { e.preventDefault(); go('next'); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); go('back'); }
      });
      window.addEventListener('resize', onResize);
      document.documentElement.classList.add('touring');
      document.body.appendChild(d);
      d.showModal();
      step(0);
    });
  }

  let timer = null;
  function onResize() { clearTimeout(timer); timer = setTimeout(() => place(true), 90); }   // after the app has drawn itself again

  function step(i) {
    const s = STEPS[i], d = cur.d, $ = (q) => d.querySelector(q), last = i === STEPS.length - 1;
    cur.i = i;
    $('.tour-n').textContent = `${i + 1} of ${STEPS.length}`;
    $('.tour-bar i').style.width = ((i + 1) / STEPS.length) * 100 + '%';
    $('#tour-t').textContent = s.title;
    $('#tour-x').textContent = s.text;
    $('[data-t="back"]').disabled = !i;
    $('[data-t="explore"]').hidden = !last;
    $('[data-t="next"]').textContent = last ? 'Start my project' : 'Next';
    document.documentElement.classList.toggle('tour-tools', !!s.tools);
    document.documentElement.classList.toggle('tour-tree', !s.field);   // narrow windows: the tree alone, without the panel
    $('.tour-more').hidden = !s.more;
    $('.tour-more').innerHTML = (s.more || []).map((x) => `<li>${x}</li>`).join('');
    $('.tour-views').hidden = !s.views;
    draw(!!s.views);   // the views are tried from Simple, as every other step is in Full
    // the cards that were not there one step before come in softly
    const ids = new Set([...document.querySelectorAll('#cards .card')].map((c) => c.dataset.id || c.dataset.cbox + ':c'));
    document.querySelectorAll('#cards .card').forEach((c) => { if (!cur.known.has(c.dataset.id || c.dataset.cbox + ':c')) c.classList.add('tour-new'); });
    cur.known = ids;
    place(true);
    clearTimeout(timer); timer = setTimeout(() => place(false), 120);   // the story is drawn a moment later
    $('[data-t="next"]').focus();
  }

  function draw(simple) {
    const s = STEPS[cur.i];
    cur.app.show(s.plan(), s.sel, s.view || 'tree', !!s.recap, simple);
    for (const [t, on] of [['simple', simple], ['full', !simple]]) { const b = cur.d.querySelector(`[data-t="${t}"]`); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
  }
  function view(simple) { draw(simple); place(true); }

  /* The card at the bottom of the view, the tree fitted above it, and the light on the step's subject. */
  function place(fit) {
    if (!cur) return;
    const s = STEPS[cur.i], box = cur.d.querySelector('.tour-card'), lit = cur.d.querySelector('.tour-lit'), W = window.innerWidth, H = window.innerHeight;
    const view = document.getElementById(s.view === 'story' ? 'storyView' : 'canvas').getBoundingClientRect();
    const narrow = W <= 820, w = Math.min(600, (narrow ? W : view.width) - 32);
    box.style.width = w + 'px';
    box.style.left = (narrow ? (W - w) / 2 : view.left + (view.width - w) / 2) + 'px';
    box.style.top = (s.tools ? document.querySelector('.canvas-tools').getBoundingClientRect().top + 4 : H) - box.offsetHeight - 18 + 'px';
    const top = () => box.getBoundingClientRect().top;
    if (fit && s.view !== 'story') {
      const foot = Math.max(24, view.bottom - top() + 14);
      RT.tree.fit(foot);
      RT.tree.closer(s.lit.map((q) => document.querySelector(q)).filter((e) => e && e.closest('#cards')), foot);
    }
    if (s.field) { const f = document.querySelector(s.lit[0]); if (f) f.scrollIntoView({ block: 'center' }); }
    const rs = s.lit.map((q) => document.querySelector(q)).filter(Boolean).map((e) => (s.field ? e.closest('.field') || e : e).getBoundingClientRect());
    lit.hidden = !rs.length;
    lit.classList.toggle('soft', !!(s.views || s.tools));   // the whole tree stays clear, to see it change
    if (!rs.length) return;
    const m = 8;
    let r = { l: Math.min(...rs.map((x) => x.left)) - m, t: Math.min(...rs.map((x) => x.top)) - m, r: Math.max(...rs.map((x) => x.right)) + m, b: Math.max(...rs.map((x) => x.bottom)) + m };
    const meets = r.l < box.offsetLeft + w && r.r > box.offsetLeft;
    if (s.field && meets && r.b > top()) box.style.top = '12px';   // a field under the card: the card goes up
    else if (meets && !s.tools) r.b = Math.min(r.b, top() - 12);
    r = { l: Math.max(4, r.l), t: Math.max(4, r.t), r: Math.min(W - 4, r.r), b: Math.min(H - 4, r.b) };
    Object.assign(lit.style, { left: r.l + 'px', top: r.t + 'px', width: Math.max(0, r.r - r.l) + 'px', height: Math.max(0, r.b - r.t) + 'px' });
  }

  RT.tour = { seen, markSeen, hello, run, stop: () => { if (cur) cur.done('stop'); }, steps: STEPS.length };
})(window.RT);
