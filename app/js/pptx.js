/* Research Tree — the tree as one PowerPoint slide (.pptx, 16:9), drawn with
 * editable shapes: each card is a rounded rectangle with its text, joined to
 * its parent by a connector, so cards can be moved and edited in PowerPoint,
 * Keynote or Google Slides. Same layout as the image export (export.js).
 * The file is written here, with no library: a .pptx is a zip of XML files. */
(function (RT) {
  'use strict';

  const M = RT.model;

  /* ---------- a minimal zip writer (files stored, not compressed) ---------- */
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

  function zip(files) { // [{name, text}]
    const enc = new TextEncoder(), parts = [], central = [];
    const d = new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data);
      const head = new DataView(new ArrayBuffer(30));
      head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x0800, true); // UTF-8 names
      head.setUint16(8, 0, true); head.setUint16(10, time, true); head.setUint16(12, date, true);
      head.setUint32(14, crc, true); head.setUint32(18, data.length, true); head.setUint32(22, data.length, true);
      head.setUint16(26, name.length, true); head.setUint16(28, 0, true);
      parts.push(new Uint8Array(head.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true); c.setUint16(12, time, true); c.setUint16(14, date, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + data.length;
    }
    const size = central.reduce((s, p) => s + p.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, size, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
  }

  /* ---------- the package around the slide ---------- */
  const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  const rels = (list) => XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type.startsWith('http') ? type : REL + type}" Target="${target}"/>`).join('') + '</Relationships>';
  const CT = 'application/vnd.openxmlformats-officedocument.';
  const EMPTY_TREE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  const SW = 12192000, SH = 6858000; // 16:9, 13.33 × 7.5 inches

  function theme(font) {
    const c = (name, hex) => `<a:${name}><a:srgbClr val="${hex}"/></a:${name}>`;
    const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
    const ln = (w) => `<a:ln w="${w}"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>`;
    return XML + `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Research Tree"><a:themeElements>
<a:clrScheme name="Research Tree"><a:dk1><a:srgbClr val="1F2328"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>${c('dk2', '555D66')}${c('lt2', 'EFEDE7')}
${c('accent1', '3B5BDB')}${c('accent2', '2E8B57')}${c('accent3', 'C2413B')}${c('accent4', 'B7791F')}${c('accent5', '2F6FD6')}${c('accent6', '858B94')}${c('hlink', '3B5BDB')}${c('folHlink', '6F42C1')}</a:clrScheme>
<a:fontScheme name="Research Tree"><a:majorFont><a:latin typeface="${font}"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="${font}"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>
<a:fmtScheme name="Research Tree"><a:fillStyleLst>${fill}${fill}${fill}</a:fillStyleLst><a:lnStyleLst>${ln(6350)}${ln(12700)}${ln(19050)}</a:lnStyleLst>
<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>
<a:bgFillStyleLst>${fill}${fill}${fill}</a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
  }

  function pkg(slideXml, title, font) {
    const esc = xesc, now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const lvl = '<a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr>';
    return [
      { name: '[Content_Types].xml', text: XML + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/ppt/presentation.xml" ContentType="${CT}presentationml.presentation.main+xml"/>
<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${CT}presentationml.slideMaster+xml"/>
<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${CT}presentationml.slideLayout+xml"/>
<Override PartName="/ppt/slides/slide1.xml" ContentType="${CT}presentationml.slide+xml"/>
<Override PartName="/ppt/theme/theme1.xml" ContentType="${CT}theme+xml"/>
<Override PartName="/ppt/presProps.xml" ContentType="${CT}presentationml.presProps+xml"/>
<Override PartName="/ppt/viewProps.xml" ContentType="${CT}presentationml.viewProps+xml"/>
<Override PartName="/ppt/tableStyles.xml" ContentType="${CT}presentationml.tableStyles+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
<Override PartName="/docProps/app.xml" ContentType="${CT}extended-properties+xml"/></Types>` },
      { name: '_rels/.rels', text: rels([['rId1', 'officeDocument', 'ppt/presentation.xml'], ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], ['rId3', 'extended-properties', 'docProps/app.xml']]) },
      { name: 'docProps/core.xml', text: XML + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>` },
      { name: 'docProps/app.xml', text: XML + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Research Tree</Application><Slides>1</Slides></Properties>' },
      { name: 'ppt/presentation.xml', text: XML + `<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId2"/></p:sldIdLst><p:sldSz cx="${SW}" cy="${SH}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>` },
      { name: 'ppt/_rels/presentation.xml.rels', text: rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'slide', 'slides/slide1.xml'], ['rId3', 'presProps', 'presProps.xml'], ['rId4', 'viewProps', 'viewProps.xml'], ['rId5', 'theme', 'theme/theme1.xml'], ['rId6', 'tableStyles', 'tableStyles.xml']]) },
      { name: 'ppt/presProps.xml', text: XML + `<p:presentationPr ${NS}/>` },
      { name: 'ppt/viewProps.xml', text: XML + `<p:viewPr ${NS}><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:gridSpacing cx="76200" cy="76200"/></p:viewPr>` },
      { name: 'ppt/tableStyles.xml', text: XML + '<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>' },
      { name: 'ppt/theme/theme1.xml', text: theme(font) },
      { name: 'ppt/slideMasters/slideMaster1.xml', text: XML + `<p:sldMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${EMPTY_TREE}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle>${lvl}</p:titleStyle><p:bodyStyle>${lvl}</p:bodyStyle><p:otherStyle>${lvl}</p:otherStyle></p:txStyles></p:sldMaster>` },
      { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', text: rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]) },
      { name: 'ppt/slideLayouts/slideLayout1.xml', text: XML + `<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${EMPTY_TREE}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>` },
      { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', text: rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]) },
      { name: 'ppt/slides/slide1.xml', text: slideXml },
      { name: 'ppt/slides/_rels/slide1.xml.rels', text: rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']]) },
    ];
  }

  /* ---------- the slide ---------- */
  // XML text: escaped, and without characters XML does not allow
  const xesc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '')
    .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hex = (c) => c.replace('#', '').toUpperCase();
  const clr = (c, alpha) => `<a:solidFill><a:srgbClr val="${hex(c)}">${alpha != null && alpha < 1 ? `<a:alpha val="${Math.round(alpha * 100000)}"/>` : ''}</a:srgbClr></a:solidFill>`;
  const E = Math.round;

  /* A run of text. o: {size (pt), color, bold, italic, font, alpha, strike} */
  function run(text, o) {
    if (!text) return '';
    return `<a:r><a:rPr lang="en-US" sz="${E(o.size * 100)}"${o.bold ? ' b="1"' : ''}${o.italic ? ' i="1"' : ''}${o.strike ? ' strike="sngStrike"' : ''}${o.spc ? ` spc="${o.spc}"` : ''} dirty="0">${clr(o.color, o.alpha)}${o.font ? `<a:latin typeface="${xesc(o.font)}"/>` : ''}</a:rPr><a:t>${xesc(text)}</a:t></a:r>`;
  }
  const para = (runs, o) => `<a:p><a:pPr${o && o.align ? ` algn="${o.align}"` : ''}><a:lnSpc><a:spcPct val="${(o && o.line) || 100000}"/></a:lnSpc><a:spcBef><a:spcPts val="${E(((o && o.before) || 0) * 100)}"/></a:spcBef></a:pPr>${runs}<a:endParaRPr lang="en-US" sz="${E(((o && o.size) || 10) * 100)}" dirty="0"/></a:p>`;

  function shape(id, name, x, y, w, h, o) {
    const geom = o.geom || 'rect';
    const av = o.adj != null ? `<a:avLst><a:gd name="adj" fmla="val ${o.adj}"/></a:avLst>` : '<a:avLst/>';
    const ins = o.inset || [0, 0, 0, 0];
    return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${xesc(name)}"/><p:cNvSpPr${o.textBox ? ' txBox="1"' : ''}/><p:nvPr/></p:nvSpPr>
<p:spPr><a:xfrm><a:off x="${E(x)}" y="${E(y)}"/><a:ext cx="${Math.max(1, E(w))}" cy="${Math.max(1, E(h))}"/></a:xfrm><a:prstGeom prst="${geom}">${av}</a:prstGeom>${o.fill ? clr(o.fill, o.fillAlpha) : '<a:noFill/>'}${o.line ? `<a:ln w="${E(o.lineW || 12700)}">${clr(o.line, o.lineAlpha)}</a:ln>` : '<a:ln><a:noFill/></a:ln>'}</p:spPr>
<p:txBody><a:bodyPr wrap="${o.wrap === false ? 'none' : 'square'}" lIns="${E(ins[0])}" tIns="${E(ins[1])}" rIns="${E(ins[2])}" bIns="${E(ins[3])}" anchor="${o.anchor || 't'}" rtlCol="0"><a:${o.fit || 'noAutofit'}/></a:bodyPr><a:lstStyle/>${o.paras || '<a:p><a:endParaRPr lang="en-US" dirty="0"/></a:p>'}</p:txBody></p:sp>`;
  }

  /* A curved connector from one card's connection site to another's (sites
   * of a rounded rectangle: 0 top, 1 left, 2 bottom, 3 right). The preset
   * curve leaves and arrives sideways; for a vertical flow it is turned a
   * quarter, its box then measured the other way round. Points in EMU. */
  function connector(id, from, to, x1, y1, x2, y2, st, vert, sites) {
    const dash = st.dash ? `<a:prstDash val="${st.dash.startsWith('6') ? 'dash' : 'sysDash'}"/>` : '';
    const dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1), cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
    // turned a quarter clockwise, the curve's start (its top left) lands top
    // right and heads down: mirror it to match where this edge goes
    const flipH = vert ? y2 < y1 : x2 < x1, flipV = vert ? x2 > x1 : y2 < y1;
    const w = vert ? dy : dx, h = vert ? dx : dy;
    const xf = `<a:xfrm${vert ? ' rot="5400000"' : ''}${flipH ? ' flipH="1"' : ''}${flipV ? ' flipV="1"' : ''}><a:off x="${E(cx - w / 2)}" y="${E(cy - h / 2)}"/><a:ext cx="${E(w)}" cy="${E(h)}"/></a:xfrm>`;
    return `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${id}" name="Connector ${id}"/><p:cNvCxnSpPr>${from ? `<a:stCxn id="${from}" idx="${sites[0]}"/>` : ''}${to ? `<a:endCxn id="${to}" idx="${sites[1]}"/>` : ''}</p:cNvCxnSpPr><p:nvPr/></p:nvCxnSpPr>
<p:spPr>${xf}<a:prstGeom prst="curvedConnector3"><a:avLst/></a:prstGeom><a:ln w="${E(st.sw * 9525)}">${clr(st.color, st.op)}${dash}</a:ln></p:spPr></p:cxnSp>`;
  }

  /* A link drawn as a freeform curve, like in the app (one that loops round
   * because its child is not in a later level). segs: [['M', p], ['C', p, p, p],
   * ['L', p]] with points in EMU. */
  function freeform(id, segs, st) {
    const all = segs.flatMap(([, ...ps]) => ps);
    const x0 = Math.min(...all.map((p) => p[0])), y0 = Math.min(...all.map((p) => p[1]));
    const w = Math.max(1, Math.max(...all.map((p) => p[0])) - x0), h = Math.max(1, Math.max(...all.map((p) => p[1])) - y0);
    const P = (p) => `<a:pt x="${E(p[0] - x0)}" y="${E(p[1] - y0)}"/>`;
    const tag = { M: 'moveTo', C: 'cubicBezTo', L: 'lnTo' };
    const path = segs.map(([c, ...ps]) => `<a:${tag[c]}>${ps.map(P).join('')}</a:${tag[c]}>`).join('');
    const dash = st.dash ? `<a:prstDash val="${st.dashType || 'dash'}"/>` : '';
    const arrow = st.arrow ? '<a:tailEnd type="triangle" w="sm" len="sm"/>' : '';
    return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Link ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${E(x0)}" y="${E(y0)}"/><a:ext cx="${E(w)}" cy="${E(h)}"/></a:xfrm>
<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${E(w)}" h="${E(h)}" fill="none">${path}</a:path></a:pathLst></a:custGeom>
<a:noFill/><a:ln w="${E(st.sw * 9525)}">${clr(st.color, st.op)}${dash}${arrow}</a:ln></p:spPr></p:sp>`;
  }

  function slide(plan) {
    const X = RT.exporter, PAL = X.PAL, T = RT.theme.on();
    const font = RT.theme.fontOf(plan).office, mono = T ? font : 'Consolas';
    const { idx, items, size } = X.layout(plan, 0);
    const IN = 914400;
    const top = 1.05 * IN, bottom = SH - 0.5 * IN, left = 0.45 * IN, right = SW - 0.45 * IN;
    const s = Math.min((right - left) / size.w, (bottom - top) / size.h, 9525 * 1.3); // EMU per pixel
    const ox = left + Math.max(0, (right - left - size.w * s) / 2), oy = top;
    const px = (v) => v * s, pt = (v) => (v * s) / 12700 * 0.96; // px of the layout → EMU, → points
    const X0 = (v) => ox + px(v), Y0 = (v) => oy + px(v);
    const memo = {};
    let nid = 2;
    const out = [];
    if (T) {   // the theme's colours behind the tree, as plain bands
      out.push(shape(nid++, 'Background', 0, 0, SW, SH, { fill: PAL.bg }));
      const y0 = 1.02 * IN, y1 = SH - 0.46 * IN, box = { x0: -ox / s, y0: (y0 - oy) / s, x1: (SW - ox) / s, y1: (y1 - oy) / s };
      for (const [[x, y, w, h], fill] of RT.theme.zonesOf(T, size, box)) if (w > 1 && h > 1) out.push(shape(nid++, 'Band', X0(x), Y0(y), px(w), px(h), { fill }));
    }

    // title and question(s)
    const sub = plan.studies.length ? plan.studies.map((x) => `${M.studyLabel(plan, x.id)}: ${x.title.trim() || '…'}`).join('   ·   ')
      : plan.questions.length > 1 ? plan.questions.map((q, i) => `RQ${i + 1}: ${q.text.trim() || '…'}`).join('   ·   ') : plan.questions[0].text.trim();
    out.push(shape(nid++, 'Title', left, 0.32 * IN, right - left, 0.45 * IN, { textBox: true, wrap: true, fit: 'normAutofit',
      paras: para(run(plan.title.trim() || 'Untitled project', { size: 24, bold: true, color: PAL.ink, font }), { size: 24 }) }));
    if (sub) {
      out.push(shape(nid++, 'Research question', left, 0.72 * IN, right - left, 0.3 * IN, { textBox: true, fit: 'normAutofit',
        paras: para(run(sub, { size: 13, italic: true, color: PAL.ink2, font }), { size: 13 }) }));
    }

    // level labels
    for (const l of RT.tree.levelList(plan, idx, items, size)) {
      out.push(shape(nid++, 'Level', X0(l.x), Y0(l.y + 2), px(l.w + 40), px(18), { textBox: true, wrap: false,
        paras: para(run(T ? l.text : l.text.toUpperCase(), { size: Math.max(6, pt(T ? 12 : 10.5)), bold: true, color: l.done ? PAL.done : PAL.level, spc: T ? 0 : 60, font: T ? font : null }), {}) }));
    }

    /* Any card in a theme: one flat shape in its colours, its text, and its station on the transit map. */
    function themed(it) {
      const n = it.node, k = it.kind, key = RT.tree.skinKey(it, plan, memo), C = RT.theme.flatCard(T, k, key), c = it.c, P = it.pad, w = it.w || RT.tree.CARD_W, HO = X.hypOf(it), simple = X.simple();
      const a = n && M.pathState(plan, n, memo) === 'off' ? 0.5 : 1, R = (t, o) => run(t, Object.assign({ font, alpha: a }, o));
      const id = k === 'question' || k === 'recap' ? M.rqLabel(plan, it.q.id) : k === 'study' ? M.studyLabel(plan, it.study.id) : idx.tag(n.id, k === 'node' ? 'H' : 'C');
      const badge = k === 'node' ? M.badge(n) + (n.confidence != null && !simple ? `   ${n.confidence}%` : '') : k === 'question' ? 'Research question' : k === 'study' ? X.studyBadge(plan, it.study).toLowerCase() : k === 'recap' ? `Recap   ${c.r.tested} of ${c.r.total} tested`
        : k === 'final' ? `${M.FINAL_ICON} Final conclusion   ${M.FINAL_LABEL[key]}` : n.outcome ? `${M.ICON[n.outcome]} ${M.OUTCOME_LABEL[n.outcome]}` : 'Not concluded yet';
      const ps = [para(R(id, { size: pt(13), bold: true, color: C.st }) + R('   ' + badge, { size: pt(11), bold: true, color: C.st }), { size: pt(13) })];
      if (c.hyp.length) ps.push(para(R(c.hyp.join(' '), { size: pt(HO.size * 0.96), bold: true, color: C.ink, strike: key === 'abandoned' }), { before: pt(7), line: 94000, size: pt(HO.size) }));
      if (c.text) { const fs = c.font ? parseFloat(c.font.split(' ')[1]) : 12; ps.push(para(R(c.text.join(' '), { size: pt(fs), bold: !!c.font, italic: c.empty, color: c.empty ? C.soft : C.ink }), { before: pt(8), size: pt(fs) })); }
      if (k === 'recap') {
        if (c.empty) ps.push(para(R(c.empty.join(' '), { size: pt(12), italic: true, color: C.soft }), { before: pt(8), size: pt(12) }));
        const row = (x, i, color, icon, bold) => ps.push(para(R(`${x.tag} ${icon} `, { size: pt(11.5), bold: true, color }) + R(x.lines.join(' '), { size: pt(12), bold, italic: x.empty, color: x.empty ? C.soft : C.ink }), { before: pt(i ? 5 : 8), size: pt(12) }));
        c.answers.forEach((x, i) => row(x, i, PAL.accent, M.FINAL_ICON, true));
        c.rows.forEach((x, i) => row(x, i, PAL[x.n.outcome], M.ICON[x.n.outcome], false));
      } else for (const x of c.rows) ps.push(para(R(x.tag ? x.tag + ' ' : '', { size: pt(11), bold: true, color: /(^|·)C/.test(x.tag) ? C.st : PAL.ink3 }) + R(x.lines.join(' '), { size: pt(11.5), color: x.color }), { before: pt(3), size: pt(12) }));
      const o = shape(ids.get(it), id, X0(it.x), Y0(it.y), px(w), px(it.h), { geom: 'rect', fill: C.fill, fillAlpha: a, line: C.line, lineAlpha: a, lineW: Math.max(9525, 1.5 * s),
        inset: [px(10 + P.l), px(6 + P.t), px(6 + P.r), px(3)], paras: ps.join('') });
      if (!T.bare || (k !== 'node' && k !== 'question')) return o;
      const r = k === 'question' ? 14 : 10, q = { lr: [18, 20], rl: [w - 18, 20], tb: [20, 18], bt: [20, it.h - 18] }[size.dir];
      return o + shape(nid++, 'Station', X0(it.x + q[0] - r), Y0(it.y + q[1] - r), px(2 * r), px(2 * r), { geom: 'ellipse', fill: n && n.outcome ? PAL[n.outcome] : '#ffffff', line: n && key === 'planned' ? PAL.planned : PAL.ink, lineW: 4 * s });
    }

    // card ids first: connectors refer to them (drawing order is the order in the file)
    const ids = new Map();
    items.forEach((it) => ids.set(it, nid++));

    // edges: each child to its main parent, then the extra parents (dashed)
    const W = RT.tree.CARD_W;
    const vert = RT.tree.vertical(size.dir);
    const sites = { lr: [3, 1], rl: [1, 3], tb: [2, 0], bt: [0, 2] }[size.dir];
    const dots = [];
    const at = (p) => [X0(p[0]), Y0(p[1])];
    const lines = [];
    for (const e of RT.tree.edgeList(plan, items, size)) {
      const st = X.edgeStyle(e.cls), out = lines;
      if (T) st.sw *= Math.min(1.3, s / 9525);   // a theme's thick lines shrink with the tree
      if (e.loop) out.push(freeform(nid++, e.segs.map(([c, ...ps]) => [c, ...ps.map(at)]), st));
      else {
        const a = at(e.segs[0][1]), lastSeg = e.segs[e.segs.length - 1], b = at(lastSeg[lastSeg.length - 1]);
        out.push(connector(nid++, ids.get(e.from), e.to ? ids.get(e.to) : 0, a[0], a[1], b[0], b[1], st, vert, sites));
      }
      if (e.dot) dots.push({ x: e.dot.x, y: e.dot.y, icon: e.dot.icon, st: T ? Object.assign({}, st, { color: PAL[RT.theme.linkOf(e.cls).b] || PAL.req }) : st });
    }
    for (const d of dots) {
      const r = X.dotR(), out = lines;
      out.push(shape(nid++, 'Outcome', X0(d.x - r), Y0(d.y - r), px(2 * r), px(2 * r), { geom: 'ellipse', fill: PAL.surface, line: d.st.color, lineAlpha: Math.max(d.st.op, 0.5), lineW: 1.4 * s, anchor: 'ctr', wrap: false,
        paras: para(run(d.icon, { size: Math.max(5, pt(9.5)), bold: true, color: d.st.color, alpha: Math.max(d.st.op, 0.5) }), { align: 'ctr' }) }));
    }

    // cards (a theme's cables go over them)
    if (!(T && T.over)) out.push(...lines);
    const H = X.HEAD, PADX = X.PAD_X;
    const endBar = (it, w, color, a) => {   // the bar that closes a box at the end of the tree
      const b = RT.tree.endBar(size.dir, w, it.h);
      return shape(nid++, 'End', X0(it.x + b.x), Y0(it.y + b.y), px(b.w), px(b.h), { geom: 'rect', fill: color, fillAlpha: a, line: color, lineAlpha: a, lineW: 2 * s });
    };
    items.forEach((it) => {
      if (T) { out.push(themed(it)); return; }
      if (it.kind === 'concl') {   // a conclusion box: outlined in its outcome's colour
        const n = it.node, k = n.outcome || (n.status === 'abandoned' ? 'abandoned' : 'planned'), st = PAL[k];
        const a = M.pathState(plan, n, memo) === 'off' ? 0.5 : 1, CW = RT.tree.CONC_W;
        const head = run(idx.tag(n.id, 'C'), { size: pt(12), bold: true, color: st, font: mono, alpha: a })
          + run('   ' + (n.outcome ? M.ICON[n.outcome] + ' ' + M.OUTCOME_LABEL[n.outcome] : 'Not concluded yet'), { size: pt(10.5), bold: true, color: st, alpha: a });
        const body = run(it.c.text.join(' '), { size: pt(12), color: it.c.empty ? PAL.ink3 : PAL.ink, italic: it.c.empty, font, alpha: a });
        out.push(shape(ids.get(it), idx.tag(n.id, 'C'), X0(it.x), Y0(it.y), px(CW), px(it.h), {
          geom: 'roundRect', adj: E((14 / Math.min(CW, it.h)) * 100000), fill: PAL[k + '-bg'], fillAlpha: a, line: st, lineAlpha: a, lineW: Math.max(9525, 1.5 * s),
          inset: [px(PADX), px(6), px(PADX - 2), px(4)], paras: para(head, { size: pt(12) }) + para(body, { before: pt(8), size: pt(12) }),
        }));
        return;
      }
      if (it.kind === 'final') {   // a final conclusion: solid in the accent colour once reached, closed by a bar
        const n = it.node, ps = M.pathState(plan, n, memo), on = ps === 'path', st = on ? '#ffffff' : PAL.ink2, edge = on ? PAL.accent : PAL.ink3;
        const a = ps === 'off' ? 0.5 : 1;
        const head = run(idx.tag(n.id, 'C'), { size: pt(12), bold: true, color: st, font: mono, alpha: a })
          + run('   ' + M.FINAL_ICON + ' Final conclusion', { size: pt(11), bold: true, color: st, font, alpha: a })
          + run('   ' + M.FINAL_LABEL[ps], { size: pt(10.5), color: st, font, alpha: a });
        const fs = parseFloat(it.c.font.split(' ')[1]);
        const body = run(it.c.text.join(' '), { size: pt(fs), bold: true, color: on ? '#ffffff' : it.c.empty ? PAL.ink3 : PAL.ink, italic: it.c.empty, font, alpha: a });
        out.push(shape(ids.get(it), idx.tag(n.id, 'C'), X0(it.x), Y0(it.y), px(W), px(it.h), {
          geom: 'roundRect', adj: E((12 / Math.min(W, it.h)) * 100000), fill: on ? PAL.accent : '#ffffff', fillAlpha: a, line: edge, lineAlpha: a, lineW: Math.max(12700, 2 * s),
          inset: [px(PADX), px(6), px(PADX - 2), px(4)], paras: para(head, { size: pt(12) }) + para(body, { before: pt(8), size: pt(fs) }),
        }), endBar(it, W, edge, a));
        return;
      }
      if (it.kind === 'recap') {   // what the question's tree found
        const r = it.c.r, RW = RT.tree.RECAP_W, edge = it.c.empty ? PAL.ink3 : PAL.ink;
        const head = run(M.rqLabel(plan, it.q.id), { size: pt(12), bold: true, color: PAL.ink, font: mono })
          + run('   Recap', { size: pt(12.5), bold: true, color: PAL.ink, font }) + run(`   ${r.tested} of ${r.total} tested`, { size: pt(11), color: PAL.ink2, font });
        const ps = [para(head, { size: pt(12) })];
        if (it.c.empty) ps.push(para(run(it.c.empty.join(' '), { size: pt(12), italic: true, color: PAL.ink3, font }), { before: pt(8), size: pt(12) }));
        it.c.answers.forEach((row, k) => {   // the final conclusions reached
          ps.push(para(run(row.tag + ' ', { size: pt(11), bold: true, color: PAL.accent, font: mono }) + run(M.FINAL_ICON + ' ', { size: pt(12), bold: true, color: PAL.accent, font })
            + run(row.lines.join(' '), { size: pt(12), bold: true, color: row.empty ? PAL.ink3 : PAL.ink, italic: row.empty, font }), { before: pt(k ? 5 : 8), size: pt(12) }));
        });
        it.c.rows.forEach((row, k) => {
          const c = PAL[row.n.outcome];
          ps.push(para(run(row.tag + ' ', { size: pt(11), bold: true, color: c, font: mono }) + run(M.ICON[row.n.outcome] + ' ', { size: pt(12), bold: true, color: c, font })
            + run(row.lines.join(' '), { size: pt(12), color: row.empty ? PAL.ink3 : PAL.ink, italic: row.empty, font }), { before: pt(k ? 5 : it.c.answers.length ? 14 : 8), size: pt(12) }));
        });
        out.push(shape(ids.get(it), M.rqLabel(plan, it.q.id) + ' recap', X0(it.x), Y0(it.y), px(RW), px(it.h), {
          geom: 'roundRect', adj: E((12 / Math.min(RW, it.h)) * 100000), fill: '#ffffff', line: edge, lineW: Math.max(12700, 2 * s),
          inset: [px(PADX), px(6), px(PADX - 2), px(4)], paras: ps.join(''),
        }), endBar(it, RW, edge, 1));
        return;
      }
      if (it.kind === 'study') {   // a study or paper: filled, the level above the questions
        const lab = M.studyLabel(plan, it.study.id), HY = X.hyp();
        const head = run(lab, { size: pt(12), bold: true, color: '#ffffff', font: mono }) + run('   ' + X.studyBadge(plan, it.study), { size: pt(9.5), bold: true, color: '#ffffff', spc: 40 });
        out.push(shape(ids.get(it), lab, X0(it.x), Y0(it.y), px(W), px(it.h), {
          geom: 'roundRect', adj: E((10 / Math.min(W, it.h)) * 100000), fill: PAL.ink, line: PAL.ink, lineW: Math.max(9525, 1.6 * s),
          inset: [px(4 + PADX), px(6), px(PADX - 2), px(4)],
          paras: para(head, { size: pt(12) }) + para(run(it.c.hyp.join(' '), { size: pt(HY.size), bold: true, color: '#ffffff', font }), { before: pt(8), line: 96000, size: pt(HY.size) }),
        }));
        return;
      }
      const n = it.node, v = n ? M.visual(n) : null;
      const st = n ? PAL[v] : PAL.ink, stBg = n ? PAL[v + '-bg'] : PAL.surface2;
      const a = n && M.pathState(plan, n, memo) === 'off' ? 0.5 : 1;
      const simple = X.simple(), HY = X.hyp();
      const head = n
        ? run(idx.tag(n.id), { size: pt(12), bold: true, color: st, font: mono, alpha: a })
          + run('   ' + M.badge(n).toUpperCase(), { size: pt(9.5), bold: true, color: st, alpha: a, spc: 40 })
          + (n.confidence != null && !simple ? run('   ' + n.confidence + '%', { size: pt(10), bold: true, color: PAL.ink2, alpha: a }) : '')
          + (n.test.lockedAt && !simple ? run('   locked', { size: pt(9.5), color: PAL.ink3, alpha: a }) : '')
        : run(M.rqLabel(plan, it.q.id), { size: pt(12), bold: true, color: st, font: mono }) + run('   RESEARCH QUESTION', { size: pt(9.5), bold: true, color: st, spc: 40 });
      const ps = [para(head, { size: pt(12) })];
      ps.push(para(run(it.c.hyp.join(' '), { size: pt(HY.size), bold: true, color: PAL.ink, font, alpha: a, strike: v === 'abandoned' }), { before: pt(simple ? 10 : 8), line: 96000, size: pt(HY.size) }));
      for (const r of it.c.rows) {
        ps.push(para(run(r.tag ? r.tag + ' ' : '', { size: pt(11), bold: true, color: /(^|·)C/.test(r.tag) ? st : PAL.ink3, font: mono, alpha: a })
          + run(r.lines.join(' '), { size: pt(12), color: r.color, font, alpha: a }), { before: pt(4), size: pt(12) }));
      }
      out.push(shape(ids.get(it), n ? idx.tag(n.id) : M.rqLabel(plan, it.q.id), X0(it.x), Y0(it.y), px(W), px(it.h), {
        geom: 'roundRect', adj: E((10 / Math.min(W, it.h)) * 100000), fill: n ? '#ffffff' : stBg, line: st, lineAlpha: a, lineW: Math.max(9525, 1.6 * s),
        inset: [px(4 + PADX), px(6), px(PADX - 2), px(4)], paras: ps.join(''),
      }));
    });

    if (T && T.over) out.push(...lines);

    // legend
    const keys = ['planned', 'running', 'supported', 'refuted', 'inconclusive', 'abandoned'];
    const legend = keys.map((k) => run('■ ', { size: 10, color: PAL[k] }) + run(k[0].toUpperCase() + k.slice(1) + '     ', { size: 10, color: PAL.ink2, font })).join('');
    out.push(shape(nid++, 'Legend', left, SH - 0.42 * IN, right - left, 0.28 * IN, { textBox: true, wrap: false, paras: para(legend, {}) }));
    out.push(shape(nid++, 'Credit', left, SH - 0.42 * IN, right - left, 0.28 * IN, { textBox: true, wrap: false,
      paras: para(run(RT.util.date(new Date().toISOString()) + ' · Research Tree', { size: 9, color: PAL.ink3, font }), { align: 'r' }) }));

    return XML + `<p:sld ${NS}><p:cSld><p:spTree>${EMPTY_TREE}\n${out.join('\n')}\n</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
  }

  function pptx(plan) {
    return zip(pkg(slide(plan), plan.title.trim() || 'Research project', RT.theme.fontOf(plan).office));
  }

  // the pieces, for the calendar's slide (calexport.js)
  const lib = { zip, pkg, shape, run, para, freeform, E, XML, NS, EMPTY_TREE, SW, SH };
  RT.pptx = { slide: pptx, zip, lib };
})(window.RT);
