/* Research Tree — a second example: aerosol–cloud–radiation interactions in
 * marine stratocumulus, a PhD project with satellite analyses, ship tracks and
 * large-eddy simulations, in a paper and a modelling study (also in examples/aerosol-clouds.research.json).
 * The numbers are made up for the example. */
(function (RT) {
  'use strict';

  const { plot, SVG_HEAD } = RT.exampleKit;
  const AXES = (x0, y0, x1, y1) => `<line x1="${x0}" y1="${y1}" x2="${x1}" y2="${y1}" stroke="#333"/><line x1="${x0}" y1="${y0}" x2="${x0}" y2="${y1}" stroke="#333"/>`;

  /* ln Nd against ln aerosol index, binned, with the fitted line */
  function ndChart() {
    const pts = [[-2.4, 3.62], [-2.0, 3.79], [-1.6, 3.94], [-1.2, 4.12], [-0.8, 4.27], [-0.4, 4.46], [0.0, 4.61], [0.4, 4.80], [0.8, 4.93]];
    const X = (v) => 70 + (v + 2.6) * 85, Y = (v) => 220 - (v - 3.4) * 105;
    let o = SVG_HEAD(420, 260) + '<text x="210" y="24" font-size="14" font-weight="700" text-anchor="middle" fill="#222">Droplet number vs aerosol, SE Pacific</text>' + AXES(60, 40, 395, 220);
    for (const v of [3.5, 4.0, 4.5, 5.0]) o += `<line x1="56" y1="${Y(v)}" x2="395" y2="${Y(v)}" stroke="#e5e5e5"/><text x="50" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="#555">${v.toFixed(1)}</text>`;
    for (const v of [-2, -1, 0]) o += `<text x="${X(v)}" y="236" font-size="11" text-anchor="middle" fill="#555">${v}</text>`;
    o += `<line x1="${X(-2.5)}" y1="${Y(3.56)}" x2="${X(0.9)}" y2="${Y(4.99)}" stroke="#c2413b" stroke-width="2" stroke-dasharray="5 4"/>`;
    o += pts.map(([a, b]) => `<line x1="${X(a)}" y1="${Y(b) - 8}" x2="${X(a)}" y2="${Y(b) + 8}" stroke="#4a6fa5"/><circle cx="${X(a)}" cy="${Y(b)}" r="4" fill="#4a6fa5"/>`).join('');
    o += '<text x="210" y="254" font-size="11.5" text-anchor="middle" fill="#333">ln aerosol index</text><text x="16" y="130" font-size="11.5" text-anchor="middle" fill="#333" transform="rotate(-90 16 130)">ln Nd (cm⁻³)</text>';
    return o + '<text x="380" y="62" font-size="12" text-anchor="end" fill="#c2413b">slope 0.42 (0.36–0.48)</text></svg>';
  }

  /* LWP susceptibility by precipitation state */
  function lwpChart() {
    const bars = [['Not raining', -0.31, '#4a6fa5'], ['Raining', 0.18, '#2e8b57'], ['All', -0.12, '#858b94']];
    const Y = (v) => 130 - v * 200;
    let o = SVG_HEAD(420, 260) + '<text x="210" y="24" font-size="14" font-weight="700" text-anchor="middle" fill="#222">LWP susceptibility, d ln LWP / d ln Nd</text>' + AXES(60, 40, 395, 220);
    for (const v of [-0.4, -0.2, 0, 0.2]) o += `<line x1="56" y1="${Y(v)}" x2="395" y2="${Y(v)}" stroke="${v === 0 ? '#999' : '#e5e5e5'}"/><text x="50" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="#555">${v.toFixed(1)}</text>`;
    bars.forEach(([k, v, c], i) => {
      const x = 95 + i * 100, y = Math.min(Y(v), Y(0)), hh = Math.abs(Y(v) - Y(0));
      o += `<rect x="${x}" y="${y}" width="60" height="${hh}" fill="${c}"/><line x1="${x + 30}" y1="${Y(v) - 10}" x2="${x + 30}" y2="${Y(v) + 10}" stroke="#222"/>`;
      o += `<text x="${x + 30}" y="${v < 0 ? Y(v) + 26 : Y(v) - 16}" font-size="12" text-anchor="middle" fill="#222">${v > 0 ? '+' : ''}${v.toFixed(2)}</text><text x="${x + 30}" y="${Y(0) - (v < 0 ? 6 : -16)}" font-size="11.5" text-anchor="middle" fill="#333">${k}</text>`;
    });
    return o + '</svg>';
  }

  /* cloud albedo against Nd in three LWP bins, with the Twomey slope */
  function albedoChart() {
    const nd = [25, 50, 100, 200, 400], X = (v) => 70 + (Math.log(v / 20) / Math.log(25)) * 310, Y = (v) => 220 - (v - 0.2) * 350;
    const bins = [['LWP 40–60 g/m²', [0.30, 0.34, 0.39, 0.44, 0.49], '#9ab3d6'], ['80–100', [0.42, 0.47, 0.52, 0.57, 0.61], '#4a6fa5'], ['120–160', [0.51, 0.56, 0.61, 0.65, 0.69], '#1f3b66']];
    let o = SVG_HEAD(420, 260) + '<text x="210" y="24" font-size="14" font-weight="700" text-anchor="middle" fill="#222">Cloud albedo vs Nd, at fixed LWP</text>' + AXES(60, 40, 395, 220);
    for (const v of [0.3, 0.4, 0.5, 0.6, 0.7]) o += `<line x1="56" y1="${Y(v)}" x2="395" y2="${Y(v)}" stroke="#e5e5e5"/><text x="50" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="#555">${v.toFixed(1)}</text>`;
    for (const v of nd) o += `<text x="${X(v)}" y="236" font-size="11" text-anchor="middle" fill="#555">${v}</text>`;
    bins.forEach(([k, a, c], i) => {
      o += `<polyline fill="none" stroke="${c}" stroke-width="2.5" points="${a.map((v, j) => X(nd[j]) + ',' + Y(v)).join(' ')}"/>` + a.map((v, j) => `<circle cx="${X(nd[j])}" cy="${Y(v)}" r="3.5" fill="${c}"/>`).join('');
      o += `<text x="80" y="${58 + i * 15}" font-size="11" fill="${c}">— ${k}</text>`;
    });
    return o + '<text x="210" y="254" font-size="11.5" text-anchor="middle" fill="#333">Nd (cm⁻³, log scale)</text></svg>';
  }

  function aci() {
    const node = (id, seq, parentId, branch, o) =>
      Object.assign({ id, parentId, branch, seq, createdAt: '2026-08-20T09:00:00.000Z' }, o);

    const nodes = [
      node('aci-twomey', 1, null, null, {
        hypothesis: 'More aerosol means more cloud droplets: the droplet number concentration (Nd) of marine stratocumulus rises with the aerosol available as cloud condensation nuclei.',
        confidence: 85,
        test: {
          method: 'Regress MODIS-retrieved Nd (single-layer liquid clouds, filtered for broken and heterogeneous scenes) on reanalysis sulfate aerosol index over the SE Pacific, 2003–2022, in 1° daily boxes.',
          prediction: 'A positive susceptibility d ln Nd / d ln AI between 0.3 and 0.8.',
          supportedIf: 'slope > 0.2, its 95 % CI excluding 0, in every season',
          refutedIf: 'slope < 0.1, or of opposite signs between seasons',
          estimate: '5 weeks, 2 TB of MODIS L2, the group workstation', start: '2026-09-01', end: '2026-10-02',
          lockedAt: '2026-09-01T09:30:00.000Z',
        },
        status: 'done', outcome: 'supported', concludedAt: '2026-10-06T15:10:00.000Z',
        conclusion: 'Nd increases with aerosol: d ln Nd / d ln AI = 0.42 (95 % CI 0.36–0.48), within 0.05 in every season. The first link of the chain holds.',
        conclusionBox: true, milestone: true,
        evidence: [{ label: 'Susceptibility code', url: 'code/susceptibility.py' }, { label: 'ln Nd vs ln aerosol index, binned', url: '', image: 'img-aci-nd' }],
      }),
      node('aci-lwp', 2, 'aci-twomey', 'supported', {
        hypothesis: 'Clouds with more droplets hold less liquid water (LWP), because smaller droplets evaporate faster and entrain more dry air: the adjustment offsets part of the brightening.',
        confidence: 55,
        test: {
          method: 'Compute d ln LWP / d ln Nd from the same boxes, split by precipitation state (CloudSat rain flag) and free-tropospheric humidity.',
          prediction: 'Negative overall; negative in non-raining clouds and positive in raining ones (drizzle suppression).',
          supportedIf: 'non-raining slope < −0.1 and raining slope > 0',
          refutedIf: 'slope ≥ 0 in non-raining clouds',
          estimate: '4 weeks', start: '2026-10-07', end: '2026-11-06',
          lockedAt: '2026-10-07T10:00:00.000Z',
        },
        status: 'done', outcome: 'supported', concludedAt: '2026-11-10T11:45:00.000Z',
        conclusion: 'LWP falls with Nd in non-raining clouds (−0.31 ± 0.05) and rises in raining ones (+0.18 ± 0.07); overall −0.12, so how often clouds rain sets the sign of the adjustment.',
        evidence: [{ label: 'LWP susceptibility by precipitation state', url: '', image: 'img-aci-lwp' }],
        comments: [{ id: 'aci-c1', author: 'Co-author (remote sensing)', at: '2026-11-12T09:20:00.000Z', resolved: true,
          text: 'Part of a negative slope can come from retrieval errors: an Nd error that is anti-correlated with LWP. Worth a natural experiment before we trust the number.' }],
      }),
      node('aci-albedo', 3, 'aci-twomey', 'supported', {
        hypothesis: 'At fixed LWP, cloud albedo rises with Nd as the Twomey effect predicts (d albedo / d ln Nd ≈ albedo (1 − albedo) / 3).',
        confidence: 80,
        test: {
          method: 'Bin CERES SSF cloud albedo by LWP and Nd; compare the slope in each LWP bin with the Twomey expectation.',
          prediction: 'Slopes within 25 % of the expectation in each LWP bin.',
          supportedIf: 'every bin within 25 %', refutedIf: 'any bin off by more than 50 %',
          estimate: '2 weeks', start: '2026-10-12', end: '2026-10-23',
          lockedAt: '2026-10-12T08:40:00.000Z',
        },
        status: 'done', outcome: 'supported', concludedAt: '2026-10-28T16:00:00.000Z',
        conclusion: 'At fixed LWP the albedo slope is 0.93 to 1.08 times the Twomey expectation in all three LWP bins: the brightening per droplet is as theory says.',
        evidence: [{ label: 'Albedo vs Nd at fixed LWP', url: '', image: 'img-aci-albedo' }],
      }),
      node('aci-saturate', 4, 'aci-twomey', 'refuted', {
        hypothesis: 'The Nd response is hidden by retrieval saturation in thick clouds, not absent.',
        test: { method: 'Repeat the regression with optically thin clouds only (τ < 15), where the retrieval does not saturate.' },
      }),
      node('aci-tracks', 5, 'aci-lwp', 'supported', {
        hypothesis: 'The negative LWP response is physical, not an artefact of retrieval errors or of meteorology that drives both aerosol and clouds: it is also found in ship tracks.',
        confidence: 60,
        test: {
          method: 'Detect ship tracks in MODIS 2.1 µm imagery (2010–2022), pair each with the untouched cloud beside it, and compute the LWP change in non-raining scenes.',
          prediction: 'LWP in tracks lower than beside them in non-raining scenes, by a slope close to −0.3.',
          supportedIf: 'mean track slope < −0.15, CI excluding 0',
          refutedIf: 'track slope ≥ 0',
          estimate: '5 weeks, track detection model to train', start: '2026-11-16', end: '2026-12-18',
          lockedAt: '2026-11-16T09:00:00.000Z',
        },
        requires: [{ id: 'aci-lwp', need: 'done' }],
        status: 'running', milestone: true,
        notes: '1 840 tracks detected so far; about a third in raining scenes.',
        comments: [{ id: 'aci-c2', author: 'Supervisor', at: '2026-11-25T14:30:00.000Z', resolved: false,
          text: 'Ship tracks only show up in clouds that are thin and clean enough. Compare their LWP and Nd distributions with the regional ones before you generalise.' }],
      }),
      node('aci-fraction', 6, null, null, {
        rq: 'q-cover',
        hypothesis: 'More aerosol increases cloud cover by suppressing drizzle, which keeps closed-cell stratocumulus from breaking up into open cells.',
        confidence: 45,
        test: {
          method: 'Track cloud scenes in geostationary (GOES) imagery for 24 h, and compare how often closed cells turn open at high and low initial Nd, with meteorology matched.',
          prediction: 'Closed-to-open transitions at least 30 % less frequent in the top Nd tercile than in the bottom one.',
          supportedIf: 'a reduction ≥ 30 %, CI excluding 0', refutedIf: 'no difference (within ±10 %)',
          estimate: '6 weeks', start: '2027-01-11', end: '2027-02-19',
        },
        requires: [{ id: 'aci-twomey', need: 'supported' }],
      }),
      // the modelling study: what a model says, with the observations as the target
      node('aci-les', 7, null, null, {
        rq: 'q-les',
        hypothesis: 'A large-eddy simulation of a stratocumulus case reproduces the observed LWP susceptibility within its uncertainty.',
        confidence: 50,
        test: {
          method: 'Six LES runs of a nocturnal stratocumulus case (two meteorologies × three CCN levels: 50, 100, 200 cm⁻³), 24 h each; compute d ln LWP / d ln Nd as in the observations.',
          prediction: 'Non-raining slope between −0.4 and −0.2.',
          supportedIf: 'within the observed 95 % range', refutedIf: 'of the opposite sign',
          estimate: '200 000 core-hours, 2 months', start: '2027-02-01', end: '2027-03-26',
        },
        requires: [{ id: 'aci-lwp', need: 'done' }, { id: 'aci-e3', need: 'done' }],
      }),
      node('aci-domain', 8, 'aci-les', 'refuted', {
        hypothesis: 'The LES misses the response because its domain is too small for the mesoscale organisation of the clouds.',
        test: { method: 'Rerun the two extreme CCN cases on a domain 4 × larger (40 km).' },
      }),
      node('aci-erf', 9, 'aci-les', 'supported', {
        hypothesis: 'The regional radiative forcing from aerosol–cloud interactions over the SE Pacific is between −1.5 and −0.5 W/m², with the LWP adjustment offsetting a quarter to a half of the Twomey brightening.',
        test: {
          method: 'Combine the observed and simulated susceptibilities with the change in aerosol since 1850 (from a reanalysis-constrained emission inventory) and CERES radiation, with a Monte Carlo over all uncertainties.',
          prediction: 'ERFaci between −1.5 and −0.5 W/m²; adjustment offset 25–50 %.',
        },
      }),
      // final conclusions: where a pathway ends with an answer to its question
      node('aci-answer', 10, 'aci-albedo', 'supported', {
        final: true,
        hypothesis: 'More aerosol brightens the deck, partly offset by thinner clouds.',
        conclusion: 'For non-raining clouds, more aerosol brightens marine stratocumulus as the Twomey effect predicts, and the loss of liquid water takes back about a third of it. The ship tracks (H1.1a.1) still have to confirm the size of that offset.',
      }),
      node('aci-obs-only', 11, 'aci-domain', 'refuted', {
        final: true,
        conclusion: 'The LES cannot reproduce the response even on a larger domain: the forcing is estimated from the observations alone, with the model left out.',
      }),
    ];

    const plan = {
      format: 'research-tree', version: 6,
      title: 'Aerosol effects on marine stratocumulus',
      // the level above the questions (optional): a paper with two of them, and a modelling study
      studies: [
        { id: 'st-obs', kind: 'paper', title: 'What satellites and ship tracks say about the cloud response' },
        { id: 'st-les', kind: 'study', title: 'Simulating the response, and its radiative forcing' },
      ],
      questions: [
        { id: 'q-aci', study: 'st-obs', text: 'How much does more aerosol brighten marine stratocumulus once the clouds’ liquid water has adjusted?' },
        { id: 'q-cover', study: 'st-obs', text: 'Does more aerosol also make the cloud deck last longer, and so cover more ocean?' },
        { id: 'q-les', study: 'st-les', text: 'Can a large-eddy simulation reproduce the observed cloud response well enough to estimate the radiative forcing?' },
      ],
      context: 'PhD project, year 1. Aerosols seed cloud droplets: more aerosol gives more, smaller droplets and brighter clouds (the Twomey effect). How the clouds’ liquid water path and cover then adjust is the largest uncertainty in the aerosol radiative forcing of climate. Region: SE Pacific stratocumulus deck. Data: MODIS, CERES and CloudSat retrievals, ship tracks, large-eddy simulations. The numbers in this example plan are made up.',
      createdAt: '2026-08-20T09:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z',
      seq: nodes.length, nodes: {},
      events: [
        { id: 'aci-e1', about: 'st-obs', kind: 'task', title: 'Download MODIS L2 and CERES SSF, SE Pacific 2003–2022', start: '2026-08-24', end: '2026-09-04', done: true },
        { id: 'aci-e2', kind: 'meeting', title: 'Thesis committee, first meeting', start: '2026-10-14', end: '2026-10-14', done: true, milestone: true,
          notes: 'Committee asked for a natural experiment (ship tracks) before the LWP result goes into a paper.' },
        { id: 'aci-e3', about: 'q-les', kind: 'deadline', title: 'HPC allocation proposal (LES runs)', start: '2026-11-20', end: '2026-11-20', done: true },
        { id: 'aci-e4', about: 'st-obs', kind: 'writing', title: 'Draft: Nd and LWP susceptibilities from satellites and ship tracks', start: '2027-01-04', end: '2027-03-12',
          requires: [{ id: 'aci-lwp', need: 'done' }, { id: 'aci-albedo', need: 'done' }, { id: 'aci-tracks', need: 'done' }] },
        { id: 'aci-e5', about: 'st-obs', kind: 'deadline', title: 'Paper submitted', start: '2027-03-31', end: '2027-03-31', milestone: true, requires: [{ id: 'aci-e4', need: 'done' }] },
        { id: 'aci-e6', about: 'q-aci', kind: 'presentation', title: 'Conference talk: ship-track LWP response', start: '2027-04-26', end: '2027-04-26', milestone: true, requires: [{ id: 'aci-tracks', need: 'done' }] },
        { id: 'aci-e7', kind: 'writing', title: 'Thesis chapter 3: cloud adjustments', start: '2027-05-03', end: '2027-06-25', requires: [{ id: 'aci-e5', need: 'done' }] },
      ],
      assets: { 'img-aci-nd': plot(ndChart()), 'img-aci-lwp': plot(lwpChart()), 'img-aci-albedo': plot(albedoChart()) },
    };
    nodes.forEach((n) => { plan.nodes[n.id] = n; });

    // The plan as proposed to the committee, before any result.
    const before = {};
    for (const n of nodes) {
      if (n.id === 'aci-tracks' || n.id === 'aci-saturate' || n.id === 'aci-domain' || n.id === 'aci-erf' || n.final) continue;
      before[n.id] = Object.assign({}, n, {
        status: 'planned', outcome: null, conclusion: '', concludedAt: null, evidence: [], notes: '', comments: undefined, conclusionBox: false,
        test: Object.assign({}, n.test, { lockedAt: null }),
      });
    }
    before['aci-twomey'].status = 'running';
    before['aci-twomey'].test = Object.assign({}, before['aci-twomey'].test, { lockedAt: '2026-09-01T09:30:00.000Z' });
    before['aci-lwp'].confidence = 65;
    before['aci-lwp'].test = Object.assign({}, before['aci-lwp'].test, { prediction: 'Negative overall.', supportedIf: 'slope < −0.1', refutedIf: 'slope ≥ 0' });
    plan.snapshots = [{ id: 'aci-s1', name: 'Thesis proposal', at: '2026-09-02T17:00:00.000Z', data: { title: plan.title, studies: plan.studies, questions: plan.questions, context: plan.context, nodes: before } }];
    return RT.model.normalize(plan);
  }

  RT.examples.push({
    id: 'aerosol-clouds', make: aci,
    title: 'Aerosol effects on marine stratocumulus',
    blurb: 'A PhD project on aerosol–cloud–radiation interactions: satellite retrievals, ship tracks and large-eddy simulations, in a paper and a modelling study, with a talk to plan.',
  });
})(window.RT);
