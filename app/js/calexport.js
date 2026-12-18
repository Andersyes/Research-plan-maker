/* Research Tree — the calendar as an image or a slide, as it is on screen:
 * the month shown, or the whole timeline at its scale, in the light colours
 * or the theme's.
 * It is drawn once as a list of shapes (boxes, text, lines, diamonds) and
 * then written out as SVG (and PNG from it) or as one PowerPoint slide with
 * editable shapes. Items without dates are left out. */
(function (RT) {
  'use strict';

  const M = RT.model;
  const esc = (s) => RT.util.esc(s);
  const CODE = 'Menlo, Consolas, "DejaVu Sans Mono", monospace';
  const MARGIN = 40, TITLE_H = 84, LEGEND_H = 44;
  // timeline
  const LABEL_W = 300, ROW = 28, HEAD = 46;
  // month
  const CELL_W = 150, DAY_HEAD = 24, LANE = 22;

  let PAL, FONT, MONO = CODE;
  /* an event's colour is its kind's, as the user chose it (RT.calendar keeps them) */
  const KIND = (kc) => RT.calendar.kindColor(kc.replace(/^k-/, ''));
  const colorOf = (x) => (x.kind === 'hyp' ? PAL[x.color] : KIND(x.color));
  const onOf = (x) => (x.kind === 'hyp' ? '#ffffff' : RT.calendar.onColor(colorOf(x)));
  /* c mixed with the ground: k of c (as the app's light bars) */
  function tint(c, k) {
    const ch = (i) => Math.round(parseInt(c.slice(i, i + 2), 16) * k + parseInt(PAL.surface.slice(i, i + 2), 16) * (1 - k));
    return '#' + [1, 3, 5].map((i) => ch(i).toString(16).padStart(2, '0')).join('');
  }
  /* text cut to a width, with … (PowerPoint's fonts run wider: it asks for less) */
  function fit(text, font, w) {
    const X = RT.exporter;
    text = String(text || '').replace(/\s+/g, ' ').trim();
    if (w <= 8) return '';
    if (X.width(text, font) <= w) return text;
    while (text && X.width(text + '…', font) > w) text = text.slice(0, -1);
    return text ? text.replace(/\s+$/, '') + '…' : '';
  }

  /* ---------- the shapes ----------
   * {t:'rect', x, y, w, h, rx, fill, stroke, sw, op}
   * {t:'text', x, y, w, h, text, size, bold, italic, mono, color, align: l|ctr|r, fit: true, pre}  (y, h: its line box;
 *   fit: cut to w with …; pre: a coloured tag before it, {text, size, bold, mono, color, w})
   * {t:'path', pts: [[x, y]…], color, sw, op, dash, arrow}
   * {t:'diamond', cx, cy, r, fill, stroke} */
  function timeline(plan, list, info, D, aspect) {
    const sc = RT.calendar.SCALES[info.scale], t = RT.calendar.today();
    let px = sc.px;
    const dated = list.filter((x) => x.span);
    let a = dated.reduce((m, x) => (x.span[0] < m ? x.span[0] : m), t), b = dated.reduce((m, x) => (x.span[1] > m ? x.span[1] : m), t);
    a = D.addDays(a, -sc.pad); b = D.addDays(b, sc.pad * 2);
    if (info.scale === 'month') { a = D.firstOfMonth(a); b = D.addDays(D.nextMonth(b), -1); }
    else a = D.addDays(a, -((D.fromDay(a).getUTCDay() + 6) % 7));
    // rows: as on screen, only the dated items and the headings that have some
    const all = RT.calendar.rowsOf(plan, dated);
    const rows = all.filter((r, i) => {
      if (!r.group) return true;
      const next = all.slice(i + 1), end = next.findIndex((x) => x.group && (r.level !== 'study' || !x.sub));   // a study spans its questions
      return (end < 0 ? next : next.slice(0, end)).some((x) => !x.group);
    });
    const nRows = rows.length;
    // on a slide: a narrower scale so that the whole timeline fills it (with few rows, its width)
    if (aspect) px = Math.min(px, Math.max(900, (HEAD + nRows * ROW) * aspect - LABEL_W) / (D.diff(a, b) + 1));
    const W = Math.round((D.diff(a, b) + 1) * px), X = (d) => LABEL_W + D.diff(a, d) * px;

    rows.forEach((r, i) => { r.y = HEAD + i * ROW; });
    const H = HEAD + rows.length * ROW, FW = LABEL_W + W;
    const s = [];

    // the scale: weekends, week and month lines, then the labels on top
    if (info.scale === 'day') {
      for (let d = a; d <= b; d = D.addDays(d, 1)) {
        const dow = D.fromDay(d).getUTCDay();
        if (dow % 6 === 0) s.push({ t: 'rect', x: X(d), y: HEAD, w: px, h: H - HEAD, fill: PAL.surface2, op: 0.5 });
        if (px >= 14) s.push({ t: 'text', x: X(d) + 2, y: 24, w: px - 2, h: 20, text: String(Number(d.slice(8))), size: 10, color: PAL.ink3 });
      }
    } else if (info.scale === 'week') {
      for (let d = a; d <= b; d = D.addDays(d, 7)) {
        s.push({ t: 'path', pts: [[X(d), 24], [X(d), H]], color: PAL.line2, sw: 1 });
        if (7 * px >= 16) s.push({ t: 'text', x: X(d) + 3, y: 24, w: 7 * px - 3, h: 20, text: String(Number(d.slice(8))), size: 10, color: PAL.ink3 });
      }
    }
    for (let m = D.firstOfMonth(a); m <= b; m = D.nextMonth(m)) {
      const x0 = Math.max(LABEL_W, X(m)), x1 = Math.min(FW, X(D.nextMonth(m)));
      s.push({ t: 'path', pts: [[X(m), 2], [X(m), H]], color: PAL.line, sw: 1 });
      s.push({ t: 'text', x: x0 + 5, y: 2, w: x1 - x0 - 6, h: 20, text: D.fmt(m, { month: info.scale === 'month' || px < 5 ? 'short' : 'long', year: 'numeric' }), fit: true, size: 12, bold: true, color: PAL.ink });
    }
    s.push({ t: 'path', pts: [[0, HEAD], [FW, HEAD]], color: PAL.line, sw: 1 });

    // rows: groups shaded, a line under each item
    for (const r of rows) {
      if (r.group) {
        const st = r.level === 'study', x = r.sub ? 20 : 10;
        s.push({ t: 'rect', x: 0, y: r.y, w: FW, h: ROW, fill: st ? PAL.line : PAL.surface2 });
        s.push({ t: 'text', x, y: r.y, w: LABEL_W + Math.min(W, 600) - 10 - x, h: ROW, text: r.text, fit: true, size: st ? 12.5 : 11.5, bold: true, color: st ? PAL.ink : PAL.ink2 });
        continue;
      }
      s.push({ t: 'path', pts: [[0, r.y + ROW], [FW, r.y + ROW]], color: PAL.line2, sw: 0.8 });
      const c = colorOf(r), ind = 10 + RT.calendar.indent(plan, r);
      const tag = r.kind === 'hyp' ? r.tag : r.tag.toUpperCase();
      const tf = r.kind === 'hyp' ? `700 11.5px ${MONO}` : `700 10px ${FONT}`;
      const tw = RT.exporter.width(tag, tf) + 6;
      s.push({ t: 'text', x: ind, y: r.y, w: LABEL_W - ind - 8, h: ROW, text: r.title, fit: true, size: 12.5, color: PAL.ink,
        pre: { text: tag, size: r.kind === 'hyp' ? 11.5 : 10, bold: true, mono: r.kind === 'hyp', color: c, w: tw } });
    }
    s.push({ t: 'path', pts: [[LABEL_W, 0], [LABEL_W, H]], color: PAL.line, sw: 1 });

    // links under the bars: a follow-up after its parent, and the requirements
    const byId = new Map(rows.filter((r) => !r.group).map((r) => [r.id, r]));
    for (const r of rows) {
      if (r.group) continue;
      const w = Math.max(px, (D.diff(r.span[0], r.span[1]) + 1) * px), x0 = X(r.span[0]);
      r.x0 = r.milestone && r.span[0] === r.span[1] ? x0 + w / 2 - 8 : x0;
      r.x1 = r.milestone ? (r.span[0] === r.span[1] ? x0 + w / 2 + 8 : x0 + w + 8) : x0 + w;
      r.w = w; r.bx = x0;
    }
    const arrow = (p, q, style) => {
      const x1 = p.x1, y1 = p.y + ROW / 2, x2 = q.x0, y2 = q.y + ROW / 2;
      const pts = x2 - x1 >= 16
        ? [[x1, y1], [x1 + 8, y1], [x1 + 8, y2], [x2, y2]]
        : [[x1, y1], [x1 + 8, y1], [x1 + 8, y2 + (y2 > y1 ? -ROW / 2 : ROW / 2)], [x2 - 8, y2 + (y2 > y1 ? -ROW / 2 : ROW / 2)], [x2 - 8, y2], [x2, y2]];
      s.push(Object.assign({ t: 'path', pts, arrow: true }, style, x2 < x1 ? { color: PAL.refuted, op: 1 } : {}));
    };
    for (const r of rows) {
      if (r.group || r.kind !== 'hyp') continue;
      for (const pr of M.parentsOf(plan, r.node)) {
        const p = byId.get(pr.from);
        if (p) arrow(p, r, { color: PAL[pr.branch], sw: 1.3, op: 0.6 });
      }
    }
    for (const r of rows) {
      if (r.group) continue;
      for (const q of r.requires) {
        const p = byId.get(q.id);
        if (p) arrow(p, r, { color: M.reqState(plan, q) === 'failed' ? PAL.refuted : PAL.req, sw: 1.6, op: 0.9, dash: '3 3' });
      }
    }

    // bars and milestones, with their labels
    for (const r of rows) {
      if (r.group) continue;
      const c = colorOf(r), y = r.y + (ROW - 18) / 2, label = (r.milestone ? '◆ ' : '') + (r.kind === 'hyp' ? r.tag + ' ' : '') + r.title;
      // the label after the bar, or before it near the end of the chart
      const after = (x) => {
        const room = FW - x - 4;
        if (room >= Math.min(160, RT.exporter.width(label, `11px ${FONT}`) * 1.2)) s.push({ t: 'text', x, y: r.y, w: Math.min(300, room), h: ROW, text: label, fit: true, size: 11, color: PAL.ink2 });
        else { const w = Math.min(300, r.x0 - LABEL_W - 8); s.push({ t: 'text', x: r.x0 - 4 - w, y: r.y, w, h: ROW, text: label, fit: true, size: 11, color: PAL.ink2, align: 'r' }); }
      };
      if (r.milestone && r.span[0] === r.span[1]) {
        s.push({ t: 'diamond', cx: r.bx + r.w / 2, cy: r.y + ROW / 2, r: 7, fill: r.done ? c : PAL.surface, stroke: c });
        after(r.x1 + 4);
        continue;
      }
      s.push({ t: 'rect', x: r.bx, y, w: r.w, h: 18, rx: 5, fill: r.done ? c : tint(c, 0.18), stroke: r.late ? PAL.refuted : c, sw: r.late ? 1.5 : 1 });
      if (r.milestone) s.push({ t: 'diamond', cx: r.bx + r.w, cy: r.y + ROW / 2, r: 7, fill: r.done ? c : PAL.surface, stroke: c });
      if (r.w > 60) s.push({ t: 'text', x: r.bx + 6, y, w: r.w - 12 - (r.milestone ? 8 : 0), h: 18, text: label, fit: true, size: 11.5, color: r.done ? onOf(r) : PAL.ink });
      else after(r.x1 + 4);
    }

    // today
    if (t >= a && t <= b) {
      const tx = X(t) + px / 2;
      s.push({ t: 'path', pts: [[tx, 22], [tx, H]], color: PAL.refuted, sw: 2 });
      s.push({ t: 'rect', x: tx + 3, y: 24, w: 38, h: 16, rx: 3, fill: PAL.bg });
      s.push({ t: 'text', x: tx + 6, y: 24, w: 36, h: 16, text: 'Today', size: 10, bold: true, color: PAL.refuted });
    }
    const left = list.length - dated.length;
    return { shapes: s, w: FW, h: H, sub: `Timeline · ${D.fmt(a, { month: 'short', year: 'numeric' })} – ${D.fmt(b, { month: 'short', year: 'numeric' })}${left ? ` · ${left} item${left > 1 ? 's' : ''} without dates not shown` : ''}` };
  }

  function month(plan, list, info, D) {
    const m0 = info.month, mNext = D.nextMonth(m0), t = RT.calendar.today();
    const lead = (D.fromDay(m0).getUTCDay() + 6) % 7;
    const dated = list.filter((x) => x.span);
    const s = [];
    for (let k = 0; k < 7; k++) {
      s.push({ t: 'text', x: k * CELL_W + 8, y: 0, w: CELL_W - 8, h: DAY_HEAD, text: D.fmt(D.addDays('2024-01-01', k), { weekday: 'short' }), size: 11.5, bold: true, color: PAL.ink3 });
    }
    let y = DAY_HEAD;
    for (let ws = D.addDays(m0, -lead); ws < mNext; ws = D.addDays(ws, 7)) {
      const we = D.addDays(ws, 6);
      const segs = dated.filter((x) => x.span[0] <= we && x.span[1] >= ws)
        .map((x) => ({ x, a: x.span[0] > ws ? x.span[0] : ws, b: x.span[1] < we ? x.span[1] : we }))
        .sort((p, q) => (p.a < q.a ? -1 : p.a > q.a ? 1 : D.diff(q.a, q.b) - D.diff(p.a, p.b)));
      const lanes = [];
      for (const g of segs) {
        let l = lanes.findIndex((end) => end < g.a);
        if (l < 0) { l = lanes.length; lanes.push(''); }
        lanes[l] = g.b; g.lane = l;
      }
      const RH = 24 + Math.max(lanes.length, 1) * LANE + 14;
      for (let k = 0; k < 7; k++) {
        const d = D.addDays(ws, k), out = d.slice(0, 7) !== m0.slice(0, 7);
        s.push({ t: 'rect', x: k * CELL_W, y, w: CELL_W, h: RH, fill: k > 4 ? tint(PAL.surface2, 0.6) : PAL.surface, stroke: PAL.line2, sw: 1 });
        if (d === t) s.push({ t: 'rect', x: k * CELL_W + 4, y: y + 4, w: 24, h: 17, rx: 8.5, fill: PAL.accent });
        s.push({ t: 'text', x: k * CELL_W + 4, y: y + 4, w: 24, h: 17, text: String(Number(d.slice(8))), size: 12, align: 'ctr', color: d === t ? '#ffffff' : out ? tint(PAL.ink2, 0.4) : PAL.ink2 });
      }
      for (const g of segs) {
        const x = D.diff(ws, g.a) * CELL_W + 3, w = (D.diff(g.a, g.b) + 1) * CELL_W - 6, by = y + 24 + g.lane * LANE + 1, c = colorOf(g.x);
        const label = (g.x.milestone ? '◆ ' : '') + (g.x.kind === 'hyp' ? g.x.tag + ' ' : '') + g.x.title;
        s.push({ t: 'rect', x, y: by, w, h: 20, rx: 5, fill: g.x.done ? c : tint(c, 0.16), stroke: g.x.late ? PAL.refuted : c, sw: g.x.late ? 1.5 : 1 });
        s.push({ t: 'text', x: x + 6, y: by, w: w - 12, h: 20, text: label, fit: true, size: 11.5, bold: g.x.milestone, color: g.x.done ? onOf(g.x) : PAL.ink });
      }
      y += RH;
    }
    const shown = dated.filter((x) => x.span[0] < mNext && x.span[1] >= m0).length;
    return { shapes: s, w: 7 * CELL_W, h: y, sub: `${D.fmt(m0, { month: 'long', year: 'numeric' })} · ${shown} item${shown === 1 ? '' : 's'} this month` };
  }

  function draw(plan, aspect) {
    PAL = RT.exporter.PAL;
    FONT = RT.theme.fontOf(plan).css;
    MONO = RT.theme.themed() ? FONT : CODE;
    const info = RT.calendar.view(), D = RT.calendar.days;
    const list = RT.calendar.shown(plan, M.index(plan)), only = RT.calendar.shownText(plan);   // what the calendar shows
    const body = info.view === 'month' ? month(plan, list, info, D) : timeline(plan, list, info, D, aspect);
    if (only) body.sub += ` · showing ${only}`;
    const kinds = [...new Set(list.filter((x) => x.kind === 'ev' && x.span).map((x) => x.ev.kind))];
    return Object.assign(body, { info, kinds });
  }
  const LEGEND_ST = ['planned', 'running', 'supported', 'refuted', 'inconclusive', 'abandoned'];
  const fontOf = (s) => `${s.italic ? 'italic ' : ''}${s.bold ? 700 : 400} ${s.size}px ${s.mono ? MONO : FONT}`;
  const textOf = (s, k) => (s.fit ? fit(s.text, fontOf(s), (s.w - (s.pre ? s.pre.w : 0)) * k) : s.text);

  /* ---------- SVG ---------- */
  function svg(plan) {
    const d = draw(plan);
    const W = Math.max(d.w + 2 * MARGIN, 900), H = TITLE_H + d.h + LEGEND_H;
    const o = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family='${FONT}'>`,
      `<rect width="${W}" height="${H}" fill="${PAL.bg}"/>`,
      `<text x="${MARGIN}" y="38" font-size="20" font-weight="700" fill="${PAL.ink}">${esc(fit(plan.title || 'Untitled project', `700 20px ${FONT}`, W - 2 * MARGIN))}</text>`,
      `<text x="${MARGIN}" y="60" font-size="14" font-style="italic" fill="${PAL.ink2}">${esc(d.sub)}</text>`,
      `<g transform="translate(${MARGIN},${TITLE_H})">`];
    for (const s of d.shapes) {
      if (s.t === 'rect') o.push(`<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}"${s.rx ? ` rx="${s.rx}"` : ''} fill="${s.fill || 'none'}"${s.stroke ? ` stroke="${s.stroke}" stroke-width="${s.sw || 1}"` : ''}${s.op != null ? ` opacity="${s.op}"` : ''}/>`);
      else if (s.t === 'path') {
        // arrowheads drawn as small triangles (markers do not survive every editor)
        o.push(`<path d="M${s.pts.map((p) => `${+p[0].toFixed(1)},${+p[1].toFixed(1)}`).join(' L')}" fill="none" stroke="${s.color}" stroke-width="${s.sw}"${s.op != null ? ` opacity="${s.op}"` : ''}${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}/>`);
        if (s.arrow) {
          const [p, q] = s.pts.slice(-2), ang = Math.atan2(q[1] - p[1], q[0] - p[0]), k = 6;
          const tip = q, l = [q[0] - k * Math.cos(ang - 0.45), q[1] - k * Math.sin(ang - 0.45)], r = [q[0] - k * Math.cos(ang + 0.45), q[1] - k * Math.sin(ang + 0.45)];
          o.push(`<path d="M${tip.join(',')} L${l.map((v) => v.toFixed(1)).join(',')} L${r.map((v) => v.toFixed(1)).join(',')} z" fill="${s.color}"${s.op != null ? ` opacity="${s.op}"` : ''}/>`);
        }
      } else if (s.t === 'diamond') {
        o.push(`<path d="M${s.cx},${s.cy - s.r} L${s.cx + s.r},${s.cy} L${s.cx},${s.cy + s.r} L${s.cx - s.r},${s.cy} z" fill="${s.fill}" stroke="${s.stroke}" stroke-width="1.5"/>`);
      } else if (s.t === 'text' && s.text) {
        const by = (s.y + s.h / 2 + s.size * 0.35).toFixed(1), text = textOf(s, 1);
        if (s.pre) o.push(`<text x="${s.x}" y="${by}" font-size="${s.pre.size}" font-weight="700"${s.pre.mono ? ` font-family='${MONO}'` : ''} fill="${s.pre.color}">${esc(s.pre.text)}</text>`);
        if (!text) continue;
        const x = s.align === 'ctr' ? s.x + s.w / 2 : s.align === 'r' ? s.x + s.w : s.x + (s.pre ? s.pre.w : 0);
        o.push(`<text x="${x}" y="${by}" font-size="${s.size}"${s.bold ? ' font-weight="700"' : ''}${s.italic ? ' font-style="italic"' : ''}${s.mono ? ` font-family='${MONO}'` : ''}${s.align === 'ctr' ? ' text-anchor="middle"' : s.align === 'r' ? ' text-anchor="end"' : ''} fill="${s.color}">${esc(text)}</text>`);
      }
    }
    o.push('</g>');
    // legend
    let lx = MARGIN;
    const ly = H - 18, item = (c, t, dia) => {
      o.push(dia ? `<path d="M${lx + 4.5},${ly - 9} L${lx + 9},${ly - 4.5} L${lx + 4.5},${ly} L${lx},${ly - 4.5} z" fill="#fff" stroke="${c}" stroke-width="1.4"/>`
        : `<rect x="${lx}" y="${ly - 8}" width="9" height="9" rx="2" fill="${c}"/>`);
      o.push(`<text x="${lx + 14}" y="${ly}" font-size="11" fill="${PAL.ink2}">${esc(t)}</text>`);
      lx += 14 + RT.exporter.width(t, `11px ${FONT}`) + 14;
    };
    for (const k of LEGEND_ST) item(PAL[k], k[0].toUpperCase() + k.slice(1));
    for (const k of d.kinds) item(KIND(k), M.EVENT_LABEL[k]);
    item(PAL.ink2, 'Milestone', true);
    o.push(`<text x="${W - MARGIN}" y="${ly}" font-size="11" text-anchor="end" fill="${PAL.ink3}">${esc(RT.util.date(new Date().toISOString()))} · Research Tree</text>`);
    o.push('</svg>');
    return { svg: RT.theme.embed(o.join('\n')), w: W, h: H, view: d.info.view, month: d.info.month };
  }

  async function png(plan) {
    const r = svg(plan);
    return RT.exporter.toPng(r.svg, r.w, r.h);
  }

  /* ---------- one PowerPoint slide ---------- */
  function slide(plan) {
    const L = RT.pptx.lib, E = L.E, { run, para, shape } = L;
    const IN = 914400;
    const top = 1.05 * IN, bottom = L.SH - 0.55 * IN, left = 0.45 * IN, right = L.SW - 0.45 * IN;
    const d = draw(plan, (right - left) / (bottom - top));
    const font = RT.theme.fontOf(plan).office, mono = RT.theme.themed() ? font : 'Consolas';
    const k = Math.min((right - left) / d.w, (bottom - top) / d.h, 9525 * 1.3);   // EMU per pixel
    const ox = left + Math.max(0, (right - left - d.w * k) / 2), oy = top;
    const px = (v) => v * k, pt = (v) => Math.max(4, (v * k) / 12700 * 0.96);
    const X0 = (v) => ox + px(v), Y0 = (v) => oy + px(v);
    let nid = 2;
    const out = RT.theme.themed() ? [shape(nid++, 'Background', 0, 0, L.SW, L.SH, { fill: PAL.bg })] : [];
    out.push(shape(nid++, 'Title', left, 0.32 * IN, right - left, 0.45 * IN, { textBox: true, wrap: true, fit: 'normAutofit',
      paras: para(run(plan.title.trim() || 'Untitled project', { size: 24, bold: true, color: PAL.ink, font }), { size: 24 }) }));
    out.push(shape(nid++, 'View', left, 0.72 * IN, right - left, 0.3 * IN, { textBox: true, fit: 'normAutofit',
      paras: para(run(d.sub, { size: 13, italic: true, color: PAL.ink2, font }), { size: 13 }) }));
    for (const s of d.shapes) {
      if (s.t === 'rect') {
        out.push(shape(nid++, 'Box', X0(s.x), Y0(s.y), px(s.w), px(s.h), { geom: s.rx ? 'roundRect' : 'rect', adj: s.rx ? E(Math.min(50000, (s.rx / Math.min(s.w, s.h)) * 100000)) : null,
          fill: s.fill, fillAlpha: s.op, line: s.stroke, lineW: s.stroke ? Math.max(6350, (s.sw || 1) * k) : 0 }));
      } else if (s.t === 'path') {
        out.push(L.freeform(nid++, s.pts.map((p, i) => [i ? 'L' : 'M', [X0(p[0]), Y0(p[1])]]),
          { color: s.color, op: s.op, sw: Math.max(0.6, s.sw * k / 9525), dash: s.dash, dashType: 'sysDash', arrow: s.arrow }));
      } else if (s.t === 'diamond') {
        out.push(shape(nid++, 'Milestone', X0(s.cx - s.r), Y0(s.cy - s.r), px(2 * s.r), px(2 * s.r), { geom: 'diamond', fill: s.fill, line: s.stroke, lineW: Math.max(9525, 1.5 * k) }));
      } else if (s.t === 'text' && s.text) {
        const text = textOf(s, 0.85);
        const pre = s.pre ? run(s.pre.text + '  ', { size: pt(s.pre.size), bold: true, color: s.pre.color, font: s.pre.mono ? mono : font }) : '';
        if (!pre && !text) continue;
        out.push(shape(nid++, 'Text', X0(s.x), Y0(s.y), px(s.w), px(s.h), { textBox: true, wrap: false, anchor: 'ctr',
          paras: para(pre + run(text, { size: pt(s.size), bold: s.bold, italic: s.italic, color: s.color, font: s.mono ? mono : font }), { size: pt(s.size), align: s.align === 'ctr' ? 'ctr' : s.align === 'r' ? 'r' : null }) }));
      }
    }
    const legend = LEGEND_ST.map((st) => run('■ ', { size: 10, color: PAL[st] }) + run(st[0].toUpperCase() + st.slice(1) + '    ', { size: 10, color: PAL.ink2, font })).join('')
      + d.kinds.map((kd) => run('■ ', { size: 10, color: KIND(kd) }) + run(M.EVENT_LABEL[kd] + '    ', { size: 10, color: PAL.ink2, font })).join('')
      + run('◆ ', { size: 10, color: PAL.ink2 }) + run('Milestone', { size: 10, color: PAL.ink2, font });
    out.push(shape(nid++, 'Legend', left, L.SH - 0.42 * IN, right - left, 0.28 * IN, { textBox: true, wrap: false, paras: para(legend, {}) }));
    out.push(shape(nid++, 'Credit', left, L.SH - 0.42 * IN, right - left, 0.28 * IN, { textBox: true, wrap: false,
      paras: para(run(RT.util.date(new Date().toISOString()) + ' · Research Tree', { size: 9, color: PAL.ink3, font }), { align: 'r' }) }));
    const xml = L.XML + `<p:sld ${L.NS}><p:cSld><p:spTree>${L.EMPTY_TREE}\n${out.join('\n')}\n</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
    return L.zip(L.pkg(xml, (plan.title.trim() || 'Research project') + ' — calendar', font));
  }

  RT.calexport = { svg: (plan) => svg(plan).svg, png, pptx: slide, view: () => RT.calendar.view() };
})(window.RT);
