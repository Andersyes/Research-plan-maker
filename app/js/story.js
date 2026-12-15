/* Research Tree — the research story: the path the results actually took,
 * written out as text. One collection step, two writers (HTML and Markdown). */
(function (RT) {
  'use strict';

  const M = RT.model;
  const esc = (s) => RT.util.esc(s);
  const D = (iso) => RT.util.date(iso);
  const sentence = (t) => { t = (t || '').trim(); return t && !/[.!?…:;)"”]$/.test(t) ? t + '.' : t; };

  /* Walk from each first-level hypothesis, following the branch each outcome
   * chose. Done nodes tell the story; the first untested node on each line is
   * a next step; follow-ups written for the branch not taken are kept aside. */
  function collect(plan) {
    const idx = M.index(plan);
    const out = M.edgesOut(plan);
    const chapters = [], open = [], notTakenMap = new Map(), seen = new Set();
    // the parents whose result led here (a hypothesis can have several)
    const reasons = (n) => M.parentsOf(plan, n).map((r) => plan.nodes[r.from])
      .filter((p) => seen.has(p.id) && p.status !== 'abandoned' && M.parentsOf(plan, n).some((r) => r.from === p.id && r.branch === p.outcome));
    for (const r of idx.roots) {
      const entries = [];
      const walk = (n) => {
        if (seen.has(n.id)) return;
        seen.add(n.id);
        const via = reasons(n);
        if (n.final) { entries.push({ n, via, kind: 'final' }); return; }   // the pathway ends with an answer
        if (n.status === 'abandoned') { entries.push({ n, via, kind: 'abandoned' }); return; }
        if (!n.outcome) { open.push({ n, via }); return; }
        entries.push({ n, via, kind: 'done' });
        const edges = (out.get(n.id) || []).slice().sort((a, b) => idx.pos[a.to] - idx.pos[b.to]);
        for (const e of edges) {
          const c = plan.nodes[e.to];
          if (e.branch === n.outcome) walk(c);
          else if (!c.final && c.hypothesis.trim() && !notTakenMap.has(c.id)) notTakenMap.set(c.id, { n: c, via: n, branch: e.branch });
        }
      };
      walk(r);
      chapters.push({ root: r, rq: idx.rq[r.id], entries });
    }
    const notTaken = [...notTakenMap.values()].filter((x) => !seen.has(x.n.id));
    const done = chapters.flatMap((c) => c.entries.filter((e) => e.kind === 'done'));
    const answers = chapters.flatMap((c) => c.entries.filter((e) => e.kind === 'final').map((e) => e.n));
    const conclusions = done.filter((e) => e.n.conclusion.trim()).map((e) => e.n);
    const flags = [];
    for (const { n } of done) {
      if (!n.test.lockedAt) flags.push({ n, text: 'the outcome was recorded without a locked prediction' });
      if (n.test.amendments.length) flags.push({ n, text: `the prediction was amended ${n.test.amendments.length} time${n.test.amendments.length > 1 ? 's' : ''} after locking (${n.test.amendments.map((a) => a.reason).join('; ')})` });
    }
    return { idx, chapters, open, notTaken, conclusions, answers, flags, calibration: calibration(plan), stats: M.stats(plan) };
  }

  /* How often hypotheses held up, by how confident you were before testing.
   * Only hypotheses with a confidence and a clear result (supported/refuted). */
  function calibration(plan) {
    const bands = [
      { name: 'Confident (70 % or more)', test: (c) => c >= 70, n: 0, s: 0, sum: 0 },
      { name: 'Unsure (35–65 %)', test: (c) => c > 30 && c < 70, n: 0, s: 0, sum: 0 },
      { name: 'Doubtful (30 % or less)', test: (c) => c <= 30, n: 0, s: 0, sum: 0 },
    ];
    let total = 0;
    for (const n of Object.values(plan.nodes)) {
      if (n.confidence == null || (n.outcome !== 'supported' && n.outcome !== 'refuted')) continue;
      const b = bands.find((x) => x.test(n.confidence));
      b.n++; b.sum += n.confidence; total++;
      if (n.outcome === 'supported') b.s++;
    }
    return { total, bands: bands.filter((b) => b.n).map((b) => ({ name: b.name, n: b.n, supported: b.s, expected: Math.round(b.sum / b.n) })) };
  }

  const viaText = (via, T) => via.map((p) => `${T(p.id)} was ${M.OUTCOME_LABEL[p.outcome].toLowerCase()}`).join(' and ');

  const statusWord = (n) => (n.status === 'running' ? 'running' : n.status === 'done' ? 'done, outcome not recorded' : 'planned');

  /* ---------- HTML ---------- */
  /* opts.static: plain labels instead of links into the tree (shared pages). */
  function html(plan, opts) {
    const s = collect(plan), T = s.idx.tag;
    const lbl = opts && opts.static
      ? (n, p) => `<span class="lbl">${T(n.id, p)}</span>`
      : (n, p) => `<a href="#" class="lbl" data-goto="${n.id}">${T(n.id, p)}</a>`;
    const txt = (t) => esc(t).replace(/\n/g, '<br>');
    const out = [];
    const qs = plan.questions, multiQ = qs.length > 1 || plan.studies.length > 0;
    const studyH = (st) => `<h3 class="study-h"><span class="lbl">${M.studyLabel(plan, st.id)}</span>${st.title.trim() ? txt(st.title) : `<span class="empty">(untitled ${st.kind})</span>`}</h3>`;
    out.push(`<h1>${esc(plan.title || 'Untitled project')}</h1>`);
    if (!multiQ) out.push(qs[0].text.trim() ? `<p class="rq">${txt(qs[0].text)}</p>` : '<p class="empty">No research question yet.</p>');
    else {
      const ol = (list) => (list.length ? `<ol class="rqs">${list.map((q) => `<li><span class="lbl">${M.rqLabel(plan, q.id)}</span><span class="rq">${q.text.trim() ? txt(q.text) : '<span class="empty">(not written yet)</span>'}</span></li>`).join('')}</ol>` : '');
      for (const st of plan.studies) out.push(studyH(st) + ol(M.questionsOf(plan, st.id)));
      const loose = M.questionsOf(plan, null);
      if (plan.studies.length && loose.length) out.push('<h3 class="study-h">Other research questions</h3>');
      out.push(ol(loose));
    }
    if (plan.context.trim()) out.push(`<p>${txt(plan.context)}</p>`);
    out.push(`<p class="meta">${s.stats.total} hypotheses · ${s.stats.tested} tested · ${s.stats.running} running · ${s.stats.planned} planned${s.stats.abandoned ? ` · ${s.stats.abandoned} abandoned` : ''} — written ${esc(RT.util.date(new Date().toISOString()))}</p>`);

    if (s.answers.length) {
      out.push(`<h2>${s.answers.length > 1 ? 'Answers' : 'The answer'}</h2>`);
      out.push(`<ol class="concl answers">${s.answers.map((n) => `<li>${lbl(n, 'C')}<span>${multiQ ? `<i>${M.rqLabel(plan, M.rqOf(plan, n))}:</i> ` : ''}${n.conclusion.trim() ? txt(n.conclusion) : '<span class="empty">(final conclusion not written)</span>'}</span></li>`).join('')}</ol>`);
    }
    out.push('<h2>What we have learned</h2>');
    out.push(s.conclusions.length
      ? `<ol class="concl">${s.conclusions.map((n) => `<li>${lbl(n, 'C')}<span>${txt(n.conclusion)}</span></li>`).join('')}</ol>`
      : '<p class="empty">No conclusions yet. They appear here as tests are completed.</p>');

    out.push('<h2>The story</h2>');
    let any = false, inStudy = null;
    for (const q of qs) {
      const chs = s.chapters.filter((c) => c.rq === q.id && c.entries.length);
      if (!chs.length) continue;
      any = true;
      if ((q.study || null) !== inStudy) {   // the questions come in the order of their studies
        inStudy = q.study || null;
        out.push(inStudy ? studyH(M.study(plan, inStudy)) : '<h3 class="study-h">Other research questions</h3>');
      }
      if (multiQ) out.push(`<h3 class="rq-h"><span class="lbl">${M.rqLabel(plan, q.id)}</span>${q.text.trim() ? txt(q.text) : ''}</h3>`);
      const multi = s.chapters.filter((c) => c.rq === q.id).length > 1;
      for (const ch of chs) {
        if (multi) out.push(`<h3>Line of inquiry ${T(ch.root.id)}</h3>`);
        for (const e of ch.entries) out.push(entryHTML(e, lbl, txt, T));
      }
    }
    if (!any) out.push('<p class="empty">The story starts when the first test has a result.</p>');

    out.push('<h2>Where we are now</h2>');
    out.push(s.open.length ? `<ul>${s.open.map(({ n, via }) => {
      const t = n.test;
      return `<li>${lbl(n, 'H')} ${n.hypothesis.trim() ? txt(n.hypothesis) : '<span class="empty">(hypothesis not written yet)</span>'} <i>— ${statusWord(n)}${via.length ? `, after ${viaText(via, T)}` : ''}${n.confidence != null ? `; confidence ${n.confidence} %` : ''}.</i>
        ${t.method.trim() ? `<br><span class="k">Test</span>${txt(sentence(t.method))}` : ''}
        ${t.prediction.trim() ? `<br><span class="k">Prediction</span>${txt(sentence(t.prediction))} ${t.lockedAt ? `<i>(locked ${esc(D(t.lockedAt))})</i>` : '<i>(not locked yet)</i>'}` : ''}
        ${t.estimate.trim() ? `<br><span class="k">Estimate</span>${txt(t.estimate)}` : ''}</li>`;
    }).join('')}</ul>` : '<p class="empty">Nothing open. Add a hypothesis to continue.</p>');

    if (s.notTaken.length) {
      out.push('<h2>Prepared but not needed</h2><ul>');
      out.push(s.notTaken.map(({ n, via, branch }) => `<li>${lbl(n, 'H')} ${txt(n.hypothesis)} <i>— would have followed if ${T(via.id)} had been ${branch}.</i></li>`).join(''));
      out.push('</ul>');
    }
    if (s.calibration.total) {
      out.push('<h2>Confidence and results</h2>');
      out.push('<p class="meta">How often hypotheses were supported, by how confident you were before the test. Over many tests, a well-calibrated researcher\'s 70 % hypotheses hold about 70 % of the time.</p><ul>');
      out.push(s.calibration.bands.map((b) => `<li><b>${b.name}:</b> ${b.supported} of ${b.n} supported (${Math.round((b.supported / b.n) * 100)} %; average confidence ${b.expected} %)</li>`).join(''));
      out.push('</ul>');
    }
    if (s.flags.length) {
      out.push('<h2>Notes on the record</h2><ul>');
      out.push(s.flags.map((f) => `<li>${lbl(f.n, 'H')} ${esc(sentence(f.text.charAt(0).toUpperCase() + f.text.slice(1)))}</li>`).join(''));
      out.push('</ul>');
    }
    return out.join('\n');
  }

  function entryHTML(e, lbl, txt, T) {
    const n = e.n, t = n.test;
    const via = e.via.length ? `<p class="via">Because ${viaText(e.via, T)}:</p>` : '';
    if (e.kind === 'final') {
      return `<div class="st-entry st-final">${via}<h4>${lbl(n, 'C')}Final conclusion</h4><p>${n.conclusion.trim() ? txt(n.conclusion) : '<span class="empty">(not written)</span>'}</p></div>`;
    }
    const head = `<h4>${lbl(n, 'H')}${n.hypothesis.trim() ? txt(n.hypothesis) : '<span class="empty">(hypothesis not written)</span>'}</h4>`;
    if (e.kind === 'abandoned') {
      const why = n.notes.trim() || n.conclusion.trim();
      return `<div class="st-entry st-abandoned">${via}${head}<p><span class="res">Set aside.</span> ${why ? txt(sentence(why)) : ''}</p></div>`;
    }
    const p = [];
    if (t.method.trim()) p.push(`<p><span class="k">Test ${T(n.id, 'T')}</span>${txt(sentence(t.method))}</p>`);
    if (t.prediction.trim()) {
      const crit = [t.supportedIf.trim() && `supported if ${t.supportedIf.trim()}`, t.refutedIf.trim() && `refuted if ${t.refutedIf.trim()}`].filter(Boolean).join('; ');
      p.push(`<p><span class="k">Prediction</span>${txt(sentence(t.prediction))}${crit ? ' ' + txt(sentence(crit.charAt(0).toUpperCase() + crit.slice(1))) : ''}
        ${t.lockedAt ? `<i>Locked ${esc(D(t.lockedAt))}.</i>` : '<span class="flag">Not locked before the result.</span>'}</p>`);
    }
    if (n.confidence != null) p.push(`<p><span class="k">Confidence before</span>${n.confidence} %</p>`);
    p.push(`<p><span class="k">Result</span><span class="res">${M.OUTCOME_LABEL[n.outcome]}</span>${n.concludedAt ? ` <i>(${esc(D(n.concludedAt))})</i>` : ''}</p>`);
    if (n.conclusion.trim()) p.push(`<p><span class="k">${T(n.id, 'C')}</span>${txt(n.conclusion)}</p>`);
    const ev = n.evidence.filter((x) => !x.image && (x.label.trim() || x.url.trim()));
    const plots = n.evidence.filter((x) => x.image && M.asset(x.image));
    if (plots.length) p.push(`<div class="plots-fig">${plots.map((x) => `<figure><img src="${esc(M.asset(x.image))}" alt="${esc(x.label || 'Plot')}">${x.label.trim() ? `<figcaption>${esc(x.label)}</figcaption>` : ''}</figure>`).join('')}</div>`);
    if (ev.length) p.push(`<p><span class="k">Evidence</span>${ev.map((x) => /^https?:\/\//i.test(x.url)
      ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.label || x.url)}</a>`
      : `${esc(x.label || x.url)}${x.label && x.url ? ` <code>${esc(x.url)}</code>` : ''}`).join(', ')}</p>`);
    return `<div class="st-entry st-${n.outcome}">${via}${head}${p.join('')}</div>`;
  }

  /* ---------- Markdown ---------- */
  function markdown(plan) {
    const s = collect(plan), T = s.idx.tag;
    const o = [];
    const qs = plan.questions, multiQ = qs.length > 1 || plan.studies.length > 0, up = plan.studies.length ? 1 : 0;
    const studyT = (st) => `${M.studyLabel(plan, st.id)}: ${st.title.trim() || `(untitled ${st.kind})`}`;
    o.push(`# ${plan.title || 'Untitled project'}`, '');
    if (!multiQ) { if (qs[0].text.trim()) o.push(`**Research question:** ${qs[0].text.trim()}`, ''); }
    else if (plan.studies.length) {
      const line = (q) => `${M.rqLabel(plan, q.id)}: ${q.text.trim() || '(not written yet)'}`;
      plan.studies.forEach((st) => { o.push(`- **${studyT(st)}**`); M.questionsOf(plan, st.id).forEach((q) => o.push(`  - ${line(q)}`)); });
      M.questionsOf(plan, null).forEach((q) => o.push(`- ${line(q)}`));
      o.push('');
    } else { o.push('**Research questions:**', ''); qs.forEach((q, i) => o.push(`${i + 1}. ${q.text.trim() || '(not written yet)'}`)); o.push(''); }
    if (plan.context.trim()) o.push(plan.context.trim(), '');
    o.push(`_${s.stats.total} hypotheses · ${s.stats.tested} tested · ${s.stats.running} running · ${s.stats.planned} planned${s.stats.abandoned ? ` · ${s.stats.abandoned} abandoned` : ''} — written ${D(new Date().toISOString())} with Research Tree_`, '');

    if (s.answers.length) {
      o.push(`## ${s.answers.length > 1 ? 'Answers' : 'The answer'}`, '');
      s.answers.forEach((n) => o.push(`- **${T(n.id, 'C')}**${multiQ ? ` (${M.rqLabel(plan, M.rqOf(plan, n))})` : ''} — ${n.conclusion.trim() || '(final conclusion not written)'}`));
      o.push('');
    }
    o.push('## What we have learned', '');
    if (s.conclusions.length) s.conclusions.forEach((n) => o.push(`- **${T(n.id, 'C')}** — ${n.conclusion.trim()}`));
    else o.push('_No conclusions yet._');
    o.push('');

    o.push('## The story', '');
    let inStudy = null;
    for (const q of qs) {
     const all = s.chapters.filter((c) => c.rq === q.id), multi = all.length > 1;
     const chs = all.filter((c) => c.entries.length);
     if (chs.length && (q.study || null) !== inStudy) {
       inStudy = q.study || null;
       o.push(`### ${inStudy ? studyT(M.study(plan, inStudy)) : 'Other research questions'}`, '');
     }
     if (chs.length && multiQ) o.push(`${'#'.repeat(3 + up)} ${M.rqLabel(plan, q.id)}: ${q.text.trim() || '(not written yet)'}`, '');
     for (const ch of chs) {
      if (multi) o.push(`${'#'.repeat(3 + up + (multiQ ? 1 : 0))} Line of inquiry ${T(ch.root.id)}`, '');
      for (const e of ch.entries) {
        const n = e.n, t = n.test;
        if (e.kind === 'final') {
          o.push(`${'#'.repeat(3 + up + (multi ? 1 : 0) + (multiQ ? 1 : 0))} ${T(n.id, 'C')} — Final conclusion`, '');
          if (e.via.length) o.push(`_Because ${viaText(e.via, T)}._`, '');
          o.push(n.conclusion.trim() || '_(not written)_', '');
          continue;
        }
        o.push(`${'#'.repeat(3 + up + (multi ? 1 : 0) + (multiQ ? 1 : 0))} ${T(n.id)} — ${n.hypothesis.trim() || '(hypothesis not written)'}`, '');
        if (e.via.length) o.push(`_Because ${viaText(e.via, T)}._`, '');
        if (e.kind === 'abandoned') { o.push(`**Set aside.** ${sentence(n.notes || n.conclusion)}`.trim(), ''); continue; }
        if (t.method.trim()) o.push(`**Test ${T(n.id, 'T')}:** ${sentence(t.method)}`, '');
        if (t.prediction.trim()) {
          const crit = [t.supportedIf.trim() && `supported if ${t.supportedIf.trim()}`, t.refutedIf.trim() && `refuted if ${t.refutedIf.trim()}`].filter(Boolean).join('; ');
          o.push(`**Prediction:** ${sentence(t.prediction)}${crit ? ` (${crit})` : ''} ${t.lockedAt ? `_Locked ${D(t.lockedAt)}._` : '_Not locked before the result._'}`, '');
        }
        if (n.confidence != null) o.push(`**Confidence before:** ${n.confidence} %`, '');
        o.push(`**Result:** ${M.OUTCOME_LABEL[n.outcome]}${n.concludedAt ? ` (${D(n.concludedAt)})` : ''}`, '');
        if (n.conclusion.trim()) o.push(`**${T(n.id, 'C')}:** ${n.conclusion.trim()}`, '');
        const ev = n.evidence.filter((x) => x.label.trim() || x.url.trim() || x.image);
        if (ev.length) o.push(`**Evidence:** ${ev.map((x) => (x.image ? `${x.label || 'Plot'} (plot in the project file)` : x.url ? `[${x.label || x.url}](${x.url})` : x.label)).join(', ')}`, '');
      }
     }
    }

    o.push('## Where we are now', '');
    if (s.open.length) s.open.forEach(({ n }) => {
      const t = n.test;
      o.push(`- **${T(n.id)}** — ${n.hypothesis.trim() || '(hypothesis not written yet)'} _(${statusWord(n)})_`);
      if (t.method.trim()) o.push(`  - Test: ${sentence(t.method)}`);
      if (t.prediction.trim()) o.push(`  - Prediction: ${sentence(t.prediction)} ${t.lockedAt ? `_(locked ${D(t.lockedAt)})_` : '_(not locked yet)_'}`);
      if (t.estimate.trim()) o.push(`  - Estimate: ${t.estimate.trim()}`);
    });
    else o.push('_Nothing open._');
    o.push('');

    if (s.notTaken.length) {
      o.push('## Prepared but not needed', '');
      s.notTaken.forEach(({ n, via, branch }) => o.push(`- **${T(n.id)}** — ${n.hypothesis.trim()} _(would have followed if ${T(via.id)} had been ${branch})_`));
      o.push('');
    }
    if (s.calibration.total) {
      o.push('## Confidence and results', '');
      s.calibration.bands.forEach((b) => o.push(`- **${b.name}:** ${b.supported} of ${b.n} supported (${Math.round((b.supported / b.n) * 100)} %; average confidence ${b.expected} %)`));
      o.push('');
    }
    if (s.flags.length) {
      o.push('## Notes on the record', '');
      s.flags.forEach((f) => o.push(`- **${T(f.n.id)}**: ${f.text}.`));
      o.push('');
    }
    return o.join('\n');
  }

  let host = null, h = null;
  function init(handlers) {
    h = handlers;
    host = document.getElementById('story');
    host.addEventListener('click', (e) => {
      const a = e.target.closest('[data-goto]');
      if (!a) return;
      e.preventDefault();
      h.showInTree(a.dataset.goto);
    });
  }
  function render() { host.innerHTML = html(h.getPlan()); }

  RT.story = { init, render, html, markdown, collect };
})(window.RT);
