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

  RT.ui = { dialog, confirm, prompt, author, askAuthor };
})(window.RT);
