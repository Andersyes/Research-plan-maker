/* Research Tree — the optional themes: Sea chart, Transit map, Cyanotype,
 * Patch bay and Two-ink print. The normal look ("Classic") stays the default
 * and none of this runs for it.
 *
 * A theme is one object: its colours (pal), its fonts, and functions that draw,
 * as SVG text, what is behind a card (skin), the links (stroke, route, deco),
 * the page under the tree (backdrop) and the sign of each status (mark). The
 * tree on screen and the image export use the same functions, so they match.
 * The choice is kept on this computer, not in the project file. */
(function (RT) {
  'use strict';

  const KEY = 'research-tree:theme', FONT_KEY = 'research-tree:theme-font';
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* this session only */ } };
  const BR = ['supported', 'refuted', 'inconclusive'];

  /* ---------- small drawing helpers ---------- */
  const f1 = (v) => +(+v).toFixed(1);
  const P = (p) => `${f1(p[0])},${f1(p[1])}`;
  const rect = (x, y, w, h, fill, more) => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(Math.max(0, w))}" height="${f1(Math.max(0, h))}" fill="${fill}"${more ? ' ' + more : ''}/>`;
  const circ = (x, y, r, fill, more) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="${fill}"${more ? ' ' + more : ''}/>`;
  const path = (d, stroke, sw, more) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}"${more ? ' ' + more : ''}/>`;
  const mix = (a, b, k) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
  function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

  /* Points along a link: its segments as a polyline, then the point and the
   * angle (degrees) at a share t of its length. */
  function flat(segs) {
    const out = [];
    let c = null;
    for (const [k, ...p] of segs) {
      if (k === 'C') {
        for (let i = 1; i <= 24; i++) {
          const t = i / 24, u = 1 - t, q = (j) => u * u * u * c[j] + 3 * u * u * t * p[0][j] + 3 * u * t * t * p[1][j] + t * t * t * p[2][j];
          out.push([q(0), q(1)]);
        }
        c = p[2];
      } else { out.push(p[0]); c = p[0]; }
    }
    return out;
  }
  function along(segs) {
    const pts = flat(segs), L = [0];
    for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const len = L[L.length - 1];
    return { len, at(d) {
      let i = 1;
      while (i < pts.length - 1 && L[i] < d) i++;
      const a = pts[i - 1], b = pts[i], k = (d - L[i - 1]) / ((L[i] - L[i - 1]) || 1);
      return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, a: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI };
    } };
  }
  const arrow = (q, k, fill) => `<path transform="translate(${P([q.x, q.y])}) rotate(${f1(q.a)}) scale(${k})" d="M-6-6 7 0-6 6z" fill="${fill}"/>`;

  /* What a link is, from its classes (tree.js edgeList). */
  function linkOf(cls) {
    const c = new Set(cls.split(' ')), has = (k) => c.has('e-' + k);
    const b = BR.find(has) || null;
    const kind = has('req') ? 'req' : has('recap') ? 'recap' : has('link') ? 'link' : has('concl') ? 'concl' : has('root') ? 'root' : 'main';
    const st = has('stub') ? 'stub' : has('off') ? 'off' : has('pending') ? 'pending' : kind === 'concl' && !b ? 'pending' : 'on';
    return { b, kind, st, failed: has('req-failed'), waiting: has('req-waiting') };
  }

  /* The part of the page a theme draws its backdrop on, in flow coordinates
   * (u along the tree, v across it): cuts between the bands, and the ranges. */
  function field(size, box, gap) {
    const F = size.flow, a = size.inv(box.x0, box.y0), b = size.inv(box.x1, box.y1);
    const u0 = Math.min(a[0], b[0]), u1 = Math.max(a[0], b[0]), v0 = Math.min(a[1], b[1]), v1 = Math.max(a[1], b[1]);
    const bands = (F.studies ? [F.studies] : []).concat(F.bands, F.recap ? [F.recap] : []);
    const q = F.studies ? 1 : 0;   // the questions' band
    const cuts = bands.slice(1).map((x) => x.u - gap / 2);
    const area = (ua, ub) => { const p = size.pt(ua, v0), r = size.pt(ub, v1); return [Math.min(p[0], r[0]), Math.min(p[1], r[1]), Math.abs(p[0] - r[0]), Math.abs(p[1] - r[1])]; };
    return { u0, u1, v0, v1, cuts, q, area };
  }
  /* Somewhere in the box with no card within r, or null. */
  function emptySpot(items, box, r, rand, test) {
    for (let i = 0; i < 260; i++) {
      const x = box.x0 + r + rand() * (box.x1 - box.x0 - 2 * r), y = box.y0 + r + rand() * (box.y1 - box.y0 - 2 * r);
      if (items.every((it) => x + r < it.x || x - r > it.x + (it.w || 250) || y + r < it.y || y - r > it.y + it.h) && (!test || test(x, y))) return [x, y];
    }
    return null;
  }

  const T = {};

  /* ---------- 1. sea chart ---------- */
  const SEA = { supported: '#16864c', refuted: '#d2262c', inconclusive: '#f2c200', ink: '#14202b', mag: '#b5187b' };
  T.sea = {
    name: 'Sea chart', hint: 'The question is land, each level is deeper water, results are buoys',
    pal: {
      bg: '#fbfaf3', surface: '#fffffb', surface2: '#efebdc', ink: '#14202b', ink2: '#3b4b58', ink3: '#5d6b76', line: '#b7c1c2', line2: '#dbded6',
      accent: '#b5187b', 'accent-bg': '#f8e6f1', req: '#5a4fb0', canvas: '#e7f2f5', level: '#174668', done: '#14703f',
      planned: '#4d5b67', running: '#a3156e', supported: '#14703f', refuted: '#c01f26', inconclusive: '#7d5b00', abandoned: '#5f6971',
      'planned-bg': '#eceee8', 'running-bg': '#f8e6f1', 'supported-bg': '#e0f0e6', 'refuted-bg': '#fbe5e4', 'inconclusive-bg': '#fdf1c4', 'abandoned-bg': '#eceeea',
      kinds: { task: '#2a6a8f', writing: '#7a4a8c', presentation: '#a8551c', meeting: '#1f7a78', deadline: '#a12d50', other: '#5d6b76' },
    },
    font: { css: 'Cabin, "Gill Sans", "Gill Sans MT", "Gill Sans Nova", Candara, Calibri, "Trebuchet MS", sans-serif', office: 'Gill Sans MT' },
    titles: '"Libre Baskerville", Baskerville, "Baskerville Old Face", Palatino, Georgia, serif',
    hyp: { size: 14.5, lh: 19, lines: 4 }, hypQ: { size: 16, lh: 20 },
    solid: (k) => ({ question: '#f3e3b3', study: '#fbfaf3' }[k]),
    zones(F) { const sea = F.cuts.slice(F.q), e = [...sea, F.u1]; return [[F.area(F.u0, F.u1), '#f3e3b3'], ...sea.map((u, i) => [F.area(u, e[i + 1]), this.water(i, sea.length)])]; },
    water: (i, n) => mix('#a5d3e4', '#f9fcfb', n < 2 ? 0.2 : i / (n - 1)),
    gap: { flow: 20, side: 10 },
    pad: (k) => ({ t: 0, r: 0, b: 0, l: 0, head: k === 'node' || k === 'final' ? 14 : 0 }),
    mark(k) {
      const ink = SEA.ink, m = {
        supported: `<path d="M14 3 23 24H5z" fill="${SEA.supported}" stroke="${ink}"/>`,
        refuted: `<path d="M6 5h16l2 19H4z" fill="${SEA.refuted}" stroke="${ink}"/>`,
        inconclusive: `<path d="M10 11h8l3 13H7z" fill="${SEA.inconclusive}" stroke="${ink}"/><path d="M10 2l8 7M18 2l-8 7" stroke="${ink}" stroke-width="2"/>`,
        running: `<path d="M14 1c6 6 7 14 5 24H9C7 15 8 7 14 1z" fill="#fff" stroke="${SEA.mag}" stroke-width="2"/><path d="M14 9v10" stroke="${SEA.mag}" stroke-width="2"/>`,
        planned: `<circle cx="14" cy="15" r="8.5" fill="#fff" stroke="${ink}" stroke-width="1.4" stroke-dasharray="3 2"/>`,
        abandoned: `<path d="M3 16H25M8 10v12M14 7v18M20 10v12" stroke="#6b757d" stroke-width="1.8" fill="none"/>`,   // a wreck, as on real charts
      };
      return m[k] + (k === 'abandoned' ? '' : `<path d="M4 27h20" stroke="${ink}" stroke-width="1.5"/><circle cx="14" cy="27" r="2" fill="#fff" stroke="${ink}"/>`);
    },
    markBox: [28, 31],
    skin(kind, key, w, h) {
      const p = this.pal, ink = p.ink;
      if (kind === 'question') return '';
      if (kind === 'study') return rect(0, 0, w, h, p.bg, `stroke="${ink}" stroke-width="1.6"`) + rect(4, 4, w - 8, h - 8, 'none', `stroke="${ink}" stroke-width="0.8"`);
      if (kind === 'recap') return rect(0, 0, w, h, p.bg, `stroke="${ink}"`) + path(`M8 26H${w - 8}`, ink, 0.8);
      if (kind === 'concl') return rect(0, 0, w, h, p.surface, `stroke="${p[key]}" stroke-width="1.6" rx="3"`) + path(`M8 26H${w - 8}`, p[key], 0.8);
      if (kind === 'final') {
        const c = key === 'path' ? p.accent : p.ink3;
        return rect(0, 0, w, h, p.surface, `stroke="${c}" stroke-width="2.2"`)
          + `<path transform="translate(-13,-13)" d="M17 1l3.6 10.4L31 11l-8.6 6.4L26 28l-9-6.4L8 28l3.6-10.6L3 11l10.4.4z" fill="${c}" stroke="#fff" stroke-width="1.2"/>`;
      }
      return rect(0, 0, w, h, p.surface, `fill-opacity="0.96" stroke="${ink}"${key === 'planned' || key === 'abandoned' ? ' stroke-dasharray="5 3"' : ''}`)
        + `<g transform="translate(-14,-12) scale(1.08)">${this.mark(key)}</g>`;
    },
    ink(kind, key) { return kind === 'question' || kind === 'study' ? { st: '#14202b' } : null; },
    stroke(k) {
      if (k.kind === 'recap') return { color: '#14202b', sw: 1.1, op: 0.75 };
      if (k.kind === 'req') return { color: k.failed ? '#c01f26' : '#5a4fb0', sw: 1.7, dash: '2 4', op: k.waiting ? 0.8 : 1 };
      if (k.st === 'on') return { color: '#14202b', sw: k.kind === 'link' ? 1.6 : 2.4, dash: k.kind === 'link' ? '6 4' : '' };
      return { color: SEA.mag, sw: 1.8, dash: '9 6', op: k.st === 'pending' ? 1 : k.st === 'stub' ? 0.5 : 0.45 };
    },
    /* a course: out of the card, then one straight leg to the next */
    route(o) { return { segs: [['M', [o.u1, o.v1]], ['L', [o.g0 + 4, o.v1]], ['L', [o.g1 - 24, o.v2]], ['L', [o.u2, o.v2]]], dot: o.icon && [o.g1 - 14, o.v2] }; },
    deco(e, k, s) { if (k.kind === 'recap' || k.kind === 'req') return ''; const A = along(e.segs), q = A.at(A.len * (e.dot ? 0.42 : 0.55)); return arrow(q, 0.95, s.color); },
    backdrop(size, items, box) {
      const F = field(size, box, size.gap), o = [], R = rng(91), n = F.cuts.length;
      const shore = (u, amp) => {   // a wavy line across the flow, as points
        const pts = [];
        for (let v = F.v0 - 60; v <= F.v1 + 150; v += 78) pts.push([u + (R() - 0.5) * amp, v + (R() - 0.5) * 16]);
        return pts;
      };
      const draw = (pts, fill, stroke, sw) => {
        const q = pts.map((p) => size.pt(p[0], p[1]));
        let d = 'M' + P(q[0]);
        for (let i = 1; i < q.length - 1; i++) d += ` Q${P(q[i])} ${P([(q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2])}`;
        o.push(`<path d="${d} L${P(size.pt(F.u1 + 80, F.v1 + 150))} L${P(size.pt(F.u1 + 80, F.v0 - 60))} z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`);
      };
      const all = F.area(F.u0, F.u1);
      o.push(rect(...all, '#f3e3b3'));
      const sea = F.cuts.slice(F.q);
      sea.forEach((u, i) => {
        if (i === 0) draw(shore(u - 16, 16), '#c9d6a4', '#7d9468', 0.8);
        draw(shore(u, i ? 26 : 16), this.water(i, sea.length), '#1d4f75', i ? 0.8 : 1.3);
      });
      // soundings: depths in metres, none under a card
      const b = { x0: Math.max(box.x0, -420), y0: Math.max(box.y0, -420), x1: Math.min(box.x1, size.w + 420), y1: Math.min(box.y1, size.h + 420) };
      const clear = (x, y, m) => items.every((it) => x < it.x - m || x > it.x + (it.w || 250) + m || y < it.y - m || y > it.y + it.h + m);
      const rose = n ? emptySpot(items, { x0: Math.max(b.x0, 0), y0: Math.max(b.y0, 0), x1: Math.min(b.x1, size.w), y1: Math.min(b.y1, size.h) }, 84, R, (x, y) => size.inv(x, y)[0] > sea[0] + 70) : null;
      // the level labels' row (or their column, when the tree grows up or down) stays clear too
      const B = size.bands[0], vert = size.dir === 'tb' || size.dir === 'bt', label = (x, y) => (vert ? x > 10 && x < 170 : B && y > B.y - 58 && y < B.y - 8);
      const step = Math.max(105, Math.sqrt(((b.x1 - b.x0) * (b.y1 - b.y0)) / 650));
      for (let x = b.x0; x < b.x1; x += step) for (let y = b.y0; y < b.y1; y += step) {
        const px = x + R() * step * 0.85, py = y + R() * step * 0.85, u = size.inv(px, py)[0], deep = Math.round(2 + Math.max(0, u - (sea[0] || 0)) / 24 + R() * 6);
        if (!sea.length || u < sea[0] + 26 || label(px, py) || !clear(px, py, 24) || (rose && Math.hypot(px - rose[0], py - rose[1]) < 92)) continue;
        o.push(`<text x="${f1(px)}" y="${f1(py)}" font-family='${this.titles}' font-style="italic" font-size="12" text-anchor="middle" fill="#2f6184" opacity="0.8">${deep}</text>`);
      }
      if (rose) {
        let r = '';
        for (let i = 0; i < 72; i++) r += `<path d="M0-70V${-70 + (i % 9 ? 6 : 12)}" transform="rotate(${i * 5})"/>`;
        o.push(`<g transform="translate(${P(rose)})" stroke="${SEA.mag}" fill="none" stroke-width="1" opacity="0.6"><circle r="70"/><circle r="52"/>${r}<path d="M0-66 7 0 0 66-7 0z" fill="${SEA.mag}" fill-opacity="0.25"/><path d="M-50 0H50"/></g>`);
      }
      return o.join('');
    },
  };

  /* ---------- 2. transit map ---------- */
  const METRO = { supported: '#00a651', refuted: '#e2231a', inconclusive: '#f7941d', running: '#ffcd00', planned: '#9aa1a7', abandoned: '#9aa1a7', navy: '#12204d' };
  const STN = 20;   // how far the line runs from the card's edge
  T.metro = {
    name: 'Transit map', hint: 'Hypotheses are stations, and a line takes the colour of the result that opened it',
    pal: {
      bg: '#f4f6f8', surface: '#ffffff', surface2: '#e8ecf0', ink: '#111417', ink2: '#41484f', ink3: '#626a72', line: '#cbd2d8', line2: '#e2e7ea',
      accent: '#1d3fa8', 'accent-bg': '#e3e9fb', req: '#7a3fb0', canvas: '#ffffff', level: '#5a636b', done: '#007a3c',
      planned: '#626a72', running: '#7d6000', supported: '#007a3c', refuted: '#cc1c15', inconclusive: '#a85400', abandoned: '#626a71',
      'planned-bg': '#edf0f2', 'running-bg': '#fff3bf', 'supported-bg': '#daf3e5', 'refuted-bg': '#fde3e1', 'inconclusive-bg': '#fdebd3', 'abandoned-bg': '#eef0f1',
      kinds: { task: '#1d62b8', writing: '#8a3fa0', presentation: '#c2500a', meeting: '#00808a', deadline: '#b4215a', other: '#626a72' },
    },
    font: { css: '"Nunito Sans", "Avenir Next", Avenir, "Segoe UI", "Helvetica Neue", Arial, sans-serif', office: 'Arial' },
    hyp: { size: 14.5, lh: 19, lines: 4, bold: 700 }, hypQ: { size: 15.5, lh: 20 },
    solid: (k, key) => (k === 'study' ? METRO.navy : k === 'final' ? (key === 'path' ? '#111417' : '#4d545b') : null), bare: true,   // no boxes: text beside a line
    zones(F) { const e = [F.u0, ...F.cuts, F.u1]; return e.slice(1).map((u, i) => [F.area(e[i], u), (i + F.q) % 2 ? '#eaf0f3' : '#ffffff']); },
    gap: { flow: 26, side: 18, concl: 14 }, levelWord: 'Zone',
    /* the line runs along one side of the text: above it, or on its left when the tree grows up or down */
    port: (it, vert) => (it.kind === 'stub' ? it.cs / 2 : STN),
    pad(k, vert) { return k === 'node' || k === 'question' ? (vert ? { t: 0, r: 0, b: 0, l: 34, head: 0 } : { t: 34, r: 0, b: 0, l: 0, head: 0 }) : { t: 0, r: 0, b: 0, l: 0, head: 0 }; },
    chip(kind, key) { return kind === 'node' ? { id: [key === 'planned' || key === 'abandoned' ? '#5a636b' : '#111417', '#ffffff'] } : kind === 'question' ? { id: [METRO.navy, '#ffffff'] } : {}; },
    mark: (k) => path('M0 12H34', METRO[k], 10) + (k === 'planned' || k === 'abandoned' ? path('M0 12H34', '#fff', 5.5, 'stroke-dasharray="7 3"') : '')
      + circ(17, 12, 7.5, '#fff', 'stroke="#111417" stroke-width="3.5"') + (k === 'abandoned' ? path('M12.5 7.5l9 9', '#111417', 2.5) : k === 'planned' ? '' : circ(17, 12, 3.6, METRO[k])),
    markBox: [34, 24],
    skin(kind, key, w, h, o) {
      const p = this.pal, vert = o.dir === 'tb' || o.dir === 'bt';
      const at = { lr: [18, STN], rl: [w - 18, STN], tb: [STN, 18], bt: [STN, h - 18] }[o.dir] || [18, STN];
      if (kind === 'study') return rect(0, 0, w, h, METRO.navy, 'rx="4"');
      if (kind === 'final') return rect(0, 0, w, h, key === 'path' ? '#111417' : '#4d545b', 'rx="3"') + (vert ? rect(4, o.dir === 'tb' ? -5 : h - 4, 34, 9, '#111417') : rect(o.dir === 'rl' ? w - 4 : -5, 3, 9, 34, '#111417'));
      if (kind === 'recap') return rect(0, 0, w, h, p.surface, `rx="4" stroke="${METRO.navy}" stroke-width="2"`) + `<path d="M0 26V4a4 4 0 0 1 4-4H${w - 4}a4 4 0 0 1 4 4V26z" fill="${METRO.navy}"/>`;
      if (kind === 'concl') return rect(1.5, 1.5, w - 3, h - 3, p.surface, `rx="5" stroke="${METRO[key]}" stroke-width="3"`);
      if (kind === 'question') return circ(at[0], at[1], 14, '#fff', 'stroke="#111417" stroke-width="5"') + circ(at[0], at[1], 5.5, '#111417');
      const grey = key === 'planned' || key === 'abandoned';
      return circ(at[0], at[1], 11, '#fff', `stroke="${grey ? '#5a636b' : '#111417'}" stroke-width="4.5"`)
        + (key === 'abandoned' ? path(`M${at[0] - 7} ${at[1] - 7}l14 14`, '#5a636b', 4) : grey ? '' : circ(at[0], at[1], 5.5, METRO[key]));
    },
    ink(kind, key) {
      if (kind === 'study') return { st: '#ffffff', ink: '#ffffff', soft: '#c9d2ee' };
      if (kind === 'final') return { st: key === 'path' ? '#ffcd00' : '#ffffff', ink: '#ffffff', soft: '#d5d9dd' };
      if (kind === 'recap') return { head: '#ffffff' };
      return null;
    },
    stroke(k) {
      if (k.kind === 'recap') return { color: METRO.navy, sw: 2.5 };
      if (k.kind === 'req') return { color: k.failed ? '#cc1c15' : '#7a3fb0', sw: 2, dash: '2 4', op: k.waiting ? 0.8 : 1 };
      const c = k.b ? METRO[k.b] : k.kind === 'concl' ? METRO.planned : METRO.navy;
      if (k.kind === 'link') return { color: c, sw: 3, dash: '7 4', op: k.st === 'off' ? 0.5 : 1 };
      if (k.st === 'stub') return { color: '#a6adb3', sw: 5, dash: '3 5', op: 0.8 };
      return { color: c, sw: 8, op: k.st === 'off' ? 0.45 : 1 };
    },
    deco(e, k) {   // under construction: a white dashed core
      if (!['main', 'concl', 'root'].includes(k.kind) || k.st === 'on' || k.st === 'stub') return '';
      return path(e.d, '#ffffff', 4, 'stroke-linejoin="round" stroke-dasharray="11 4"');
    },
    /* from station to station at 45°, each outcome on its own track */
    route(o) {
      const inside = (it) => it.kind === 'node' || it.kind === 'question';
      const bs = o.p.kind === 'node' || o.p.kind === 'concl' ? BR.filter((b) => o.p.children.some((c) => (c.kind === 'stub' ? c.branch : c.node && c.node.branch) === b)) : [];
      const i = Math.max(0, bs.indexOf(o.b)), off = bs.length > 1 ? (i - (bs.length - 1) / 2) * 9 : 0;
      const u1 = inside(o.p) ? o.p.u + 18 : o.u1, u2 = inside(o.it) ? o.it.u + 18 : o.u2;
      const v1 = o.v1 + off, d = o.v2 - v1, s = Math.sign(d), room = o.g1 - (o.icon ? 24 : 4) - o.g0;
      const c = Math.min(11, Math.abs(d) / 2, room / 2), r = Math.min(o.g0 + 4 + i * 11, o.g1 - (o.icon ? 24 : 4) - 2 * c);
      return { segs: [['M', [u1, v1]], ['L', [r, v1]], ['L', [r + c, v1 + s * c]], ['L', [r + c, o.v2 - s * c]], ['L', [r + 2 * c, o.v2]], ['L', [u2, o.v2]]], dot: o.icon && [o.g1 - 13, o.v2] };
    },
    backdrop(size, items, box) {
      return this.zones(field(size, box, size.gap)).map(([a, c]) => rect(...a, c)).join('');
    },
  };

  /* ---------- 3. cyanotype ----------
   * A botanical sun print, made to be read: every text is dark blue on paper,
   * upright and a little larger, and the results are tinted by hand. */
  const LEAF = 'M0 0C6-9 20-10 30 0 20 8 7 8 0 0z';
  const leaf = (x, y, a, s, fill, line) => `<g transform="translate(${P([x, y])}) rotate(${f1(a)}) scale(${f1(s * 10) / 10})"><path d="${LEAF}" fill="${fill}" stroke="${line}" stroke-width="${fill === 'none' ? 1.6 : 0.8}"/><path d="M0 0H25" stroke="${line}" stroke-width="1" fill="none"/></g>`;
  T.cyan = {
    name: 'Cyanotype', hint: 'A botanical sun print: the path taken is in leaf, with hand-tinted results',
    pal: {
      bg: '#f4f8f9', surface: '#fcfdfc', surface2: '#e0eaf1', ink: '#0a2444', ink2: '#2c4a6c', ink3: '#4f6a89', line: '#a7bdd3', line2: '#d1deea',
      accent: '#0f55ab', 'accent-bg': '#dbe8f7', req: '#6a45a8', canvas: '#123c6e', level: '#dbe8f5', done: '#d3efbf',
      planned: '#41597a', running: '#0f55ab', supported: '#235f2d', refuted: '#a42d22', inconclusive: '#745200', abandoned: '#55677c',
      'planned-bg': '#dfe8f0', 'running-bg': '#c9dff5', 'supported-bg': '#d3e8c2', 'refuted-bg': '#f6d3c9', 'inconclusive-bg': '#f7e3a4', 'abandoned-bg': '#e4e9ed',
      kinds: { task: '#1f5c9e', writing: '#7b4a90', presentation: '#a85420', meeting: '#1d7672', deadline: '#a23055', other: '#4f6a89' },
    },
    font: { css: '"Charis SIL", Charter, "Bitstream Charter", Cambria, Georgia, serif', office: 'Georgia' },
    hyp: { size: 14.5, lh: 20, lines: 4 }, hypQ: { size: 15.5, lh: 21 },
    solid: (k) => (k === 'study' ? '#082a52' : null),
    gap: { flow: 26, side: 8 },
    pad: (k) => ({ t: 0, r: 0, b: 0, l: 0, head: k === 'node' ? 24 : 0 }),
    mark(k) {
      const p = this.pal, c = p[k], stem = (col) => path('M3 20Q11 15 21 4', col, 2, 'stroke-linecap="round"');
      return ({
        supported: () => stem(c) + leaf(9, 16, -100, 0.4, '#5d9a52', c) + leaf(12, 13, 10, 0.4, '#5d9a52', c) + leaf(17, 8, -110, 0.35, '#5d9a52', c),
        refuted: () => stem(c) + path('M8 6l10 12M18 6L8 18', c, 2.4, 'stroke-linecap="round"'),
        inconclusive: () => stem(c) + leaf(9, 16, -100, 0.4, '#e0b43c', c) + leaf(13, 12, 10, 0.4, 'none', c),
        running: () => stem(c) + leaf(10, 15, -100, 0.35, '#8fbce8', c) + `<ellipse cx="20.5" cy="5" rx="3" ry="4.6" transform="rotate(42 20.5 5)" fill="#8fbce8" stroke="${c}"/>`,
        planned: () => path('M3 20Q11 15 21 4', c, 1.6, 'stroke-dasharray="3 2"') + leaf(9, 16, -100, 0.4, 'none', c) + leaf(12, 13, 10, 0.4, 'none', c),
        abandoned: () => stem(c) + path('M10 15L8 8M14 11l7 2', c, 1.6, 'stroke-linecap="round"'),
      }[k])();
    },
    markBox: [24, 24],
    skin(kind, key, w, h) {
      const p = this.pal, paper = (extra) => rect(-3, -3, w + 6, h + 6, '#cfe3f5', 'fill-opacity="0.28"') + rect(0, 0, w, h, p.surface, extra);
      if (kind === 'study') return rect(0, 0, w, h, '#082a52', `stroke="${p.surface}" stroke-width="1.5"`) + rect(4, 4, w - 8, h - 8, 'none', 'stroke="#8fb1d3" stroke-width="0.8"');
      if (kind === 'question') return paper() + rect(0, 0, w, 26, '#0a2444');
      if (kind === 'recap') return paper() + rect(0, 0, w, 26, p.surface2) + rect(4, 4, w - 8, h - 8, 'none', `stroke="${p.line}" stroke-width="0.8"`);
      if (kind === 'final') return paper() + rect(0, 0, w, 26, key === 'path' ? p['accent-bg'] : p.surface2) + rect(-5, -5, w + 10, h + 10, 'none', `stroke="${p.surface}" stroke-width="1.4"`);
      const tint = rect(0, 0, w, 26, p[key + '-bg']);
      if (kind === 'concl') return paper() + tint + rect(0.8, 0.8, w - 1.6, h - 1.6, 'none', `stroke="${p[key]}" stroke-width="1.6"`);
      return paper() + tint + (key === 'planned' || key === 'abandoned' ? rect(1, 1, w - 2, h - 2, 'none', `stroke="${p[key]}" stroke-width="1.4" stroke-dasharray="5 4"`) : '')
        + `<g transform="translate(6,2) scale(0.92)">${this.mark(key)}</g>`;
    },
    ink(kind) { return kind === 'study' ? { st: '#ffffff', ink: '#ffffff', soft: '#c6d9ec' } : kind === 'question' ? { st: '#ffffff' } : null; },
    stroke(k) {
      const w = '#f1f6f8';
      if (k.kind === 'recap') return { color: w, sw: 1.3, op: 0.85 };
      if (k.kind === 'req') return { color: k.failed ? '#ffab98' : '#d3bcff', sw: 1.8, dash: '2 4', op: k.waiting ? 0.85 : 1 };
      if (k.kind === 'link') return { color: w, sw: 1.8, dash: '6 4', op: k.st === 'off' ? 0.5 : 1 };
      return k.st === 'on' ? { color: w, sw: 4.5 } : { color: w, sw: 1.6, op: k.st === 'pending' ? 0.95 : 0.5, dash: k.st === 'stub' ? '3 4' : '' };
    },
    deco(e, k) {
      if (!['main', 'root', 'concl'].includes(k.kind) || k.st === 'stub') return '';
      const A = along(e.segs), on = k.st === 'on', end = A.len - (e.dot ? 30 : 12), n = Math.max(1, Math.min(9, Math.floor((end - 8) / (on ? 17 : 26))));
      let o = '';
      for (let i = 0; i < n; i++) { const q = A.at(8 + (end - 8) * (i + 0.5) / n); o += leaf(q.x, q.y, q.a + (i % 2 ? 52 : -52), on ? 0.6 : 0.5, on ? '#f1f6f8' : 'none', on ? '#7fa3c8' : '#f1f6f8'); }
      return on ? o : `<g opacity="${k.st === 'pending' ? 0.95 : 0.5}">${o}</g>`;
    },
    backdrop(size, items, box) {
      const R = rng(37), o = [rect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0, this.pal.canvas)];
      // a pressed fern where there is room
      const lim = { x0: Math.max(box.x0, 0), y0: Math.max(box.y0, 0), x1: Math.min(box.x1, size.w), y1: Math.min(box.y1, size.h) };
      const spot = emptySpot(items, lim, 92, R);
      if (spot) {
        let s = path('M-70 70Q0 20 72-74', '#f1f6f8', 3, 'stroke-linecap="round"');
        for (let i = 0; i < 13; i++) {
          const t = i / 13, u = 1 - t, x = u * u * -70 + t * t * 72, y = u * u * 70 + 2 * u * t * 20 + t * t * -74, k = 1.25 * (1 - t * 0.75);
          s += leaf(x, y, -108 + t * -10, k, '#f1f6f8', '#123c6e') + leaf(x, y, 18 - t * 10, k, '#f1f6f8', '#123c6e');
        }
        o.push(`<g transform="translate(${P(spot)})" opacity="0.2">${s}</g>`);
      }
      return o.join('');
    },
  };

  /* ---------- 4. patch bay ---------- */
  const LED = { supported: '#19c46b', refuted: '#ff3a30', inconclusive: '#ffb000', running: '#31a8ff', planned: '#f4f5f1', abandoned: '#4a4f4b' };
  const CABLE = { supported: '#19b765', refuted: '#f0342b', inconclusive: '#ffb000', root: '#f2f2ee' };
  const JACK = 22, STRIP = 46, OUT = { supported: 84, refuted: 54, inconclusive: 24 };   // the sockets, from the card's far end
  T.patch = {
    name: 'Patch bay', hint: 'Hypotheses are synthesiser modules, patched with cables',
    pal: {
      bg: '#e6e8e3', surface: '#f2f3ef', surface2: '#d4d7d1', ink: '#191b1a', ink2: '#404541', ink3: '#4d534e', line: '#a6aaa3', line2: '#c8cbc4',
      accent: '#b04000', 'accent-bg': '#fbe1d0', req: '#6a3fb0', canvas: '#232625', level: '#c2c7c0', done: '#49d98c',
      planned: '#444a45', running: '#0c5a98', supported: '#096b38', refuted: '#b71d17', inconclusive: '#7a5200', abandoned: '#575d58',
      'planned-bg': '#dcdfd9', 'running-bg': '#cfe2f2', 'supported-bg': '#cde9d8', 'refuted-bg': '#f6d4d1', 'inconclusive-bg': '#f7e3b6', 'abandoned-bg': '#dcdeda',
      kinds: { task: '#20639b', writing: '#7c4796', presentation: '#b5500f', meeting: '#157a76', deadline: '#ab2a55', other: '#575d58' },
    },
    font: { css: 'Barlow, "DIN Alternate", Bahnschrift, "D-DIN", "Avenir Next Condensed", "Arial Narrow", sans-serif', office: 'Arial Narrow' },
    hyp: { size: 15, lh: 19, lines: 4 },
    solid: (k, key) => (k === 'study' || k === 'question' ? '#fb8232' : k === 'final' ? (key === 'path' ? '#f1ce3c' : '#e2d7a8') : null),
    gap: { flow: 10, side: 6 }, levelWord: 'Rack', over: true,   // the cables are drawn over the modules, along their socket strips
    port: (it, vert) => (it.kind === 'stub' || it.kind === 'recap' ? it.cs / 2 : vert ? JACK : it.cs - JACK),
    pad(k, vert) { return k === 'recap' ? { t: 2, r: 0, b: 2, l: 2, head: 0 } : vert ? { t: 2, r: 4, b: 2, l: STRIP - 4, head: k === 'node' ? 14 : 2 } : { t: 2, r: 4, b: STRIP, l: 2, head: k === 'node' ? 14 : 2 }; },
    minH: (k, vert) => (vert && k !== 'recap' && k !== 'stub' ? 134 : 0),
    mark: (k) => circ(12, 12, 11, LED[k], 'fill-opacity="0.3"') + circ(12, 12, 6.5, LED[k], 'stroke="#191b1a" stroke-opacity="0.55"'),
    markBox: [24, 24],
    skin(kind, key, w, h, o) {
      const vert = o.dir === 'tb' || o.dir === 'bt', rev = o.dir === 'rl' || o.dir === 'bt', L = vert ? h : w;
      const face = { question: '#f87219', study: '#f87219', final: key === 'path' ? '#eac42b' : '#dacf9c', recap: '#e6e8e3' }[kind] || (key === 'planned' || key === 'abandoned' ? '#c8ccc5' : '#dcdfd9');
      let s = rect(0, 3, w, h, '#0c0d0d', 'rx="4"') + rect(0, 0, w, h, face, 'rx="4"') + rect(0, 0, w, h, 'url(#rt-face)', 'rx="4"') + path(`M4 0.7H${w - 4}`, '#ffffff', 1.2, 'stroke-opacity="0.8"');
      if (kind === 'recap') return s + path('M8 27H' + (w - 8), '#a6aaa3', 1);
      const pos = (u) => { const a = rev ? L - u : u; return vert ? [JACK, a] : [a, h - JACK]; };
      const sock = (u, label) => {
        const q = pos(u);
        return circ(q[0], q[1], 9.5, '#8d918b') + circ(q[0], q[1], 6.2, '#151716')
          + (vert ? `<text x="${JACK + 13}" y="${f1(q[1] + 4)}" font-size="10.5" font-weight="700" fill="#191b1a">${label}</text>` : `<text x="${f1(q[0])}" y="${h - JACK - 13}" font-size="10.5" font-weight="700" text-anchor="middle" fill="#191b1a">${label}</text>`);
      };
      s += vert ? path(`M${STRIP - 6 + 8} 8V${h - 8}`, '#191b1a', 1, 'stroke-opacity="0.18"') : path(`M8 ${h - STRIP}H${w - 8}`, '#191b1a', 1, 'stroke-opacity="0.18"');
      if (kind === 'node' || kind === 'final' || kind === 'concl' || o.hasIn) s += sock(24, vert ? '' : 'IN');
      if (kind === 'node' || kind === 'concl') BR.forEach((b) => { s += sock(L - OUT[b], { supported: '✓', refuted: '✗', inconclusive: '?' }[b]); });
      if (kind === 'question' || kind === 'study') s += sock(L - 24, vert ? '' : 'OUT');
      if (kind === 'node') {
        s += circ(13, 15, 7.5, LED[key], 'fill-opacity="0.35"') + circ(13, 15, 4.6, LED[key], 'stroke="#191b1a" stroke-opacity="0.5" stroke-width="0.8"');
        if (o.conf != null && !vert) {   // the confidence before the test, as a knob
          const q = pos(62);
          s += circ(q[0], q[1] - 5, 13, '#1d1f1e') + `<path d="M0-3V-11" transform="translate(${P([q[0], q[1] - 5])}) rotate(${f1(-135 + 2.7 * o.conf)})" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><text x="${f1(q[0] + 18)}" y="${f1(q[1])}" font-size="11" font-weight="700" fill="#191b1a">${o.conf}%</text>`;
        }
      }
      return s;
    },
    ink(kind, key) { return kind === 'question' || kind === 'study' ? { st: '#191b1a', soft: '#3a2410' } : kind === 'final' ? { st: '#191b1a', soft: '#4a4320' } : null; },
    stroke(k) {
      if (k.kind === 'recap') return { color: '#c2c7c0', sw: 1.6 };
      if (k.kind === 'req') return { color: k.failed ? '#ff8a80' : '#c5a6ff', sw: 2, dash: '2 4', op: k.waiting ? 0.85 : 1 };
      const c = k.b ? CABLE[k.b] : CABLE.root;
      if (k.kind === 'link') return { color: c, sw: 3.5, dash: '8 5', op: k.st === 'off' ? 0.5 : 0.95 };
      if (k.st === 'stub') return { color: c, sw: 2.5, dash: '3 5', op: 0.5 };
      return { color: c, sw: 6.5, op: k.st === 'on' ? 1 : k.st === 'pending' ? 0.82 : 0.4 };
    },
    under(e, k, s) { return s.sw < 6 ? '' : path(e.d, '#000000', 7, `transform="translate(1.5,4)" stroke-opacity="${0.3 * (s.op == null ? 1 : s.op)}" stroke-linecap="round"`); },
    deco(e, k, s) {
      if (s.sw < 6) return '';
      const a = e.segs[0][1], z = e.segs[e.segs.length - 1], b = z[z.length - 1];
      return `<g opacity="${s.op}">${path(e.d, '#ffffff', 1.6, 'stroke-opacity="0.4" stroke-linecap="round" transform="translate(-0.6,-1.6)"')}${[a, b].map((q) => circ(q[0], q[1], 7.5, s.color, 'stroke="#111" stroke-width="1.2"') + circ(q[0], q[1], 3, '#000000', 'fill-opacity="0.45"')).join('')}</g>`;
    },
    /* a cable: along the module's socket strip, across the gap, along the next strip */
    route(o) {
      const inner = o.it.kind === 'stub' ? o.u2 : o.it.u + 24, start = o.p.u + o.p.us - (o.p.kind === 'question' || o.p.kind === 'study' || o.it.kind === 'concl' ? 24 : OUT[o.b] || 24);
      const from = o.it.kind === 'concl' && o.b ? o.p.u + o.p.us - OUT[o.b] : start;
      const g = o.vert ? -9 : 11, a = o.p.u + o.p.us, v1 = o.v1 + g, v2 = o.it.kind === 'stub' ? o.v2 : o.v2 + g, m = (o.g0 + o.g1) / 2;
      const segs = [['M', [from, o.v1]], ['C', [from + 5, v1], [a - 12, v1], [Math.max(a, o.g0), v1]], ['C', [m + 8, v1], [m - 8, v2], [o.g1, v2]]];
      segs.push(o.it.kind === 'stub' ? ['L', [inner, v2]] : ['C', [o.g1 + 8, v2], [inner - 5, v2], [inner, o.v2]]);
      return { segs, dot: null };
    },
    defs: '<linearGradient id="rt-face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><pattern id="rt-rail" width="26" height="14" patternUnits="userSpaceOnUse"><rect width="26" height="14" fill="#343836"/><circle cx="13" cy="7" r="3" fill="#191b1a"/></pattern>',
    backdrop(size, items, box) {
      let o = rect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0, this.pal.canvas);
      for (let y = Math.ceil(box.y0 / 280) * 280; y < box.y1; y += 280) o += `<g transform="translate(${f1(box.x0)},${y})"><rect width="${f1(box.x1 - box.x0)}" height="14" fill="url(#rt-rail)" y="0"/></g>`;
      return o;
    },
  };

  /* ---------- 5. two-ink print ---------- */
  const BLUE = '#12459b', PINK = '#ff4f9f', PAPER = '#eef0ee';
  const INKS = { supported: BLUE, refuted: PINK, inconclusive: 'url(#rt-bars)', running: 'url(#rt-diag)', planned: 'url(#rt-dots)', abandoned: PAPER };
  T.riso = {
    name: 'Two-ink print', hint: 'Blue and pink posters; every status has its own pattern, so colour is not needed',
    pal: {
      bg: PAPER, surface: '#f8f9f7', surface2: '#dde3ea', ink: '#103c88', ink2: '#2a549f', ink3: '#4564a0', line: '#9db1d3', line2: '#ccd7e7',
      accent: '#c40f66', 'accent-bg': '#fbd9e8', req: '#5b1f7a', canvas: PAPER, level: '#103c88', done: '#103c88',
      planned: '#47679f', running: '#2f62b4', supported: '#12459b', refuted: '#b80d5e', inconclusive: '#5b1f7a', abandoned: '#546788',
      'planned-bg': '#e2e8ef', 'running-bg': '#e6e3f1', 'supported-bg': '#d3def0', 'refuted-bg': '#fcd3e5', 'inconclusive-bg': '#e6d9ee', 'abandoned-bg': '#e6e9ec',
      kinds: { task: '#12459b', writing: '#5b1f7a', presentation: '#c40f66', meeting: '#2f62b4', deadline: '#9b0f52', other: '#4564a0' },
    },
    font: { css: 'Jost, Futura, "Century Gothic", "URW Gothic", "Avenir Next", "Trebuchet MS", sans-serif', office: 'Century Gothic' },
    head: 34, idSize: 20,
    hyp: { size: 13.5, lh: 19, lines: 4 }, hypQ: { size: 15, lh: 19, bold: 700 },
    solid: (k, key) => (k === 'study' || (k === 'final' && key === 'path') ? BLUE : k === 'final' ? '#4564a0' : null),
    gap: { flow: 30, side: 16, concl: 24 },
    pad: () => ({ t: 0, r: 0, b: 0, l: 0, head: 0 }),
    chip(kind, key) {
      if (kind !== 'node' && kind !== 'concl') return {};
      return key === 'supported' || key === 'refuted' ? {} : { id: [PAPER, '#103c88'], badge: [PAPER, '#103c88'] };
    },
    mark: (k) => rect(5, 6, 21, 17, k === 'planned' || k === 'abandoned' ? 'none' : PINK) + rect(1.5, 2.5, 21, 17, PAPER) + rect(1.5, 2.5, 21, 17, INKS[k], `stroke="${BLUE}" stroke-width="2"`) + (k === 'abandoned' ? path('M2 19L22 3', BLUE, 2) : ''),
    markBox: [27, 24],
    skin(kind, key, w, h) {
      const frame = `stroke="${BLUE}" stroke-width="2.5"`, box = (extra) => rect(1.25, 1.25, w - 2.5, h - 2.5, '#f8f9f7', extra);
      const ghost = (fill) => rect(8, 8, w, h, fill);
      if (kind === 'question') return rect(0, 0, w, h, PAPER, 'fill-opacity="0.9"') + path(`M8 34H${w - 8}`, PINK, 4);
      if (kind === 'study') return ghost(PINK) + rect(0, 0, w, h, BLUE);
      if (kind === 'final') return (key === 'path' ? ghost(PINK) : '') + rect(0, 0, w, h, key === 'path' ? BLUE : '#4564a0');
      if (kind === 'recap') return box(frame) + path(`M0 34H${w}`, BLUE, 2.5);
      const tested = BR.includes(key) || key === 'running';
      return (tested && kind === 'node' ? ghost(PINK) : '') + box() + rect(1.25, 1.25, w - 2.5, 32.75, PAPER) + rect(1.25, 1.25, w - 2.5, 32.75, INKS[key]) + box(frame).replace('#f8f9f7', 'none') + path(`M0 34H${w}`, BLUE, 2.5);
    },
    ink(kind, key) {
      if (kind === 'question') return { st: '#c40f66' };
      if (kind === 'study') return { st: '#ffffff', ink: '#ffffff', soft: '#d3def0' };
      if (kind === 'final') return { st: '#ffc2dc', ink: '#ffffff', soft: '#d3def0' };
      if (kind === 'node' || kind === 'concl') return { st: '#103c88', head: key === 'supported' ? '#ffffff' : key === 'refuted' ? '#0b2c66' : '#103c88' };
      return null;
    },
    stroke(k) {
      if (k.kind === 'recap') return { color: BLUE, sw: 2.5 };
      if (k.kind === 'req') return { color: k.failed ? '#c40f66' : '#5b1f7a', sw: 2, dash: '2 4', op: k.waiting ? 0.8 : 1 };
      const c = k.b === 'refuted' ? PINK : k.b === 'inconclusive' ? '#8a3a9a' : BLUE;
      if (k.kind === 'link') return { color: c, sw: 2.5, dash: '7 4', op: k.st === 'off' ? 0.5 : 1 };
      return k.st === 'on' ? { color: c, sw: 8 } : { color: c, sw: 4, dash: '4 5', op: k.st === 'pending' ? 1 : 0.5 };
    },
    route(o) {
      const i = Math.max(0, BR.indexOf(o.b)), off = o.b && o.p.kind !== 'question' ? (i - 1) * 9 : 0;
      const v1 = Math.abs(o.v2 - o.v1) < 12 ? o.v2 : o.v1 + off, m = Math.min(o.g0 + 10 + i * 13, o.g1 - (o.icon ? 46 : 22));
      return { segs: [['M', [o.u1, v1]], ['L', [m, v1]], ['L', [m, o.v2]], ['L', [o.u2 - 12, o.v2]]], dot: o.icon && [o.g1 - 30, o.v2] };
    },
    deco(e, k, s) {
      if (!['main', 'root', 'concl'].includes(k.kind) || k.st === 'stub') return '';
      const A = along(e.segs), q = A.at(A.len - 0.1), r = q.a * Math.PI / 180;
      return `<path transform="translate(${P([q.x - Math.cos(r) * 2, q.y - Math.sin(r) * 2])}) rotate(${f1(q.a)})" d="M0-10 13 0 0 10z" fill="${s.color}"${s.op != null ? ` opacity="${s.op}"` : ''}/>`;
    },
    defs: `<pattern id="rt-bars" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="7" height="14" fill="${BLUE}"/><rect x="7" width="7" height="14" fill="${PINK}"/></pattern>`
      + `<pattern id="rt-diag" width="13" height="13" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="13" height="13" fill="${PAPER}"/><rect width="6.5" height="13" fill="${PINK}"/></pattern>`
      + `<pattern id="rt-dots" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="1.6" fill="${BLUE}"/></pattern>`
      + `<pattern id="rt-half" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="4.5" cy="4.5" r="2" fill="${PINK}"/></pattern>`,
    backdrop(size, items, box) {
      let o = rect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0, PAPER);
      for (const it of items) if (it.kind === 'question') o += circ(it.x + 110, it.y + it.h / 2 + 10, 165, 'url(#rt-half)', 'opacity="0.5"');
      o += `<text x="${f1(Math.min(box.x1, size.w) - 20)}" y="${f1(Math.min(box.y1, size.h) - 24)}" text-anchor="end" font-family='${this.font.css}' font-weight="800" font-size="170" fill="${BLUE}" opacity="0.06">WHY?</text>`;
      return o;
    },
  };

  /* ---------- what the rest of the app uses ---------- */
  const IDS = ['sea', 'metro', 'cyan', 'patch', 'riso'];
  for (const id of IDS) {
    const t = T[id], p = t.pal;
    t.id = id;
    const kinds = p.kinds;
    delete p.kinds;
    t.kinds = kinds;
  }
  let cur = IDS.includes(get(KEY)) ? get(KEY) : null;
  let ownFont = get(FONT_KEY) === 'off';   // the plan's font instead of the theme's
  let onChange = null;

  /* the current theme, or null for the normal look */
  const on = () => (cur ? T[cur] : null);
  /* The tree's font: the theme's, unless the user chose one of the plan's. */
  function fontOf(plan) { const t = on(); return t && !ownFont ? t.font : RT.model.fontOf(plan); }

  /* The themes' own fonts: app/fonts/<theme>.js, loaded when the theme is used. Each face is
   * [family, weight, style, subset, WOFF2 in base64]. */
  const RANGE = {
    latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
    'latin-ext': 'U+0100-0130,U+0132-0151,U+0154-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  };
  const EXT = /[\u0100-\u0130\u0132-\u0151\u0154-\u02ba\u1e00-\u1e9f\u1ef2-\u1eff\u20a0-\u20ab\u20ad-\u20c0\u2113]/;
  const FACES = {}, LOADS = {};
  function addFonts(id, faces) { FACES[id] = faces; }
  function load(id) {
    return LOADS[id] = LOADS[id] || new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = `fonts/${id}.js`; s.onload = resolve; s.onerror = () => reject(new Error('missing ' + s.src));
      document.head.appendChild(s);
    }).then(() => Promise.all(FACES[id].map(([family, weight, style, set, data]) => {
      const f = new FontFace(family, `url(data:font/woff2;base64,${data})`, { weight, style, unicodeRange: RANGE[set] });
      document.fonts.add(f);
      return f.load();
    }))).catch((e) => { console.warn('Theme fonts:', e.message); });   // without them, the computer's fonts are used
  }
  /* Resolves once the current theme's fonts can be measured and drawn. */
  const ready = () => (cur ? load(cur) : Promise.resolve());
  /* An exported SVG with the faces it uses inside, so it looks the same on any computer. */
  function embed(svg) {
    if (!cur || !FACES[cur]) return svg;
    const italic = /font-style="italic"/.test(svg), ext = EXT.test(svg);
    const use = FACES[cur].filter(([family, weight, style, set]) => (svg.includes(`font-family='${family}`) || svg.includes(`font-family='"${family}"`))
      && (style === 'normal' || italic) && (set === 'latin' || ext) && (weight === '400' || weight.includes(' ') || svg.includes(`font-weight="${weight}"`) || (weight === '700' && cur === 'cyan')));
    return svg.replace('>', `><style>${use.map(([family, weight, style, set, data]) => `@font-face{font-family:"${family}";font-weight:${weight};font-style:${style};unicode-range:${RANGE[set]};src:url(data:font/woff2;base64,${data}) format("woff2")}`).join('')}</style>`);
  }
  /* Draws again when the fonts arrive, as the cards are measured with them. */
  function refresh() { const id = cur; if (id) ready().then(() => { if (cur === id && onChange) onChange(); }); }

  const strokeAttrs = (s) => `stroke="${s.color}" stroke-width="${s.sw}" stroke-linejoin="round"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}${s.op != null ? ` opacity="${s.op}"` : ''}`;
  /* A link as SVG text: what is under it, the line, its decoration, the outcome that opened it. */
  function edge(t, e, simple) {
    const k = linkOf(e.cls), s = t.stroke(k);
    let o = (t.under ? t.under(e, k, s) : '') + `<path d="${e.d}" fill="none" ${strokeAttrs(s)}/>` + (t.deco ? t.deco(e, k, s) : '');
    if (e.dot) {
      const c = k.kind === 'req' ? (k.failed ? t.pal.refuted : t.pal.req) : t.pal[k.b] || t.pal.ink, op = k.st === 'off' || k.st === 'stub' ? 0.65 : 1;
      o += `<g opacity="${op}">${circ(e.dot.x, e.dot.y, simple ? 10 : 8.5, '#ffffff', `stroke="${c}" stroke-width="1.8"`)}<text x="${f1(e.dot.x)}" y="${f1(e.dot.y + 3.7)}" font-size="10.5" font-weight="700" text-anchor="middle" fill="${c}">${e.dot.icon}</text></g>`;
    }
    return o;
  }
  /* A card as one flat shape with its text colours, for the slide export. */
  function flatCard(t, kind, key) {
    const solid = t.solid && t.solid(kind, key), ink = (t.ink && t.ink(kind, key)) || {}, p = t.pal;
    const st = solid ? ink.st || p.ink : p[key] || (kind === 'final' && key === 'path' ? p.accent : t.id === 'riso' && kind === 'question' ? ink.st : p.ink);
    return { fill: solid || (t.bare && (kind === 'node' || kind === 'question') ? null : (t.id === 'riso' && p[key + '-bg']) || p.surface), line: kind === 'question' && t.id === 'sea' ? null : t.bare && (kind === 'node' || kind === 'question') ? null : solid || (t.id === 'riso' ? BLUE : st),
      st, ink: solid && ink.ink ? ink.ink : p.ink, soft: solid && ink.soft ? ink.soft : p.ink2, dash: !t.bare && (key === 'planned' || key === 'abandoned') };
  }
  /* The plain coloured bands of a backdrop: [[[x, y, w, h], colour]…]. */
  const zonesOf = (t, size, box) => (t.zones ? t.zones(field(size, box, size.gap)) : [[[box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0], t.pal.canvas]]);
  /* The size of a card's id: smaller when a large one would not fit beside the status. */
  const idSize = (t, kind, id) => (!t.idSize ? 12.5 : kind === 'concl' || kind === 'final' || id.length > 8 ? 13 : id.length > 5 ? 16 : t.idSize);
  const markSvg = (t, k, hgt) => `<svg class="mk" width="${f1(hgt * t.markBox[0] / t.markBox[1])}" height="${hgt}" viewBox="0 0 ${t.markBox[0]} ${t.markBox[1]}" aria-hidden="true">${t.mark(k)}</svg>`;

  /* Colours as CSS variables, one block per theme (the structure is in themes.css). */
  function css() {
    return IDS.map((id) => {
      const t = T[id];
      return `:root[data-look="${id}"]{color-scheme:light;${Object.entries(t.pal).map(([k, v]) => `--${k === 'surface2' ? 'surface-2' : k === 'ink2' ? 'ink-2' : k === 'ink3' ? 'ink-3' : k === 'line2' ? 'line-2' : k}:${v}`).join(';')};--done-bg:${t.pal['planned-bg']};`
        + `${Object.entries(t.kinds).map(([k, v]) => `--k-${k}:${v}`).join(';')};--font:${t.font.css};--mono:${t.font.css};--serif:${t.titles || t.font.css};--head:${t.head || 26}px;--id:${t.idSize || 12.5}px;--hyp:${t.hyp.size}px;--hyp-lh:${t.hyp.lh}px;--hyp-w:${t.hyp.bold || 600}${t.hypQ ? `;--hypq:${t.hypQ.size}px;--hypq-lh:${t.hypQ.lh}px` : ''}}`;
    }).join('\n');
  }

  /* A small picture of a theme for the chooser, drawn with its own functions. */
  function thumb(id) {
    const t = T[id], W = 660, H = 250, cards = [['question', null, 20, 70, 250, 100], ['node', 'refuted', 380, 12, 250, 96], ['node', 'supported', 380, 142, 250, 96]];
    const lines = (x, y, w, ink, bar) => (bar ? rect(x + 14, y + 8, 44, 10, bar) : '') + rect(x + 14, y + 40, w * 0.78, 10, ink, 'opacity="0.75"') + rect(x + 14, y + 60, w * 0.55, 10, ink, 'opacity="0.75"');
    if (!t) {
      const c = { refuted: '#c2413b', supported: '#2e8b57', bg: { refuted: '#fbe9e8', supported: '#e4f3ea' } };
      return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${rect(0, 0, W, H, '#f6f5f1')}${[[60], [190]].map(([y]) => path(`M270 120C325 120 325 ${y} 380 ${y}`, '#8a9099', 4)).join('')}${cards.map(([k, s, x, y, w, h]) => rect(x, y, w, h, '#ffffff', 'rx="10" stroke="#d9d5cb" stroke-width="2"') + rect(x, y, w, 28, s ? c.bg[s] : '#efede7', 'rx="8"') + rect(x, y, 7, h, s ? c[s] : '#1f2328', 'rx="3"') + lines(x, y, w, '#1f2328', s ? c[s] : '#1f2328')).join('')}</svg>`;
    }
    const line = { color: t.stroke(linkOf('e-root')) };
    const items = cards.map(([kind, s, x, y, w, h]) => ({ kind, x, y, w, h }));
    const bg = id === 'sea' ? rect(0, 0, W, H, '#f3e3b3') + `<path d="M318-10Q340 60 318 130T326 260H700V-10z" fill="#a5d3e4" stroke="#1d4f75" stroke-width="3"/>`
      : id === 'metro' ? rect(0, 0, W, H, '#ffffff') + rect(325, 0, 340, H, '#e3ebef') : id === 'riso' ? rect(0, 0, W, H, PAPER) + circ(120, 130, 110, 'url(#rt-half)', 'opacity="0.6"') : rect(0, 0, W, H, t.pal.canvas);
    const ends = { metro: [[38, 90], [398, 32], [398, 162]], patch: [[246, 148], [404, 86], [404, 216]] }[id] || [[270, 120], [380, 60], [380, 190]];
    const link = (b) => { const d = id === 'patch' ? `M${P(ends[0])}C${P([310, ends[0][1] + 40])} ${P([350, b[1] + 40])} ${P(b)}` : id === 'metro' || id === 'riso' ? `M${P(ends[0])}H325V${b[1]}H${b[0]}` : `M${P(ends[0])}L310 ${ends[0][1]}L350 ${b[1]}H${b[0]}`; return path(d, line.color.color, Math.max(4, line.color.sw * 1.2), 'stroke-linejoin="round"'); };
    const skins = cards.map(([kind, s, x, y, w, h]) => {
      const ik = (t.ink && t.ink(kind, s)) || {}, m = t.pad(kind, false);
      return `<g transform="translate(${x},${y})">${t.skin(kind, s, w, h, { dir: 'lr' })}</g>` + (id === 'patch' ? rect(x + 26, y + 10, 60, 10, ik.st || t.pal[s]) + rect(x + 14, y + 32, w * 0.7, 9, t.pal.ink, 'opacity="0.75"') : lines(x, y + (m.t ? 10 : id === 'riso' ? 6 : 0), w, ik.ink || t.pal.ink, id === 'riso' && s ? null : id === 'sea' && s ? null : ik.head || ik.st || t.pal[s]));
    }).join('');
    const lk = link(ends[1]) + link(ends[2]);
    return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${bg}${t.over ? skins + lk : lk + skins}</svg>`;
  }

  function apply() {
    const d = document.documentElement;
    if (cur) d.dataset.look = cur; else delete d.dataset.look;
    const b = document.getElementById('btnTheme');
    if (b) b.title = `Theme: ${cur ? T[cur].name : 'Classic'}. Choose how the app, the tree and its exports look`;
    document.querySelectorAll('.legend .lg').forEach((x) => {   // the sign of each status, before its name
      const k = (x.className.match(/st-(\w+)/) || [])[1], old = x.querySelector('.mk');
      if (old) old.remove();
      if (cur && k) x.insertAdjacentHTML('afterbegin', markSvg(T[cur], k, 17));
    });
  }

  function set(id) {
    cur = IDS.includes(id) ? id : null;
    put(KEY, cur);
    ownFont = false; put(FONT_KEY, null);   // a new theme starts with its own font
    apply();
    if (onChange) onChange();
    refresh();
  }
  /* the tree's font menu: the theme's font, or one of the plan's */
  function useOwnFont(yes) { ownFont = !!yes; put(FONT_KEY, yes ? 'off' : null); }

  /* The chooser: a window of pictures; a click applies the theme at once. */
  function open(anchor) {
    const d = document.createElement('dialog');
    d.className = 'popmenu th-pop';
    const fill = () => {
      d.innerHTML = `<div class="pm-title">Theme of the app, the tree and its exports. Kept on this computer, not in the file.</div>
        <div class="th-grid" role="radiogroup" aria-label="Theme">${[null, ...IDS].map((id) => `<button type="button" role="radio" aria-checked="${id === cur}" class="th-item${id === cur ? ' on' : ''}" data-theme-id="${id || ''}">
          ${thumb(id)}<b>${id ? T[id].name : 'Classic'}</b><span class="hint">${id ? T[id].hint : 'The normal look, light or dark like your computer'}</span></button>`).join('')}</div>`;
    };
    fill();
    d.addEventListener('click', (e) => {
      const b = e.target.closest('[data-theme-id]');
      if (b) { set(b.dataset.themeId || null); fill(); const f = d.querySelector('.th-item.on'); if (f) f.focus(); }
      else if (e.target === d) d.close();
    });
    d.addEventListener('close', () => d.remove());
    document.body.appendChild(d);
    d.showModal();
    const r = anchor.getBoundingClientRect(), w = d.offsetWidth;
    d.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px';
    d.style.top = r.bottom + 6 + 'px';
  }

  if (typeof document !== 'undefined' && document.head && document.createElement) {
    const st = document.createElement('style');
    st.textContent = css();
    document.head.appendChild(st);
    document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${IDS.map((id) => T[id].defs || '').join('')}</defs></svg>`);
    apply();
  }

  function init(h) {
    onChange = h;
    const b = document.getElementById('btnTheme');
    if (b) b.onclick = () => open(b);
    apply();
    refresh();
  }

  RT.theme = { init, on, set, fontOf, themed: () => !!cur, ownFont: () => ownFont, useOwnFont, addFonts, ready, embed, edge, linkOf, flatCard, zonesOf, idSize, markSvg, kinds: () => (cur ? T[cur].kinds : null), IDS, themes: T };
})(window.RT);
