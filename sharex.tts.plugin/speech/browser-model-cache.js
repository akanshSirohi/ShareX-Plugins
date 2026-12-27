const STORE = 'models';
let database;
const writes = new Map();
const fallback = new Map();

function open() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('sharex-tts-models', 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: 'name' });
      store.createIndex('pending', 'pending');
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        database = null;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('The browser model cache is locked.'));
  }).catch((error) => {
    database = null;
    throw error;
  });
  return database;
}

async function transaction(mode, operation) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = operation(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}

export const browserModelCache = {
  async get(name) {
    await writes.get(name);
    if (fallback.has(name)) return fallback.get(name);
    return transaction('readonly', (store) => store.get(name)).catch(() => undefined);
  },
  put(entry) {
    const { name } = entry;
    const pending = Promise.resolve(writes.get(name)).then(() =>
      transaction('readwrite', (store) => store.put(entry)),
    ).then(() => fallback.delete(name), () => fallback.set(name, entry));
    writes.set(name, pending);
    return pending.finally(() => {
      if (writes.get(name) === pending) writes.delete(name);
    });
  },
  async pendingNames() {
    const keys = await transaction('readonly', (store) => store.index('pending').getAllKeys(1)).catch(() => []);
    return [...new Set([...keys, ...[...fallback.values()].filter((entry) => entry.pending).map((entry) => entry.name)])];
  },
};
