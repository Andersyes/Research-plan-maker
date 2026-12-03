/* Research Tree — local files. In Chrome and Edge the File System Access API
 * lets Save write back to the file you opened. Elsewhere, Open reads a file you
 * pick and Save downloads a copy. */
(function (RT) {
  'use strict';

  const hasFS = typeof window.showOpenFilePicker === 'function' && typeof window.showSaveFilePicker === 'function';
  const TYPES = [{ description: 'Research plan', accept: { 'application/json': ['.json'] } }];
  const aborted = (e) => e && e.name === 'AbortError';

  async function openFile() {
    if (hasFS) {
      let handles;
      try { handles = await window.showOpenFilePicker({ types: TYPES, multiple: false }); }
      catch (e) { if (aborted(e)) return null; throw e; }
      const file = await handles[0].getFile();
      return { text: await file.text(), name: file.name, handle: handles[0] };
    }
    return new Promise((resolve) => {
      const input = document.getElementById('fileInput');
      input.value = '';
      input.onchange = async () => {
        const f = input.files && input.files[0];
        resolve(f ? { text: await f.text(), name: f.name, handle: null } : null);
      };
      input.click();
    });
  }

  async function write(handle, text) {
    const w = await handle.createWritable();
    await w.write(text);
    await w.close();
  }

  /* Returns the file now holding the plan ({name, handle}), or null if cancelled. */
  async function save(text, file, suggestedName) {
    if (file && file.handle) { await write(file.handle, text); return file; }
    return saveAs(text, (file && file.name) || suggestedName);
  }

  async function saveAs(text, suggestedName) {
    const name = suggestedName || 'research-plan.json';
    if (hasFS) {
      let handle;
      try { handle = await window.showSaveFilePicker({ suggestedName: name, types: TYPES }); }
      catch (e) { if (aborted(e)) return null; throw e; }
      await write(handle, text);
      return { name: handle.name, handle };
    }
    download(name, text, 'application/json');
    return { name, handle: null };
  }

  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function slug(s) {
    return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'research-plan';
  }

  RT.files = { hasFS, openFile, save, saveAs, download, slug };
})(window.RT);
