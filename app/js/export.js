/* Research Tree — the tree as an image for slides and documents: a plain SVG
 * (opens in PowerPoint, Keynote, Inkscape, browsers) or a PNG drawn from it.
 * Same layout as the tree view, without the empty-branch placeholders, in the
 * light palette of the normal look or in the theme chosen (themes.js). */
(function (RT) {
  'use strict';

  const M = RT.model;
  const esc = (s) => RT.util.esc(s);
  const CLASSIC = {
    bg: '#ffffff', surface: '#ffffff', line2: '#e8e4db', canvas: '#ffffff', level: '#8a9099', done: '#2e8b57', ink: '#1f2328', ink2: '#555d66', ink3: '#8a9099', line: '#d9d5cb', surface2: '#efede7',
    req: '#7c5cc4', accent: '#3b5bdb', 'accent-bg': '#ebeffc',
    planned: '#858b94', running: '#2f6fd6', supported: '#2e8b57', refuted: '#c2413b', inconclusive: '#b7791f', abandoned: '#9a9fa6',
    'planned-bg': '#f0f1f3', 'running-bg': '#e7effc', 'supported-bg': '#e4f3ea', 'refuted-bg': '#fbe9e8', 'inconclusive-bg': '#fbf1dd', 'abandoned-bg': '#f0f0f0',
  };
  const CODE = 'Menlo, Consolas, "DejaVu Sans Mono", monospace';
  const look = () => RT.theme.on(), pal = () => { const t = look(); return t ? t.pal : CLASSIC; };
  let PAL = CLASSIC, MONO = CODE, HEAD = 26, LX = 16;   // set by useFont: the colours, the ids' font, a card's head, its text's left edge
  let FONT = '', F = {};
  const simple = () => !!(RT.mode && RT.mode.simple);
  /* The hypothesis text: larger in the Simple view, where it is all a card holds. */
  let HYP = { size: 13.5, lh: 19, lines: 4 };
  function useFont(plan) {   // the plan's tree font, and the text sizes for the view
    const t = look();
    PAL = pal();
    FONT = RT.theme.fontOf(plan).css;
    MONO = t ? FONT : CODE; HEAD = (t && t.head) || 26; LX = t ? 10 : 16;
    HYP = simple() ? { size: 16.5, lh: 23, lines: 6 } : t ? t.hyp : { size: 13.5, lh: 19, lines: 4 };
    F = { hyp: `${HYP.bold || 600} ${HYP.size}px ${FONT}`, line: `12px ${FONT}`, tag: `700 11px ${MONO}`, hid: `700 ${(t && t.idSize) || 12}px ${MONO}`, badge: t ? `600 12px ${FONT}` : `700 10px ${FONT}` };
  }
  /* The hypothesis text of one card: a theme may set the questions larger, or in its titles' font. */
  function hypOf(it) {
    const t = look(), q = t && (it.kind === 'question' || it.kind === 'study');
    const h = q && it.kind === 'question' && t.hypQ && !simple() ? t.hypQ : HYP, font = q && t.titles && !RT.theme.ownFont() ? t.titles : FONT;
    return { size: h.size, lh: h.lh, lines: HYP.lines, w: h.bold || HYP.bold || 600, font, css: `${h.bold || HYP.bold || 600} ${h.size}px ${font}` };
  }
  const NOPAD = { t: 0, r: 0, b: 0, l: 0, head: 0 };
  const padOf = (it, vert) => { const t = look(); return t ? t.pad(it.kind, vert) : NOPAD; };
  const LINE_LH = 16, PAD_X = 12, DOT_R = () => (simple() ? 10 : 8);

  let ctx = null;
  function width(text, font) {
    ctx = ctx || document.createElement('canvas').getContext('2d');
    ctx.font = font;
    return ctx.measureText(text).width;
  }

  /* Greedy word wrap; the last allowed line ends with … when text is cut. */
  function wrap(text, font, w, maxLines, indent) {
    indent = indent || 0;
    const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    const lines = [];
    let line = '';
    for (const word of words) {
      const avail = lines.length ? w : w - indent;
      const t = line ? line + ' ' + word : word;
      if (!line || width(t, font) <= avail) line = t;
      else { lines.push(line); line = word; }
    }
    if (line) lines.push(line);
    if (lines.length <= maxLines) return lines;
    const cut = lines.slice(0, maxLines);
    let last = cut[maxLines - 1];
    const avail = maxLines === 1 ? w - indent : w;
    while (last.length && width(last + '…', font) > avail) last = last.slice(0, -1);
    cut[maxLines - 1] = last.replace(/\s+$/, '') + '…';
    return cut;
  }

  function content(it, plan, idx, P) {
    const side = (w) => w - 2 * LX - P.l - P.r;   // the width of a theme's text
    const inner = look() ? side(RT.tree.CARD_W) : RT.tree.CARD_W - 4 - PAD_X * 2, HO = hypOf(it);
    if (it.kind === 'question') {
      const hyp = wrap(it.q.text || 'Research question not written yet', HO.css, inner, 5);
      return { hyp, rows: [], h: HEAD + 8 + hyp.length * HO.lh + 10 };
    }
    if (it.kind === 'study') {
      const hyp = wrap(it.study.title.trim() || `Untitled ${it.study.kind}`, HO.css, inner, 5);
      return { hyp, rows: [], h: HEAD + 8 + hyp.length * HO.lh + 10 };
    }
    if (it.kind === 'recap') {   // each result's conclusion, in full
      const r = M.recap(plan, it.q.id, idx), w = look() ? side(RT.tree.RECAP_W) - 4 : RT.tree.RECAP_W - 4 - PAD_X * 2;
      const rows = r.found.map((n) => {
        const tag = idx.tag(n.id), ind = width(tag + ' ', F.tag) + 2 + width(M.ICON[n.outcome] + ' ', `700 12px ${FONT}`) + 2;
        const text = n.conclusion.trim() || `${M.OUTCOME_LABEL[n.outcome].toLowerCase()}, no conclusion written`;
        return { tag, n, empty: !n.conclusion.trim(), ind, lines: wrap(text, F.line, w, Infinity, ind) };
      });
      const answers = r.answers.map((n) => {   // the final conclusions reached, first
        const tag = idx.tag(n.id, 'C'), ind = width(tag + ' ', F.tag) + 2 + width(M.FINAL_ICON + ' ', `700 12px ${FONT}`) + 2;
        return { tag, n, empty: !n.conclusion.trim(), ind, lines: wrap(n.conclusion.trim() || 'final conclusion not written', `600 12px ${FONT}`, w, Infinity, ind) };
      });
      const empty = rows.length || answers.length ? null : wrap('No results yet. Each test’s conclusion will be listed here.', F.line, w, 3);
      const block = (list) => list.reduce((s, x) => s + 6 + x.lines.length * LINE_LH, -6);
      const ah = answers.length ? block(answers) + (rows.length ? 17 : 0) : 0;
      const h = HEAD + 8 + (empty ? empty.length * LINE_LH : ah + (rows.length ? block(rows) : 0)) + 12;
      return { hyp: [], rows, answers, empty, r, h };
    }
    if (it.kind === 'final') {   // the end of a pathway: its conclusion, in full
      const n = it.node, big = look() ? 0 : 1, f = `600 ${(simple() ? 15 : 13) + big}px ${FONT}`, lh = (simple() ? 21 : 18) + big;
      const text = wrap(n.conclusion.trim() || 'Final conclusion not written', f, look() ? inner - 4 : RT.tree.CARD_W - 6 - PAD_X * 2, look() ? 8 : 10);
      return { hyp: [], rows: [], text, font: f, lh, empty: !n.conclusion.trim(), h: HEAD + 10 + text.length * lh + 12 };
    }
    if (it.kind === 'concl') {
      const n = it.node;
      const text = wrap(n.conclusion.trim() || `What did ${idx.tag(n.id)} show?`, F.line, look() ? side(RT.tree.CONC_W) - 4 : RT.tree.CONC_W - 4 - PAD_X * 2, 5);
      return { hyp: [], rows: [], text, empty: !n.conclusion.trim(), h: HEAD + 8 + text.length * LINE_LH + 10 };
    }
    const n = it.node, T = (l) => idx.tag(n.id, l);
    const hyp = wrap(n.hypothesis || '(hypothesis not written)', F.hyp, inner, HYP.lines);
    const rows = [];
    if (simple()) return { hyp, rows, h: HEAD + 10 + hyp.length * HYP.lh + 12 };   // the hypothesis only
    const row = (tag, text, color) => {
      const ind = tag ? width(tag + ' ', F.tag) + 2 : 0;
      rows.push({ tag, color, ind, lines: wrap(text, F.line, inner, 2, ind) });
    };
    row(T('T'), n.test.method.trim() || n.test.prediction.trim() || 'no test yet', PAL.ink2);
    if (n.conclusion.trim() && !n.conclusionBox) row(T('C'), n.conclusion, PAL.ink);
    if (n.links.length) row('', 'also after ' + n.links.map((l) => `${idx.tag(l.from)} ${M.ICON[l.branch]}`).join(', '), PAL.ink3);
    const full = !RT.mode.simple;   // Simple exports what Simple shows
    const reqs = full ? n.requires.filter((r) => M.reqState(plan, r) !== 'missing') : [];
    if (reqs.length) row('', 'needs ' + reqs.map((r) => (plan.nodes[r.id] ? (r.need === 'done' ? idx.tag(r.id, 'T') : `${idx.tag(r.id)} ${r.need}`) : (M.eventOf(plan, r.id).title || 'an event'))).join(', '), PAL.req);
    const sp = M.span(n);
    if (full && (sp || n.milestone)) row('', (n.milestone ? '◆ ' : '') + (sp ? RT.util.dayRange(sp) : 'milestone'), PAL.ink3);
    const h = HEAD + 8 + hyp.length * HYP.lh + rows.reduce((s, r) => s + 5 + r.lines.length * LINE_LH, 0) + 10;
    return { hyp, rows, h };
  }

  function studyBadge(plan, s) {
    const k = M.questionsOf(plan, s.id).length;
    return `${k} QUESTION${k === 1 ? '' : 'S'}`;
  }

  function edgeStyle(cls) {
    const t = look();
    if (t) { const s = t.stroke(RT.theme.linkOf(cls)); return { color: s.color, dash: s.dash || '', op: s.op == null ? 1 : s.op, sw: s.sw }; }
    const b = M.OUTCOMES.find((k) => cls.includes('e-' + k));
    let color = b ? PAL[b] : PAL.ink3, dash = '', op = 1, sw = 2;
    if (cls.includes('e-off')) { dash = '4 4'; op = 0.35; sw = 1.4; }
    else if (cls.includes('e-pending')) { op = 0.7; sw = 1.6; }
    if (cls.includes('e-root')) { color = PAL.ink3; sw = 1.5; }
    if (cls.includes('e-link')) dash = '6 4';
    if (cls.includes('e-req')) { color = cls.includes('e-req-failed') ? PAL.refuted : PAL.req; dash = '2 4'; op = cls.includes('e-req-waiting') ? 0.75 : 1; sw = 1.6; }
    if (cls.includes('e-recap')) { color = PAL.ink3; op = 0.8; sw = 1.4; }
    if (simple()) sw *= 1.3;   // fewer, bolder lines
    return { color, dash, op, sw };
  }

  /* The tree laid out for export: items with positions and content. */
  function layout(plan, titleH) {
    useFont(plan);
    const idx = M.index(plan);
    const built = RT.tree.build(plan, idx, { stubs: false });
    const root = built.root;
    // no placeholders in exports (a question with no hypothesis still has one)
    const items = built.items.filter((it) => it.kind !== 'stub');
    for (const it of built.items) it.children = it.children.filter((c) => c.kind !== 'stub');
    root.children = root.children.filter((c) => c.kind !== 'stub');
    const t = look(), vert = RT.tree.vertical(M.directionOf(plan));
    for (const it of items) {   // with the room a theme keeps around the text
      const P = it.pad = padOf(it, vert);
      it.c = content(it, plan, idx, P);
      it.h = Math.max(it.c.h + P.t + P.b, t && t.minH ? t.minH(it.kind, vert) : 0);
    }
    const size = RT.tree.place(root, items, M.directionOf(plan), titleH);
    return { idx, items, size };
  }

  function build(plan) {
    const TITLE = 74;
    const { idx, items, size } = layout(plan, TITLE);
    const W = Math.max(size.w, 640), H = size.h + 44;
    const memo = {};
    const o = [];
    o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family='${FONT}'>`);
    o.push(`<rect width="${W}" height="${H}" fill="${PAL.bg}"/>`);
    const T = look(), dir = size.dir;
    if (T) {   // the theme's page under the tree, between the title and the legend
      o.push(`<defs>${T.defs || ''}<clipPath id="rt-page"><rect y="${TITLE}" width="${W}" height="${H - TITLE - 40}"/></clipPath></defs>`);
      o.push(`<g clip-path="url(#rt-page)">${T.backdrop(size, items, { x0: 0, y0: TITLE, x1: W, y1: H - 40 })}</g>`);
      o.push(`<path d="M0 ${TITLE}H${W}M0 ${H - 40}H${W}" stroke="${PAL.ink}" stroke-width="1.5"/>`);
    }
    // title and question
    const title = wrap(plan.title || 'Untitled project', `700 20px ${FONT}`, W - 80, 1)[0];
    o.push(`<text x="40" y="38" font-size="20" font-weight="700" fill="${PAL.ink}">${esc(title)}</text>`);
    const subtitle = plan.studies.length ? `${M.studiesCount(plan)} · ${plan.questions.length} research question${plan.questions.length > 1 ? 's' : ''}` : plan.questions.length > 1 ? `${plan.questions.length} research questions` : plan.questions[0].text.trim();
    if (subtitle) {
      const q = wrap(subtitle, `italic 14px ${FONT}`, W - 80, 1)[0];
      o.push(`<text x="40" y="60" font-size="14" font-style="italic" fill="${PAL.ink2}">${esc(q)}</text>`);
    }
    // level labels
    const rows = RT.tree.vertical(size.dir);
    for (const l of RT.tree.levelList(plan, idx, items, size)) {
      const y = l.y + 10;
      const color = l.done ? PAL.done : PAL.level, text = T ? l.text : l.text.toUpperCase(), fs = T ? 12.5 : 10.5;
      o.push(`<text x="${l.x}" y="${y}" font-size="${fs}" font-weight="700"${T ? '' : ' letter-spacing="0.6"'} fill="${color}">${esc(text)}</text>`);
      if (l.pct != null && rows) {        // a row's label: the bar underneath
        o.push(`<rect x="${l.x}" y="${y + 6}" width="${l.w}" height="3" rx="1.5" fill="${PAL.line}"/>`);
        o.push(`<rect x="${l.x}" y="${y + 6}" width="${(l.w * l.pct) / 100}" height="3" rx="1.5" fill="${color}"/>`);
      } else if (l.pct != null) {         // a column's: the bar after the text
        const bx = l.x + width(text, `700 ${fs}px ${FONT}`) + 8 + 6, bw = l.w - (bx - l.x);
        if (bw > 20) {
          o.push(`<rect x="${bx}" y="${y - 5}" width="${bw}" height="3" rx="1.5" fill="${PAL.line}"/>`);
          o.push(`<rect x="${bx}" y="${y - 5}" width="${(bw * l.pct) / 100}" height="3" rx="1.5" fill="${color}"/>`);
        }
      }
    }
    // edges
    const links = RT.tree.edgeList(plan, items, size);
    if (T && !T.over) links.forEach((e) => o.push(RT.theme.edge(T, e, simple())));
    if (!T) for (const e of links) {
      const s = edgeStyle(e.cls);
      o.push(`<path d="${e.d}" fill="none" stroke="${s.color}" stroke-width="${s.sw}" opacity="${s.op}"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}/>`);
      if (e.dot) {
        o.push(`<circle cx="${e.dot.x}" cy="${e.dot.y}" r="${DOT_R()}" fill="${PAL.bg}" stroke="${s.color}" stroke-width="1.6" opacity="${Math.max(s.op, 0.5)}"/>`);
        o.push(`<text x="${e.dot.x}" y="${e.dot.y + 3.5}" font-size="10" font-weight="700" text-anchor="middle" fill="${s.color}" opacity="${Math.max(s.op, 0.5)}">${e.dot.icon}</text>`);
      }
    }
    // cards
    items.forEach((it, i) => {
      if (T) { o.push(themed(T, it, plan, idx, memo, dir)); return; }
      if (it.kind === 'concl') { o.push(conclBox(it, i, plan, idx, memo)); return; }
      if (it.kind === 'final') { o.push(finalBox(it, i, plan, idx, memo, dir)); return; }
      if (it.kind === 'recap') { o.push(recapBox(it, i, plan, idx, dir)); return; }
      const n = it.node, W2 = RT.tree.CARD_W, h = it.h, study = it.kind === 'study';
      const v = n ? M.visual(n) : null;
      const st = n ? PAL[v] : PAL.ink, stBg = n ? PAL[v + '-bg'] : PAL.surface2;
      const off = n && M.pathState(plan, n, memo) === 'off';
      o.push(`<g transform="translate(${it.x},${it.y})"${off ? ' opacity="0.5"' : ''}>`);
      o.push(`<clipPath id="c${i}"><rect width="${W2}" height="${h}" rx="10"/></clipPath>`);
      o.push(`<g clip-path="url(#c${i})"><rect width="${W2}" height="${h}" fill="#fff"/><rect width="${W2}" height="${HEAD}" fill="${study ? st : stBg}"/><rect width="4" height="${h}" fill="${st}"/></g>`);
      o.push(`<rect x="0.5" y="0.5" width="${W2 - 1}" height="${h - 1}" rx="10" fill="none" stroke="${study ? st : PAL.line}"/>`);
      const id = n ? idx.tag(n.id) : study ? M.studyLabel(plan, it.study.id) : M.rqLabel(plan, it.q.id);
      const headInk = study ? '#ffffff' : st;
      let hx = 14;
      o.push(`<text x="${hx}" y="17.5" font-family='${MONO}' font-size="12" font-weight="700" fill="${headInk}">${id}</text>`);
      hx += width(id, F.hid) + 6;
      if (n && n.test.lockedAt && !RT.mode.simple) { o.push(`<text x="${hx}" y="17" font-size="10">🔒</text>`); hx += 16; }
      if (n && n.confidence != null && !RT.mode.simple) o.push(`<text x="${hx}" y="17" font-size="10.5" font-weight="600" fill="${PAL.ink2}">${n.confidence}%</text>`);
      const badge = n ? M.badge(n).toUpperCase() : study ? studyBadge(plan, it.study) : 'RESEARCH QUESTION';
      if (badge) o.push(`<text x="${W2 - 10}" y="17" font-size="10" font-weight="700" letter-spacing="0.5" text-anchor="end" fill="${headInk}">${esc(badge)}</text>`);
      let y = HEAD + (n && simple() ? 10 : 8);
      for (const line of it.c.hyp) {
        y += HYP.lh;
        o.push(`<text x="${4 + PAD_X}" y="${y - 5 - (HYP.lh - 19) / 3}" font-size="${HYP.size}" font-weight="600" fill="${n ? PAL.ink : PAL.ink}"${v === 'abandoned' ? ' text-decoration="line-through"' : ''}>${esc(line)}</text>`);
      }
      for (const r of it.c.rows) {
        y += 5;
        r.lines.forEach((line, k) => {
          y += LINE_LH;
          const x = 4 + PAD_X + (k === 0 ? r.ind : 0);
          if (k === 0 && r.tag) o.push(`<text x="${4 + PAD_X}" y="${y - 4}" font-family='${MONO}' font-size="11" font-weight="700" fill="${r.tag[0] === 'C' ? st : PAL.ink3}">${r.tag}</text>`);
          o.push(`<text x="${x}" y="${y - 4}" font-size="12" fill="${r.color}">${esc(line)}</text>`);
        });
      }
      o.push('</g>');
    });
    if (T && T.over) links.forEach((e) => o.push(RT.theme.edge(T, e, simple())));
    // legend
    let lx = 40;
    const ly = H - (T ? 15 : 20);
    for (const k of ['planned', 'running', 'supported', 'refuted', 'inconclusive', 'abandoned']) {
      const t = k[0].toUpperCase() + k.slice(1);
      if (T) {
        const mk = 20 / T.markBox[1], mw = T.markBox[0] * mk;
        o.push(`<g transform="translate(${lx},${ly - 15}) scale(${mk.toFixed(3)})">${T.mark(k)}</g><text x="${lx + mw + 6}" y="${ly}" font-size="12" fill="${PAL.ink}">${t}</text>`);
        lx += mw + 6 + width(t, `12px ${FONT}`) + 18;
        continue;
      }
      o.push(`<rect x="${lx}" y="${ly - 8}" width="9" height="9" rx="2" fill="${PAL[k]}"/><text x="${lx + 14}" y="${ly}" font-size="11" fill="${PAL.ink2}">${t}</text>`);
      lx += 14 + width(t, `11px ${FONT}`) + 16;
    }
    o.push(`<text x="${W - 40}" y="${ly}" font-size="11" text-anchor="end" fill="${PAL.ink3}">${esc(RT.util.date(new Date().toISOString()))} · Research Tree</text>`);
    o.push('</svg>');
    return { svg: RT.theme.embed(o.join('\n')), w: W, h: H };
  }

  /* Any card in a theme: the theme's drawing (the same as on screen), then its text. */
  function themed(T, it, plan, idx, memo, dir) {
    const n = it.node, key = RT.tree.skinKey(it, plan, memo), W2 = it.w || RT.tree.CARD_W, P = it.pad, c = it.c, o = [];
    const ink = (T.ink && T.ink(it.kind, key)) || {}, chip = (T.chip && T.chip(it.kind, key)) || {}, vert = RT.tree.vertical(dir);
    const st = ink.st || (it.kind === 'final' ? (key === 'path' ? PAL.accent : PAL.ink2) : PAL[key] || PAL.ink), hd = ink.head || st, body = ink.ink || PAL.ink, soft = ink.soft || PAL.ink2, w = W2 - P.l - P.r;
    const off = n && M.pathState(plan, n, memo) === 'off';
    o.push(`<g transform="translate(${it.x},${it.y})"${off ? ' opacity="0.5"' : ''}>${RT.tree.skinOf(T, it, plan, memo, dir)}<g transform="translate(${P.l},${P.t})">`);
    const text = (x, y, size, fill, t, more) => o.push(`<text x="${(+x).toFixed(1)}" y="${(+y).toFixed(1)}" font-size="${size}" fill="${fill}"${more || ''}>${esc(t)}</text>`);
    // the head: the id, what the card is, its status
    const k = it.kind, id = k === 'question' || k === 'recap' ? M.rqLabel(plan, it.q.id) : k === 'study' ? M.studyLabel(plan, it.study.id) : idx.tag(n.id, k === 'node' ? 'H' : 'C');
    const label = k === 'recap' ? 'Recap' : k === 'final' ? M.FINAL_ICON + ' Final conclusion' : '';
    const badge = k === 'node' ? M.badge(n) : k === 'question' ? 'Research question' : k === 'study' ? studyBadge(plan, it.study).toLowerCase() : k === 'recap' ? `${c.r.tested} of ${c.r.total} tested`
      : k === 'final' ? M.FINAL_LABEL[key] : n.outcome ? `${M.ICON[n.outcome]} ${M.OUTCOME_LABEL[n.outcome]}` : 'Not concluded yet';
    const by = HEAD / 2 + 4.5, is = RT.theme.idSize(T, k, id), narrow = (vert && P.l > 20) || (k === 'final' && (T.id === 'riso' || id.length > 6)), idw = width(id, `700 ${is}px ${FONT}`), bs = narrow ? 11 : 12, bf = `600 ${bs}px ${FONT}`, chipAt = (x, tw, size, fill) => o.push(`<rect x="${(x - 5).toFixed(1)}" y="${(by - size * 0.88).toFixed(1)}" width="${(tw + 10).toFixed(1)}" height="${(size * 1.2).toFixed(1)}" rx="3" fill="${fill}"/>`);
    let hx = 10 + P.head + (chip.id ? 5 : 0);
    if (chip.id) chipAt(hx, idw, is, chip.id[0]);
    text(hx, by + (is > 15 ? 2 : 0), is, chip.id ? chip.id[1] : hd, id, ' font-weight="700"');
    hx += idw + (chip.id ? 12 : 7);
    if (label) { text(hx - (narrow ? 2 : 0), by, narrow ? 11 : 12.5, hd, label, ' font-weight="700"'); }
    if (k === 'node' && !simple()) {
      const more = (n.test.lockedAt ? 17 : 0) + (n.confidence != null ? width(n.confidence + '%', `600 11px ${FONT}`) : 0);
      if (chip.badge && more) chipAt(hx, more, 12, chip.badge[0]);
      if (n.test.lockedAt) { text(hx, by - 0.5, 10, hd, '🔒'); hx += 17; }
      if (n.confidence != null && (T.id !== 'patch' || vert)) text(hx, by, 11, hd, n.confidence + '%', ' font-weight="600"');
    }
    const bx = w - 9 - (chip.badge ? 5 : 0);
    if (chip.badge) chipAt(bx - width(badge, bf), width(badge, bf), 12, chip.badge[0]);
    text(bx, by, bs, chip.badge ? chip.badge[1] : hd, badge, ' font-weight="600" text-anchor="end"');
    // the text
    let y = HEAD + (k === 'final' || (k === 'node' && simple()) ? 10 : 8);
    const H2 = hypOf(it), fam = H2.font === FONT ? '' : ` font-family='${H2.font}'`;
    for (const line of c.hyp) { y += H2.lh; text(LX, y - 5 - (H2.lh - 19) / 3, H2.size, body, line, ` font-weight="${H2.w}"${fam}${key === 'abandoned' ? ' text-decoration="line-through"' : ''}`); }
    if (c.text) {
      const lh = c.lh || LINE_LH, size = c.font ? parseFloat(c.font.split(' ')[1]) : 12;
      for (const line of c.text) { y += lh; text(LX, y - (c.lh ? 5 : 4), size, c.empty ? soft : body, line, (c.lh ? ' font-weight="600"' : '') + (c.empty ? ' font-style="italic"' : '')); }
    }
    if (k === 'recap') {
      for (const line of c.empty || []) { y += LINE_LH; text(LX, y - 4, 12, soft, line, ' font-style="italic"'); }
      const list = (rows, color, icon, bold) => rows.forEach((row, i) => {
        if (i) y += 6;
        row.lines.forEach((line, j) => {
          y += LINE_LH;
          if (!j) { text(LX, y - 4, 11, color(row), row.tag, ' font-weight="700"'); text(LX + width(row.tag + ' ', F.tag) + 2, y - 4, 12, color(row), icon(row), ' font-weight="700"'); }
          text(LX + (j ? 0 : row.ind), y - 4, 12, row.empty ? soft : body, line, (bold ? ' font-weight="600"' : '') + (row.empty ? ' font-style="italic"' : ''));
        });
      });
      list(c.answers, () => PAL.accent, () => M.FINAL_ICON, true);
      if (c.answers.length && c.rows.length) { y += 8; o.push(`<line x1="${LX}" x2="${w - LX}" y1="${y}" y2="${y}" stroke="${PAL.line}"/>`); y += 9; }
      list(c.rows, (row) => PAL[row.n.outcome], (row) => M.ICON[row.n.outcome], false);
    } else for (const row of c.rows) {
      y += 5;
      row.lines.forEach((line, j) => {
        y += LINE_LH;
        if (!j && row.tag) text(LX, y - 4, 11, /(^|·)C/.test(row.tag) ? PAL[key] : PAL.ink3, row.tag, ' font-weight="700"');
        text(LX + (j ? 0 : row.ind), y - 4, 12, row.color, line);
      });
    }
    o.push('</g></g>');
    return o.join('');
  }

  /* A conclusion box: outlined in its outcome's colour, the outcome in its head. */
  function conclBox(it, i, plan, idx, memo) {
    const n = it.node, W2 = RT.tree.CONC_W, h = it.h, o = [];
    const k = n.outcome || (n.status === 'abandoned' ? 'abandoned' : 'planned');
    const st = PAL[k], stBg = PAL[k + '-bg'];
    const off = M.pathState(plan, n, memo) === 'off';
    o.push(`<g transform="translate(${it.x},${it.y})"${off ? ' opacity="0.5"' : ''}>`);
    o.push(`<clipPath id="c${i}"><rect width="${W2}" height="${h}" rx="14"/></clipPath>`);
    o.push(`<g clip-path="url(#c${i})"><rect width="${W2}" height="${h}" fill="#fff"/><rect width="${W2}" height="${HEAD}" fill="${stBg}"/></g>`);
    o.push(`<rect x="0.75" y="0.75" width="${W2 - 1.5}" height="${h - 1.5}" rx="14" fill="none" stroke="${st}" stroke-width="1.5"/>`);
    o.push(`<text x="12" y="17.5" font-family='${MONO}' font-size="12" font-weight="700" fill="${st}">${idx.tag(n.id, 'C')}</text>`);
    const badge = n.outcome ? `${M.ICON[n.outcome]} ${M.OUTCOME_LABEL[n.outcome]}` : 'Not concluded yet';
    o.push(`<text x="${W2 - 10}" y="17" font-size="11" font-weight="700" text-anchor="end" fill="${st}">${esc(badge)}</text>`);
    let y = HEAD + 8;
    for (const line of it.c.text) {
      y += LINE_LH;
      o.push(`<text x="${PAD_X}" y="${y - 4}" font-size="12"${it.c.empty ? ' font-style="italic"' : ''} fill="${it.c.empty ? PAL.ink3 : PAL.ink}">${esc(line)}</text>`);
    }
    o.push('</g>');
    return o.join('\n');
  }

  /* The outline and the bar of a box at the end of the tree. */
  function endFrame(W2, h, dir, c) {
    const b = RT.tree.endBar(dir, W2, h);
    return `<rect x="1" y="1" width="${W2 - 2}" height="${h - 2}" rx="11" fill="none" stroke="${c}" stroke-width="2"/><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="3" fill="${c}"/>`;
  }

  /* A final conclusion, closed by a bar: solid in the accent colour once the results lead there. */
  function finalBox(it, i, plan, idx, memo, dir) {
    const n = it.node, W2 = RT.tree.CARD_W, h = it.h, o = [];
    const ps = M.pathState(plan, n, memo), on = ps === 'path';
    const st = on ? '#ffffff' : PAL.ink2, ink = on ? '#ffffff' : it.c.empty ? PAL.ink3 : PAL.ink;
    o.push(`<g transform="translate(${it.x},${it.y})"${ps === 'off' ? ' opacity="0.5"' : ''}>`);
    o.push(`<clipPath id="c${i}"><rect width="${W2}" height="${h}" rx="12"/></clipPath>`);
    o.push(`<g clip-path="url(#c${i})"><rect width="${W2}" height="${h}" fill="${on ? PAL.accent : '#fff'}"/>${on ? `<rect y="${HEAD}" width="${W2}" height="1" fill="#fff" opacity="0.35"/>` : `<rect width="${W2}" height="${HEAD}" fill="${PAL.surface2}"/>`}</g>`);
    o.push(endFrame(W2, h, dir, on ? PAL.accent : PAL.ink3));
    const tag = idx.tag(n.id, 'C');
    o.push(`<text x="13" y="18" font-family='${MONO}' font-size="12" font-weight="700" fill="${st}">${esc(tag)}</text>`);
    o.push(`<text x="${13 + width(tag, F.hid) + 6}" y="18" font-size="11" font-weight="700" fill="${st}">${M.FINAL_ICON} Final conclusion</text>`);
    o.push(`<text x="${W2 - 11}" y="18" font-size="10.5" text-anchor="end" fill="${st}">${esc(M.FINAL_LABEL[ps])}</text>`);
    let y = HEAD + 10;
    for (const line of it.c.text) {
      y += it.c.lh;
      o.push(`<text x="${PAD_X + 2}" y="${y - 5}" font-size="${it.c.font.split(' ')[1]}" font-weight="600"${it.c.empty ? ' font-style="italic"' : ''} fill="${ink}">${esc(line)}</text>`);
    }
    o.push('</g>');
    return o.join('\n');
  }

  /* The recap at the end of a question's tree: each result and its conclusion. */
  function recapBox(it, i, plan, idx, dir) {
    const W2 = RT.tree.RECAP_W, h = it.h, o = [], r = it.c.r, on = !it.c.empty, hd = on ? '#ffffff' : PAL.ink;   // on: there are results to read
    const A = it.c.answers, ah = A.length ? (it.c.rows.length ? 8 + A.reduce((s, x) => s + 6 + x.lines.length * LINE_LH, -6) + 8 : h - HEAD) : 0;
    o.push(`<g transform="translate(${it.x},${it.y})">`);
    o.push(`<clipPath id="c${i}"><rect width="${W2}" height="${h}" rx="12"/></clipPath>`);
    o.push(`<g clip-path="url(#c${i})"><rect width="${W2}" height="${h}" fill="#fff"/><rect width="${W2}" height="${HEAD}" fill="${on ? PAL.ink : PAL.surface2}"/>${ah ? `<rect y="${HEAD}" width="${W2}" height="${ah}" fill="${PAL['accent-bg']}"/>` : ''}</g>`);
    o.push(endFrame(W2, h, dir, on ? PAL.ink : PAL.ink3));
    const id = M.rqLabel(plan, it.q.id);
    o.push(`<text x="12" y="17.5" font-family='${MONO}' font-size="12" font-weight="700" fill="${hd}">${esc(id)}</text>`);
    o.push(`<text x="${12 + width(id, F.hid) + 6}" y="17.5" font-size="12.5" font-weight="700" fill="${hd}">Recap</text>`);
    o.push(`<text x="${W2 - 10}" y="17" font-size="11" text-anchor="end" fill="${on ? hd : PAL.ink2}">${r.tested} of ${r.total} tested</text>`);
    let y = HEAD + 8;
    if (it.c.empty) {
      for (const line of it.c.empty) { y += LINE_LH; o.push(`<text x="${PAD_X}" y="${y - 4}" font-size="12" font-style="italic" fill="${PAL.ink3}">${esc(line)}</text>`); }
    }
    it.c.answers.forEach((row, k) => {
      if (k) y += 6;
      row.lines.forEach((line, j) => {
        y += LINE_LH;
        if (j === 0) {
          o.push(`<text x="${PAD_X}" y="${y - 4}" font-family='${MONO}' font-size="11" font-weight="700" fill="${PAL.accent}">${esc(row.tag)}</text>`);
          o.push(`<text x="${PAD_X + width(row.tag + ' ', F.tag) + 2}" y="${y - 4}" font-size="12" font-weight="700" fill="${PAL.accent}">${M.FINAL_ICON}</text>`);
        }
        o.push(`<text x="${PAD_X + (j === 0 ? row.ind : 0)}" y="${y - 4}" font-size="12" font-weight="600"${row.empty ? ' font-style="italic"' : ''} fill="${row.empty ? PAL.ink3 : PAL.ink}">${esc(line)}</text>`);
      });
    });
    if (it.c.answers.length && it.c.rows.length) y += 8 + 9 - 6;
    it.c.rows.forEach((row, k) => {
      if (k || it.c.answers.length) y += 6;
      const c = PAL[row.n.outcome];
      row.lines.forEach((line, j) => {
        y += LINE_LH;
        if (j === 0) {
          o.push(`<text x="${PAD_X}" y="${y - 4}" font-family='${MONO}' font-size="11" font-weight="700" fill="${c}">${esc(row.tag)}</text>`);
          o.push(`<text x="${PAD_X + width(row.tag + ' ', F.tag) + 2}" y="${y - 4}" font-size="12" font-weight="700" fill="${c}">${M.ICON[row.n.outcome]}</text>`);
        }
        o.push(`<text x="${PAD_X + (j === 0 ? row.ind : 0)}" y="${y - 4}" font-size="12"${row.empty ? ' font-style="italic"' : ''} fill="${row.empty ? PAL.ink3 : PAL.ink}">${esc(line)}</text>`);
      });
    });
    o.push('</g>');
    return o.join('\n');
  }

  async function png(plan) {
    const { svg, w, h } = build(plan);
    return toPng(svg, w, h);
  }

  /* Any SVG drawn here as a PNG, at twice its size when that fits. */
  async function toPng(svg, w, h) {
    const scale = Math.min(2, 16000 / Math.max(w, h));
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = Math.round(w * scale); c.height = Math.round(h * scale);
      const g = c.getContext('2d');
      g.scale(scale, scale);
      g.drawImage(img, 0, 0, w, h);
      return await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
    } finally { URL.revokeObjectURL(url); }
  }

  RT.exporter = { svg: (plan) => build(plan).svg, png, toPng, wrap, width, layout, studyBadge, edgeStyle, LINE_LH, PAD_X, hyp: () => HYP, hypOf, dotR: DOT_R, simple,
    get PAL() { return pal(); }, get HEAD() { return HEAD; } };
})(window.RT);
