/* Research Tree — what the app keeps on this computer (IndexedDB, in the
 * browser profile or the desktop app's data folder). Never the real copy of a
 * plan: that is the file. Kept here:
 * - the draft of the open plan, so a closed tab or a crash loses nothing;
 * - the open file's handle (Chrome/Edge), to save to it again after a reload;
 * - backups: the last versions of each file that were opened or saved.
 * Every call resolves (null/false on failure) rather than throwing. */
(function (RT) {
  'use strict';

  const DB = 'research-tree', VERSION = 2;
  const KEEP_PER_FILE = 30, KEEP_TOTAL = 300;
  let opening = null;

  function db() {
    if (opening) return opening;
    opening = new Promise((resolve) => {
      let req;
      try { req = indexedDB.open(DB, VERSION); } catch (e) { resolve(null); return; }
      req.onupgradeneeded = () => {
        const d = req.result;
        for (const s of ['files', 'kv', 'backupText']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s);
        if (!d.objectStoreNames.contains('backups')) d.createObjectStore('backups', { keyPath: 'id', autoIncrement: true });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    });
    return opening;
  }

  /* Runs fn(stores) in one transaction; resolves to fn's request result, or
   * true, once the transaction has committed; null if anything failed. */
  async function run(names, mode, fn) {
    const d = await db();
    if (!d) return null;
    return new Promise((resolve) => {
      try {
        const t = d.transaction(names, mode);
        const stores = names.map((n) => t.objectStore(n));
        const r = fn(...stores);
        t.oncomplete = () => resolve(r && typeof r === 'object' && 'result' in r ? (r.result === undefined ? true : r.result) : true);
        t.onerror = t.onabort = () => resolve(null);
      } catch (e) { resolve(null); }
    });
  }

  const get = (store, key) => run([store], 'readonly', (s) => s.get(key));
  const put = (store, key, value) => run([store], 'readwrite', (s) => s.put(value, key));
  const del = (store, key) => run([store], 'readwrite', (s) => s.delete(key));

  /* FNV-1a, to tell whether a version is already backed up. */
  function hash(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16) + ':' + text.length;
  }

  async function listBackups() {
    const all = await run(['backups'], 'readonly', (s) => s.getAll());
    return Array.isArray(all) ? all.sort((a, b) => b.id - a.id) : [];
  }

  /* Keeps a copy of a version of a file. `reason`: opened, saved, autosaved. */
  async function addBackup(name, text, reason) {
    name = name || 'Untitled';
    const list = await listBackups();
    const last = list.find((b) => b.name === name);
    const h = hash(text);
    if (last && last.hash === h) return true;
    const meta = { name, at: new Date().toISOString(), reason, size: text.length, hash: h };
    const ok = await run(['backups', 'backupText'], 'readwrite', (m, t) => {
      const r = m.add(meta);
      r.onsuccess = () => t.put(text, r.result);
    });
    if (!ok) return false;
    // keep the newest KEEP_PER_FILE per file, KEEP_TOTAL in all
    const now = await listBackups(), count = {}, drop = [];
    now.forEach((b, i) => { count[b.name] = (count[b.name] || 0) + 1; if (count[b.name] > KEEP_PER_FILE || i >= KEEP_TOTAL) drop.push(b.id); });
    if (drop.length) await run(['backups', 'backupText'], 'readwrite', (m, t) => { drop.forEach((id) => { m.delete(id); t.delete(id); }); });
    return true;
  }

  const backupText = (id) => get('backupText', id);

  RT.store = {
    available: async () => !!(await db()),
    get, put, del, hash,
    listBackups, addBackup, backupText,
  };
})(window.RT);
