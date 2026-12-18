/* Research Tree — the example plans: a short one here (also in
 * examples/greenhouse.research.json), the others in example-*.js. Each is
 * listed in RT.examples, which the Example button offers. */
(function (RT) {
  'use strict';

  /* The example's plots, drawn as small SVG charts. */
  const plot = (svg) => 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
  const SVG_HEAD = (w, h) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Helvetica, Arial, sans-serif"><rect width="${w}" height="${h}" fill="#fff"/>`;
  function barChart() {
    const bars = [['A', 31.4, '#4a6fa5'], ['B', 18.5, '#c2413b']];
    let o = SVG_HEAD(420, 260) + '<text x="210" y="24" font-size="14" font-weight="700" text-anchor="middle" fill="#222">Soil nitrate (mg/kg), mean of 6 pots</text>';
    o += '<line x1="60" y1="220" x2="380" y2="220" stroke="#333"/><line x1="60" y1="40" x2="60" y2="220" stroke="#333"/>';
    for (const v of [0, 10, 20, 30]) { const y = 220 - v * 5.2; o += `<line x1="56" y1="${y}" x2="380" y2="${y}" stroke="#e5e5e5"/><text x="50" y="${y + 4}" font-size="11" text-anchor="end" fill="#555">${v}</text>`; }
    bars.forEach(([k, v, c], i) => {
      const x = 120 + i * 140, hh = v * 5.2;
      o += `<rect x="${x}" y="${220 - hh}" width="80" height="${hh}" fill="${c}"/><line x1="${x + 40}" y1="${220 - hh - 12}" x2="${x + 40}" y2="${220 - hh + 12}" stroke="#222"/>`;
      o += `<text x="${x + 40}" y="${220 - hh - 18}" font-size="12" text-anchor="middle" fill="#222">${v}</text><text x="${x + 40}" y="240" font-size="13" text-anchor="middle" fill="#222">Greenhouse ${k}</text>`;
    });
    return o + '<text x="370" y="60" font-size="12" text-anchor="end" fill="#c2413b">−41 %, p = 0.003</text></svg>';
  }
  function lineChart() {
    const A = [14.2, 15.1, 13.8, 16.0, 14.9], B = [13.9, 14.8, 13.5, 15.7, 14.6];
    const X = (i) => 70 + i * 75, Y = (v) => 220 - (v - 10) * 25;
    let o = SVG_HEAD(420, 260) + '<text x="210" y="24" font-size="14" font-weight="700" text-anchor="middle" fill="#222">Daily light integral (mol/m²/day)</text>';
    o += '<line x1="60" y1="220" x2="390" y2="220" stroke="#333"/><line x1="60" y1="40" x2="60" y2="220" stroke="#333"/>';
    for (const v of [10, 12, 14, 16]) o += `<line x1="56" y1="${Y(v)}" x2="390" y2="${Y(v)}" stroke="#e5e5e5"/><text x="50" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="#555">${v}</text>`;
    for (const [d, c, k] of [[A, '#4a6fa5', 'A'], [B, '#c2413b', 'B']]) {
      o += `<polyline fill="none" stroke="${c}" stroke-width="2.5" points="${d.map((v, i) => X(i) + ',' + Y(v)).join(' ')}"/>`;
      o += d.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="3.5" fill="${c}"/>`).join('');
      o += `<text x="${X(4) + 10}" y="${Y(d[4]) + (k === 'A' ? -6 : 14)}" font-size="12" fill="${c}">${k}</text>`;
    }
    for (let i = 0; i < 5; i++) o += `<text x="${X(i)}" y="238" font-size="11" text-anchor="middle" fill="#555">Day ${i + 1}</text>`;
    return o + '</svg>';
  }

  RT.exampleKit = { plot, SVG_HEAD };

  RT.example = function () {
    // normalize() below fills every field left out here.
    const node = (id, seq, parentId, branch, o) =>
      Object.assign({ id, parentId, branch, seq, createdAt: '2026-08-28T09:00:00.000Z' }, o);

    const nodes = [
      node('ex-light', 1, null, null, {
        hypothesis: 'Plants in greenhouse B receive less light than plants in A.',
        confidence: 60,
        test: {
          method: 'Measure photosynthetically active radiation (PAR) at canopy height in both greenhouses, every hour from 8:00 to 18:00, for 5 days.',
          prediction: 'The daily light integral (DLI) in B is at least 15 % lower than in A.',
          supportedIf: 'DLI in B is ≥ 15 % lower on at least 4 of the 5 days',
          refutedIf: 'DLI differs by less than 5 %',
          estimate: '1 week, borrowed PAR meter', start: '2026-09-01', end: '2026-09-07',
          lockedAt: '2026-09-01T08:12:00.000Z',
        },
        status: 'done', outcome: 'refuted', concludedAt: '2026-09-09T16:40:00.000Z',
        conclusion: 'Light is not the cause: the DLI was within 3 % between the two greenhouses on all five days.',
        evidence: [{ label: 'PAR log', url: 'data/par-log-2026-09.csv' }, { label: 'Daily light integral, 5 days', url: '', image: 'img-ex-dli' }],
      }),
      node('ex-shade', 2, 'ex-light', 'supported', {
        hypothesis: 'Shade from the new storage shed cuts the morning light in B.',
        test: { method: 'Map the shed\'s shadow on the greenhouse every 30 minutes on a clear morning.' },
      }),
      node('ex-nitrogen', 3, 'ex-light', 'refuted', {
        hypothesis: 'Plants in B are short of nitrogen.',
        confidence: 70,
        test: {
          method: 'Soil test (N, P, K, pH) from 6 pots per greenhouse; leaf chlorophyll with a SPAD meter on 20 plants in each.',
          prediction: 'Lower soil nitrate and lower SPAD readings in B.',
          supportedIf: 'nitrate in B is ≥ 30 % lower and SPAD is lower (t-test, p < 0.05)',
          refutedIf: 'no difference in nitrate or SPAD',
          estimate: '2 weeks, lab fee €120', start: '2026-09-10', end: '2026-09-23',
          lockedAt: '2026-09-10T09:05:00.000Z',
        },
        status: 'done', outcome: 'supported', concludedAt: '2026-09-24T14:20:00.000Z',
        conclusion: 'Plants in B are nitrogen-deficient: soil nitrate is 41 % lower and SPAD readings 18 % lower (p = 0.003). P, K and pH do not differ.',
        conclusionBox: true,
        evidence: [{ label: 'Soil lab report', url: 'reports/soil-lab-2026-09.pdf' }, { label: 'Soil nitrate, greenhouse A vs B', url: '', image: 'img-ex-nitrate' }],
        milestone: true,
      }),
      node('ex-clog', 4, 'ex-nitrogen', 'supported', {
        hypothesis: 'The fertigation line in B delivers less fertiliser because its emitters are partly clogged.',
        confidence: 65,
        test: {
          method: 'Measure the flow of every emitter in both greenhouses over 10 minutes; inspect the filters.',
          prediction: 'Mean emitter flow in B is at least 20 % below A, with visibly clogged emitters.',
          supportedIf: 'flow in B is ≥ 20 % lower and clogged emitters are found',
          refutedIf: 'flow in B is within 5 % of A',
          estimate: '2 days', start: '2026-09-28', end: '2026-10-02',
          lockedAt: '2026-09-28T07:50:00.000Z',
        },
        status: 'running',
        comments: [{ id: 'ex-c1', author: 'Supervisor', at: '2026-09-29T10:15:00.000Z', resolved: false,
          text: 'Check the dosing pump settings first: it takes ten minutes and could explain everything.' }],
      }),
      node('ex-leach', 5, 'ex-nitrogen', 'supported', {
        hypothesis: 'B\'s watering schedule over-waters the pots and washes the nitrogen out.',
        links: [{ from: 'ex-clog', branch: 'refuted' }],
        requires: [{ id: 'ex-clog', need: 'done' }],
        test: {
          method: 'Collect and weigh the drainage water from 6 pots per greenhouse for a week, and test its nitrate.',
          prediction: 'More drainage, and more nitrate in it, in B than in A.',
          start: '2026-10-12', end: '2026-10-23',
        },
      }),
      node('ex-root', 6, null, null, {
        hypothesis: 'A soil-borne root disease slows growth in B.',
        confidence: 20,
        test: { method: 'Uproot 5 plants per greenhouse and inspect the roots; send samples to the plant clinic if lesions are found.' },
        status: 'abandoned',
        notes: 'A quick inspection of 5 plants showed healthy white roots. Revisit if the nitrogen line of inquiry fails.',
      }),
      // a second research question, studied at the same time: its hypotheses are Q2·H1, Q2·H1.1…
      node('ex-heat', 7, null, null, {
        rq: 'q-spring',
        hypothesis: 'Greenhouse B stays warm enough overnight for lettuce sown in February.',
        confidence: 70,
        test: {
          method: 'Log the air temperature at bench height in B every 15 minutes through two weeks of January.',
          prediction: 'The night minimum stays above 5 °C on every night.',
          supportedIf: 'no night below 5 °C', refutedIf: 'two or more nights below 2 °C',
          estimate: '2 weeks, two data loggers', start: '2027-01-05', end: '2027-01-19',
        },
        milestone: true,
        status: 'running',
      }),
    ];

    const plan = {
      format: 'research-tree', version: 6,
      title: 'Slow tomatoes in greenhouse B',
      // what will be answered together: a paper on the slow tomatoes, a study for the spring crop
      studies: [
        { id: 'ex-paper', kind: 'paper', title: 'Why tomatoes lag behind in greenhouse B' },
        { id: 'ex-study', kind: 'study', title: 'Getting greenhouse B ready for spring' },
      ],
      questions: [
        { id: 'q1', study: 'ex-paper', text: 'Why do tomato plants in greenhouse B grow more slowly than in greenhouse A?' },
        { id: 'q-spring', study: 'ex-study', text: 'Can greenhouse B take the early lettuce crop next spring?' },
      ],
      context: 'Same variety, sown the same week in both greenhouses. By week 6, plants in B are about 25 % shorter, with paler leaves. We want the cause before the next crop is planted in March.',
      createdAt: '2026-08-28T09:00:00.000Z', updatedAt: '2026-09-28T08:00:00.000Z',
      seq: nodes.length, nodes: {},
      // the rest of the calendar: tasks, writing, talks, deadlines
      events: [
        { id: 'ex-e1', kind: 'meeting', title: 'Kick-off with the grower', start: '2026-08-31', end: '2026-08-31', done: true },
        { id: 'ex-e2', kind: 'task', title: 'Borrow the PAR meter from the plant lab', start: '2026-08-27', end: '2026-08-28', done: true },
        { id: 'ex-e3', kind: 'task', title: 'Order new emitters and filters for B', start: '2026-10-05', end: '2026-10-09', requires: [{ id: 'ex-clog', need: 'supported' }] },
        { id: 'ex-e4', kind: 'writing', title: 'Interim report for the grower', start: '2026-11-30', end: '2026-12-18', requires: [{ id: 'ex-nitrogen', need: 'done' }, { id: 'ex-clog', need: 'done' }],
          notes: 'What we know so far: the light is fine, B is short of nitrogen; why is still open.' },
        { id: 'ex-e5', kind: 'presentation', title: 'Department seminar talk', start: '2027-01-15', end: '2027-01-15', milestone: true, requires: [{ id: 'ex-e4', need: 'done' }] },
        { id: 'ex-e6', kind: 'deadline', title: 'Next crop planted', start: '2027-03-01', end: '2027-03-01', milestone: true },
      ],
      assets: { 'img-ex-nitrate': plot(barChart()), 'img-ex-dli': plot(lineChart()) },
    };
    nodes.forEach((n) => { plan.nodes[n.id] = n; });

    // A snapshot of the plan at kick-off, before any result: History compares it with now.
    const before = {};
    for (const n of nodes) {
      if (n.id === 'ex-clog' || n.id === 'ex-leach' || n.id === 'ex-heat') continue;
      before[n.id] = Object.assign({}, n, {
        status: 'planned', outcome: null, conclusion: '', concludedAt: null, evidence: [], notes: '', comments: undefined,
        test: Object.assign({}, n.test, { lockedAt: null }),
      });
    }
    before['ex-light'].test = Object.assign({}, before['ex-light'].test, { lockedAt: '2026-09-01T08:12:00.000Z' });
    before['ex-light'].status = 'running';
    before['ex-nitrogen'].test = Object.assign({}, before['ex-nitrogen'].test, { prediction: 'Lower soil nitrate in B.', supportedIf: '', refutedIf: '' });
    before['ex-nitrogen'].confidence = 50;
    plan.snapshots = [{ id: 'ex-s1', name: 'Plan at kick-off', at: '2026-09-02T17:00:00.000Z', data: { title: plan.title, studies: plan.studies.slice(0, 1), questions: plan.questions.slice(0, 1), context: plan.context, nodes: before } }];
    return RT.model.normalize(plan);
  };

  RT.examples = [{
    id: 'greenhouse', make: RT.example,
    title: 'Slow tomatoes in greenhouse B',
    blurb: 'A short horticulture study: why one greenhouse grows slower tomatoes. Small, to see how everything works.',
  }];
})(window.RT);
