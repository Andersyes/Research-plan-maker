/* Research Tree — local files, three ways:
 * - Desktop app (Tauri): native open/save dialogs, reads and writes the file.
 * - Chrome and Edge: the File System Access API writes back to the file you
 *   opened, and the file is remembered (IndexedDB) across reloads.
 * - Other browsers: Open reads a file you pick, Save downloads a copy.
 * A "file" is {name, handle, lastModified}; handle is a FileSystemFileHandle,
 * a path string (desktop), or null. */
(function (RT) {
  'use strict';

  const T = window.__TAURI__ && window.__TAURI__.dialog && window.__TAURI__.fs ? window.__TAURI__ : null;
  const hasFS = !T && typeof window.showOpenFilePicker === 'function' && typeof window.showSaveFilePicker === 'function';
  const canWriteBack = !!T || hasFS;
  const TYPES = [{ description: 'Research plan', accept: { 'application/json': ['.json'] } }];
  const FILTERS = [{ name: 'Research plan', extensions: ['json'] }];
  const aborted = (e) => e && e.name === 'AbortError';
  const baseName = (p) => String(p).split(/[\\/]/).pop();

  /* ---------- remembering the open file ---------- */
  const DB = 'research-tree', STORE = 'files', LAST_PATH = 'research-tree:last-path';

  function idb(mode, fn) {
    return new Promise((resolve) => {
      let req;
      try { req = indexedDB.open(DB, 1); } catch (e) { resolve(null); return; }
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onerror = () => resolve(null);
      req.onsuccess = () => {
        try {
          const tx = req.result.transaction(STORE, mode);
          const r = fn(tx.objectStore(STORE));
          tx.oncomplete = () => resolve(r && 'result' in r ? r.result : null);
          tx.onerror = () => resolve(null);
        } catch (e) { resolve(null); }
      };
    });
  }

  async function remember(file) {
    if (T) { try { if (file && file.handle) localStorage.setItem(LAST_PATH, file.handle); else localStorage.removeItem(LAST_PATH); } catch (e) { /* ignore */ } return; }
    if (!hasFS) return;
    await idb('readwrite', (s) => (file && file.handle ? s.put(file.handle, 'current') : s.delete('current')));
  }

  async function recall() {
    if (T) { try { const p = localStorage.getItem(LAST_PATH); return p ? { name: baseName(p), handle: p } : null; } catch (e) { return null; } }
    if (!hasFS) return null;
    const h = await idb('readonly', (s) => s.get('current'));
    return h ? { name: h.name, handle: h } : null;
  }

  /* Asks for write access when the browser needs it (only during a click). */
  async function permitted(handle, ask) {
    if (T || typeof handle.queryPermission !== 'function') return true;
    const o = { mode: 'readwrite' };
    if ((await handle.queryPermission(o)) === 'granted') return true;
    return ask ? (await handle.requestPermission(o)) === 'granted' : false;
  }

  /* When the file was last changed on disk, or null if unknown/unreadable. */
  async function lastModified(file, ask) {
    if (!file || !file.handle) return null;
    try {
      if (T) { const s = await T.fs.stat(file.handle); return s.mtime ? new Date(s.mtime).getTime() : null; }
      if (!(await permitted(file.handle, ask))) return null;
      return (await file.handle.getFile()).lastModified;
    } catch (e) { return null; }
  }

  async function read(file) {
    if (T) return T.fs.readTextFile(file.handle);
    return (await file.handle.getFile()).text();
  }

  /* ---------- open / save ---------- */
  async function openFile() {
    if (T) {
      const p = await T.dialog.open({ multiple: false, directory: false, filters: FILTERS });
      if (!p) return null;
      const path = typeof p === 'string' ? p : p.path;
      const file = { name: baseName(path), handle: path };
      return { text: await T.fs.readTextFile(path), file: Object.assign(file, { lastModified: await lastModified(file) }) };
    }
    if (hasFS) {
      let handles;
      try { handles = await window.showOpenFilePicker({ types: TYPES, multiple: false }); }
      catch (e) { if (aborted(e)) return null; throw e; }
      const f = await handles[0].getFile();
      return { text: await f.text(), file: { name: f.name, handle: handles[0], lastModified: f.lastModified } };
    }
    return new Promise((resolve) => {
      const input = document.getElementById('fileInput');
      input.value = '';
      input.onchange = async () => {
        const f = input.files && input.files[0];
        resolve(f ? { text: await f.text(), file: { name: f.name, handle: null, lastModified: null } } : null);
      };
      input.click();
    });
  }

  async function writeTo(file, text) {
    if (T) await T.fs.writeTextFile(file.handle, text);
    else {
      if (!(await permitted(file.handle, true))) throw new Error('permission to write the file was refused');
      const w = await file.handle.createWritable();
      await w.write(text);
      await w.close();
    }
    file.lastModified = await lastModified(file);
    return file;
  }

  /* Writes to the current file, or asks where. Returns the file, or null. */
  async function save(text, file, suggestedName) {
    if (file && file.handle) return writeTo(file, text);
    return saveAs(text, (file && file.name) || suggestedName);
  }

  async function saveAs(text, suggestedName) {
    const name = suggestedName || 'research-plan.json';
    if (T) {
      const p = await T.dialog.save({ defaultPath: name, filters: FILTERS });
      if (!p) return null;
      return writeTo({ name: baseName(p), handle: p }, text);
    }
    if (hasFS) {
      let handle;
      try { handle = await window.showSaveFilePicker({ suggestedName: name, types: TYPES }); }
      catch (e) { if (aborted(e)) return null; throw e; }
      return writeTo({ name: handle.name, handle }, text);
    }
    download(name, text, 'application/json');
    return { name, handle: null, lastModified: null };
  }

  /* Hands the user a file: text, or a Blob (images). */
  async function download(name, data, type) {
    if (T) {
      const ext = name.split('.').pop();
      const p = await T.dialog.save({ defaultPath: name, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
      if (!p) return false;
      if (typeof data === 'string') await T.fs.writeTextFile(p, data);
      else await T.fs.writeFile(p, new Uint8Array(await data.arrayBuffer()));
      return true;
    }
    const blob = typeof data === 'string' ? new Blob([data], { type: type + ';charset=utf-8' }) : data;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return true;
  }

  function slug(s) {
    return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'research-plan';
  }

  RT.files = {
    desktop: !!T, hasFS, canWriteBack,
    openFile, save, saveAs, read, download, slug,
    remember, recall, permitted, lastModified,
  };
})(window.RT);
