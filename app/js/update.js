/* Research Tree — this copy's version, and a notice when a newer one is out.
 * Once a day at most, the app asks GitHub for the latest published release of
 * the project (drafts and pre-releases are not listed). Nothing about the user
 * or their projects is sent: it is one plain request, like opening a web page.
 * Offline, it says nothing and tries again the next day. The checks can be
 * turned off from the menu on the app's name (top left). */
(function (RT) {
  'use strict';

  /* Bumped with package.json, src-tauri/tauri.conf.json and src-tauri/Cargo.toml
   * for each release (the build checks they match). */
  const VERSION = '0.8.0';
  const REPO = 'Andersyes/Research-plan-maker';
  const API = `https://api.github.com/repos/${REPO}/releases/latest`;
  const PAGE = `https://github.com/${REPO}/releases/latest`;
  const KEY = 'research-tree:updates';
  const DAY = 864e5, LATER = 7 * DAY, WAIT = 10000;

  /* What is kept on this computer: {off, last (when GitHub was last asked),
   * latest: {v, url}, skip (a version not to tell about), later (no notice before)}. */
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
  const write = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* this session only */ } };

  /* 1 if version a is newer than b, -1 if older, 0 if the same ("v0.10.0" > "0.9.2"). */
  function compare(a, b) {
    const p = (v) => String(v || '').trim().replace(/^v/i, '').split(/[.+-]/).slice(0, 3).map((x) => parseInt(x, 10) || 0);
    const x = p(a), y = p(b);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0) ? 1 : -1;
    return 0;
  }

  /* The latest release on GitHub: {v, url}, or null when it cannot be read. */
  async function ask() {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), WAIT);
    try {
      const r = await fetch(API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store', signal: stop.signal });
      if (!r.ok) return null;
      const d = await r.json();
      const v = String(d.tag_name || '').replace(/^v/i, '');
      if (!/^\d+\.\d+(\.\d+)?$/.test(v)) return null;
      const url = typeof d.html_url === 'string' && d.html_url.startsWith(`https://github.com/${REPO}/releases/`) ? d.html_url : PAGE;
      return { v, url };
    } catch (e) { return null; } finally { clearTimeout(t); }
  }

  /* Asks GitHub when the last answer is more than a day old (or now, when
   * forced). Resolves to {v, url} of the latest release, or null. */
  async function check(force) {
    const s = read(), now = Date.now();
    if (!force && s.last && now - s.last < DAY && now >= s.last) return s.latest || null;
    const latest = await ask();
    const s2 = read();   // read again: another window may have written meanwhile
    if (latest) { s2.latest = latest; s2.last = now; }
    else if (!force) s2.last = now - DAY + 3 * 3600e3;   // offline or refused: try again in a few hours
    write(s2);
    return latest;
  }

  /* Opens a page of the project: in the browser of the computer for the
   * desktop app (src-tauri: the opener plugin, limited to these pages). */
  async function open(url) {
    const T = window.__TAURI__;
    if (T && T.core) {
      try { await T.core.invoke('plugin:opener|open_url', { url }); return true; } catch (e) { /* older desktop app: no opener */ }
      return false;
    }
    window.open(url, '_blank', 'noopener');
    return true;
  }

  let say = () => {};   // the app's messages (app.js)
  const el = () => document.getElementById('updateBar');
  function hide() { const b = el(); if (b) b.hidden = true; }

  /* The notice, under the top bar: what is out, Download, Later (a week), Skip this version. */
  function show(latest) {
    const b = el();
    if (!b) return;
    b.innerHTML = `<span class="up-msg"><b>Research Tree ${RT.util.esc(latest.v)} is available.</b> You have ${VERSION}. Your projects open in it as they are.</span>
      <button type="button" class="primary" data-up="get">What’s new and download</button>
      <button type="button" data-up="skip">Skip this version</button>
      <button type="button" class="icon" data-up="later" title="Remind me in a week" aria-label="Remind me in a week">✕</button>`;
    b.onclick = async (e) => {
      const a = e.target.closest('[data-up]');
      if (!a) return;
      const s = read();
      if (a.dataset.up === 'get') {
        if (!(await open(latest.url))) say(`Open ${latest.url} in your browser to download it.`, 0);
        return;
      }
      if (a.dataset.up === 'skip') s.skip = latest.v;
      else s.later = Date.now() + LATER;
      write(s);
      hide();
    };
    b.hidden = false;
  }

  const worth = (latest, s) => latest && compare(latest.v, VERSION) > 0 && latest.v !== s.skip && !(s.later && Date.now() < s.later);

  /* At start-up, a few seconds after the app is ready, when the checks are on. */
  function auto(toast) {
    say = toast || say;
    if (read().off || !/^(https?|file|tauri):$/.test(location.protocol)) return;
    setTimeout(async () => {
      const latest = await check(false);
      if (worth(latest, read())) show(latest);
    }, 3000);
  }

  /* The menu on the app's name: the version, a check now, the automatic checks. */
  async function menu(anchor) {
    const s = read();
    const v = await RT.ui.menu(anchor, `Research Tree ${VERSION}`, [
      { value: 'now', cls: 'ex-item', html: '<b>Check for a newer version</b><span class="hint">Asks GitHub for the latest release</span>' },
      { value: 'auto', cls: 'ex-item', html: `<b>${s.off ? 'Check once a day: off' : 'Check once a day: on'}</b><span class="hint">${s.off ? 'Click to check when the app opens, once a day at most' : 'Click to stop: the app then never goes online by itself'}</span>` },
      { value: 'page', cls: 'ex-item', html: '<b>All versions and their notes</b><span class="hint">The releases page on GitHub</span>' },
    ]);
    if (v === 'auto') {
      const s2 = read(); s2.off = !s2.off; write(s2);
      if (s2.off) hide();
      say(s2.off ? 'The app will not check for new versions. Check from this menu whenever you like.' : 'The app will check for a new version once a day when it opens.', 6000);
    } else if (v === 'page') {
      if (!(await open(PAGE))) say(`Open ${PAGE} in your browser.`, 0);
    } else if (v === 'now') {
      say('Checking…');
      const latest = await check(true);
      if (!latest) { say('GitHub could not be reached. Are you online?', 6000); return; }
      if (compare(latest.v, VERSION) > 0) { const s2 = read(); delete s2.skip; delete s2.later; write(s2); show(latest); say(`Version ${latest.v} is out.`); }
      else { hide(); say(`You have the latest version, ${VERSION}.`); }
    }
  }

  RT.update = { VERSION, compare, check, auto, menu, show, hide, open, KEY };
})(window.RT);
