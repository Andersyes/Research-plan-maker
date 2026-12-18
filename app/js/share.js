/* Research Tree — a plan as one web page to share: anyone opens it in a
 * browser and reads the tree and the research story, nothing to install.
 * The page also carries the whole plan, so Research Tree opens it like a
 * plan file (Open…, or drop it on the window) to edit or comment. */
(function (RT) {
  'use strict';

  const esc = (s) => RT.util.esc(s);

  const CSS = `
:root { --bg:#f6f5f1; --surface:#fff; --ink:#1f2328; --ink-2:#555d66; --ink-3:#8a9099; --line:#d9d5cb; --accent:#3b5bdb;
  --supported:#2e8b57; --refuted:#c2413b; --inconclusive:#b7791f; --abandoned:#9a9fa6; --running:#2f6fd6; --planned:#858b94;
  --serif:"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif; --font:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; --mono:ui-monospace,"SF Mono",Menlo,Consolas,monospace; }
@media (prefers-color-scheme: dark) { :root { --bg:#15171b; --surface:#1e2127; --ink:#e6e8eb; --ink-2:#a8afb8; --ink-3:#747c86; --line:#353b44; --accent:#7b96ff;
  --supported:#52bd86; --refuted:#ec6d65; --inconclusive:#e3a842; --abandoned:#6f767e; --running:#6a9ef2; --planned:#959ca6; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.62 var(--serif); }
.note { font: 13px var(--font); color: var(--ink-2); background: var(--surface); border-bottom: 1px solid var(--line); padding: 10px 16px; text-align: center; }
.tree { margin: 24px auto; padding: 0 16px; max-width: 1400px; }
.tree-scroll { overflow-x: auto; background: #fff; border: 1px solid var(--line); border-radius: 12px; }
.tree svg { display: block; max-width: 100%; height: auto; }
.tree figcaption { font: 12px var(--font); color: var(--ink-3); margin-top: 6px; text-align: center; }
.story { max-width: 740px; margin: 0 auto; padding: 8px 16px 80px; }
.story h1 { font-size: 30px; line-height: 1.2; margin: 0 0 14px; }
.story h2 { font: 700 13px var(--font); letter-spacing: .08em; text-transform: uppercase; color: var(--ink-3); margin: 40px 0 12px; border-bottom: 1px solid var(--line); padding-bottom: 6px; }
.story h3 { font-size: 20px; margin: 30px 0 4px; }
.rq { font-size: 20px; font-style: italic; margin: 0 0 12px; }
ol.rqs { list-style: none; padding: 0; margin: 0 0 12px; } ol.rqs li { display: grid; grid-template-columns: 52px 1fr; align-items: baseline; margin: 6px 0; } ol.rqs .rq { margin: 0; font-size: 19px; }
h3.rq-h { font-size: 21px; margin-top: 34px; } h3.rq-h .lbl { min-width: 0; margin-right: 8px; }
h3.study-h { font-size: 23px; margin-top: 30px; border-left: 4px solid var(--ink); padding-left: 12px; } h3.study-h .lbl { min-width: 0; margin-right: 10px; color: var(--ink); }
.meta { font: 13px var(--font); color: var(--ink-3); }
ol.concl { padding-left: 0; list-style: none; }
ol.concl li { margin: 10px 0; display: grid; grid-template-columns: 64px 1fr; align-items: baseline; }
.lbl { display: inline-block; min-width: 58px; font: 700 13px var(--mono); color: var(--accent); }
.st-entry { --st: var(--ink-3); border-left: 3px solid var(--st); padding: 2px 0 2px 18px; margin: 22px 0; }
.st-supported { --st: var(--supported); } .st-refuted { --st: var(--refuted); } .st-inconclusive { --st: var(--inconclusive); } .st-abandoned { --st: var(--abandoned); }
.st-entry .via { font: 12.5px var(--font); color: var(--ink-3); margin: 0 0 2px; }
.st-entry.st-final { --st: var(--accent); border-left: 5px double var(--st); } .st-entry.st-final p { font-weight: 600; }
.st-entry h4 { font-size: 19px; margin: 0 0 6px; line-height: 1.35; }
.st-entry h4 .lbl { color: var(--st); min-width: 0; margin-right: 6px; }
.st-entry p { margin: 6px 0; }
.k { font: 600 12px var(--font); text-transform: uppercase; letter-spacing: .05em; color: var(--ink-3); margin-right: 6px; }
.res { font-weight: 700; color: var(--st); }
.flag { font: 12.5px var(--font); color: var(--inconclusive); }
.plots-fig { display: flex; flex-wrap: wrap; gap: 12px; margin: 10px 0; }
.plots-fig figure { margin: 0; flex: 1 1 260px; max-width: 100%; }
.plots-fig img { display: block; max-width: 100%; max-height: 360px; background: #fff; border: 1px solid #ddd; border-radius: 6px; }
.plots-fig figcaption { font-size: 12.5px; color: #666; margin-top: 4px; }
.empty { color: var(--ink-3); font-style: italic; }
a { color: var(--accent); }
@media print { .note { display: none; } body { background: #fff; color: #000; font-size: 12pt; } .tree-scroll { border: 0; } .st-entry { break-inside: avoid; } }
`;

  function page(plan) {
    const title = plan.title.trim() || 'Untitled project';
    const when = RT.util.date(new Date().toISOString());
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Research Tree">
<title>${esc(title)}</title>
<style>${CSS}</style>
</head>
<body>
<p class="note">Research project shared on ${esc(when)}. To edit it or add comments, open this file in Research Tree.</p>
<figure class="tree"><div class="tree-scroll">${RT.exporter.svg(plan)}</div><figcaption>${RT.theme.themed() ? 'The research tree, with its key below it.' : 'The research tree. Green: supported, red: refuted, amber: inconclusive, blue: running, grey: planned.'}</figcaption></figure>
<main class="story">
${RT.story.html(plan, { static: true })}
</main>
<script type="application/json" id="research-tree-plan">${RT.model.pagePayload(plan)}</script>
</body>
</html>
`;
  }

  RT.share = { page };
})(window.RT);
