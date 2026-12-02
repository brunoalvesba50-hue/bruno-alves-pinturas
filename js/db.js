// Banco de dados local (IndexedDB) — os dados ficam salvos no aparelho, com ou sem internet.

const DB_NAME = 'bruno-alves-pinturas';
const DB_VERSION = 1;
export const STORES = ['clients', 'services', 'quotes', 'jobs', 'photos', 'movements', 'history', 'meta'];

let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) {
        if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Feche outras abas do aplicativo e tente de novo.'));
  });
  return dbp;
}

function tx(store, mode, fn) {
  return open().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    let result;
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Operação cancelada'));
    const r = fn(t.objectStore(Array.isArray(store) ? store[0] : store), t);
    if (r && 'onsuccess' in r) r.onsuccess = () => { result = r.result; };
  }));
}

export const db = {
  all: store => tx(store, 'readonly', s => s.getAll()).then(r => r || []),
  get: (store, id) => tx(store, 'readonly', s => s.get(id)),
  put: (store, value) => tx(store, 'readwrite', s => s.put(value)).then(() => value),
  del: (store, id) => tx(store, 'readwrite', s => s.delete(id)),
  clear: store => tx(store, 'readwrite', s => s.clear()),
  async putMany(store, values) {
    return tx(store, 'readwrite', s => { for (const v of values) s.put(v); });
  },
  async replaceAll(data) {
    const conn = await open();
    return new Promise((resolve, reject) => {
      const t = conn.transaction(STORES, 'readwrite');
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('Restauração cancelada'));
      for (const s of STORES) {
        const os = t.objectStore(s);
        os.clear();
        for (const v of data[s] || []) os.put(v);
      }
    });
  },
};

/** Pede ao navegador para não apagar os dados automaticamente. */
export async function requestPersistence() {
  try {
    if (!navigator.storage?.persist) return null;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch { return null; }
}

export async function storageInfo() {
  try {
    const persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : null;
    const est = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
    return { persisted, usage: est?.usage ?? null, quota: est?.quota ?? null };
  } catch { return { persisted: null, usage: null, quota: null }; }
}
