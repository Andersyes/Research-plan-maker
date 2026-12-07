/* Research Tree — small UI pieces: in-page dialogs (the browser's own prompt and
 * confirm are not available in the desktop app) and the commenter's name. */
(function (RT) {
  'use strict';

  function dialog(opts) {
    return new Promise((resolve) => {
      const d = document.createElement('dialog');
      d.className = 'modal';
      d.innerHTML = `<h3 class="m-title"></h3><p class="m-msg"></p>
        ${opts.input ? '<input type="text" class="m-input" autocomplete="off">' : ''}
        <div class="m-actions"><button type="button"></button><button type="button" class="primary"></button></div>`;
      d.querySelector('.m-title').textContent = opts.title || '';
      d.querySelector('.m-msg').textContent = opts.message || '';
      const [cancel, ok] = d.querySelectorAll('.m-actions button');
      cancel.textContent = opts.cancelLabel || 'Cancel';
      ok.textContent = opts.okLabel || 'OK';
      if (opts.danger) ok.classList.add('danger');
      const input = d.querySelector('.m-input');
      // Settle from the clicks and keys themselves: the dialog's own `close`
      // event can be held back in background pages.
      let settled = false;
      const finish = (yes) => {
        if (settled) return;
        settled = true;
        const v = input ? input.value : null;
        if (d.open) d.close();
        d.remove();
        resolve(input ? (yes ? v : null) : yes);
      };
      cancel.onclick = () => finish(false);
      ok.onclick = () => finish(true);
      d.addEventListener('cancel', (e) => { e.preventDefault(); finish(false); }); // Escape
      if (input) {
        input.value = opts.value || '';
        input.placeholder = opts.placeholder || '';
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); finish(true); } });
      }
      document.body.appendChild(d);
      d.showModal();
      (input || ok).focus();
      if (input) input.select();
    });
  }

  const confirm = (message, o) => dialog(Object.assign({ message }, o));
  const prompt = (message, o) => dialog(Object.assign({ message, input: true }, o));

  const AUTHOR_KEY = 'research-tree:author';
  function storedAuthor() { try { return localStorage.getItem(AUTHOR_KEY) || ''; } catch (e) { return ''; } }

  async function askAuthor() {
    const v = await prompt('Comments are signed with your name, so co-authors know who wrote what.', {
      title: 'Your name', value: storedAuthor(), placeholder: 'e.g. Ana Silva', okLabel: 'Save',
    });
    if (v === null || !v.trim()) return null;
    try { localStorage.setItem(AUTHOR_KEY, v.trim()); } catch (e) { /* kept for this session only */ }
    sessionAuthor = v.trim();
    return sessionAuthor;
  }
  let sessionAuthor = '';
  const author = () => storedAuthor() || sessionAuthor;

  /* An image at full size, over the page; click or Escape closes it. */
  function lightbox(src, caption) {
    const d = document.createElement('dialog');
    d.className = 'lightbox';
    d.innerHTML = '<figure><img alt=""><figcaption></figcaption></figure><button type="button" class="lb-x" aria-label="Close">✕</button>';
    d.querySelector('img').src = src;
    d.querySelector('figcaption').textContent = caption || '';
    const close = () => { if (d.open) d.close(); d.remove(); };
    d.addEventListener('click', close);
    d.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    document.body.appendChild(d);
    d.showModal();
  }

  /* A small menu by an element: resolves with the chosen value, or null. */
  function menu(anchor, title, items) {
    return new Promise((resolve) => {
      const d = document.createElement('dialog');
      d.className = 'popmenu';
      d.innerHTML = `<div class="pm-title"></div>${items.map((it, i) => `<button type="button" data-i="${i}" class="${it.cls || ''}">${it.html}</button>`).join('')}`;
      d.querySelector('.pm-title').textContent = title;
      let settled = false;
      const finish = (v) => { if (settled) return; settled = true; if (d.open) d.close(); d.remove(); resolve(v); };
      d.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-i]');
        if (b) finish(items[+b.dataset.i].value);
        else if (e.target === d) finish(null);
      });
      d.addEventListener('cancel', (e) => { e.preventDefault(); finish(null); });
      document.body.appendChild(d);
      d.showModal();
      const r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
      const w = d.offsetWidth, hh = d.offsetHeight;
      const x = r ? Math.min(window.innerWidth - w - 8, Math.max(8, r.left + r.width / 2 - w / 2)) : (window.innerWidth - w) / 2;
      const y = r ? (r.bottom + hh + 8 < window.innerHeight ? r.bottom + 6 : Math.max(8, r.top - hh - 6)) : (window.innerHeight - hh) / 3;
      d.style.left = x + 'px'; d.style.top = y + 'px';
      const first = d.querySelector('button[data-i]');
      if (first) first.focus();
    });
  }

  /* An image file as a data URL for the plan: SVG as it is, small pictures as
   * they are, big ones shrunk to 2000 px on their long side. */
  const MAX_SIDE = 2000, MAX_BYTES = 1.5e6;
  function readImage(file) {
    const asUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
    if (!file || !/^image\//.test(file.type)) return Promise.reject(new Error('This is not an image (PNG, JPG, GIF, WebP or SVG).'));
    if (file.type === 'image/svg+xml') return asUrl(file);
    return asUrl(file).then((url) => new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        if (k === 1 && file.size <= MAX_BYTES) { res(url); return; }
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        const g = c.getContext('2d');
        if (file.type === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
        g.drawImage(img, 0, 0, c.width, c.height);
        const png = c.toDataURL('image/png');
        res(file.type === 'image/jpeg' || png.length > MAX_BYTES * 1.4 ? c.toDataURL('image/jpeg', 0.9) : png);
      };
      img.onerror = () => rej(new Error('This image could not be read.'));
      img.src = url;
    }));
  }

  RT.ui = { dialog, confirm, prompt, author, askAuthor, lightbox, menu, readImage };
})(window.RT);
