/* Research Tree — the example plan (also in examples/greenhouse.research.json). */
(function (RT) {
  'use strict';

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
          estimate: '1 week, borrowed PAR meter',
          lockedAt: '2026-09-01T08:12:00.000Z',
        },
        status: 'done', outcome: 'refuted', concludedAt: '2026-09-09T16:40:00.000Z',
        conclusion: 'Light is not the cause: the DLI was within 3 % between the two greenhouses on all five days.',
        evidence: [{ label: 'PAR log', url: 'data/par-log-2026-09.csv' }],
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
          estimate: '2 weeks, lab fee €120',
          lockedAt: '2026-09-10T09:05:00.000Z',
        },
        status: 'done', outcome: 'supported', concludedAt: '2026-09-24T14:20:00.000Z',
        conclusion: 'Plants in B are nitrogen-deficient: soil nitrate is 41 % lower and SPAD readings 18 % lower (p = 0.003). P, K and pH do not differ.',
        conclusionBox: true,
        evidence: [{ label: 'Soil lab report', url: 'reports/soil-lab-2026-09.pdf' }],
      }),
      node('ex-clog', 4, 'ex-nitrogen', 'supported', {
        hypothesis: 'The fertigation line in B delivers less fertiliser because its emitters are partly clogged.',
        confidence: 65,
        test: {
          method: 'Measure the flow of every emitter in both greenhouses over 10 minutes; inspect the filters.',
          prediction: 'Mean emitter flow in B is at least 20 % below A, with visibly clogged emitters.',
          supportedIf: 'flow in B is ≥ 20 % lower and clogged emitters are found',
          refutedIf: 'flow in B is within 5 % of A',
          estimate: '2 days',
          lockedAt: '2026-09-28T07:50:00.000Z',
        },
        status: 'running',
        comments: [{ id: 'ex-c1', author: 'Supervisor', at: '2026-09-29T10:15:00.000Z', resolved: false,
          text: 'Check the dosing pump settings first: it takes ten minutes and could explain everything.' }],
      }),
      node('ex-leach', 5, 'ex-nitrogen', 'supported', {
        hypothesis: 'B\'s watering schedule over-waters the pots and washes the nitrogen out.',
        links: [{ from: 'ex-clog', branch: 'refuted' }],
        test: {
          method: 'Collect and weigh the drainage water from 6 pots per greenhouse for a week, and test its nitrate.',
          prediction: 'More drainage, and more nitrate in it, in B than in A.',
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
          estimate: '2 weeks, two data loggers',
        },
        status: 'running',
      }),
    ];

    const plan = {
      format: 'research-tree', version: 3,
      title: 'Slow tomatoes in greenhouse B',
      questions: [
        { id: 'q1', text: 'Why do tomato plants in greenhouse B grow more slowly than in greenhouse A?' },
        { id: 'q-spring', text: 'Can greenhouse B take the early lettuce crop next spring?' },
      ],
      context: 'Same variety, sown the same week in both greenhouses. By week 6, plants in B are about 25 % shorter, with paler leaves. We want the cause before the next crop is planted in March.',
      createdAt: '2026-08-28T09:00:00.000Z', updatedAt: '2026-09-28T08:00:00.000Z',
      seq: nodes.length, nodes: {},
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
    plan.snapshots = [{ id: 'ex-s1', name: 'Plan at kick-off', at: '2026-09-02T17:00:00.000Z', data: { title: plan.title, questions: plan.questions.slice(0, 1), context: plan.context, nodes: before } }];
    return RT.model.normalize(plan);
  };
})(window.RT);
