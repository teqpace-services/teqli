// Where the browser keeps unfinished work. localStorage is written at once, so
// it survives the tab closing, but holds about 5 MB. Bigger documents (ones with
// pictures) go in IndexedDB.
const open = () => new Promise<IDBDatabase>((done, fail) => {
  const r = indexedDB.open("teqli", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("docs");
  r.onsuccess = () => done(r.result);
  r.onerror = () => fail(r.error);
});
async function big<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((done, fail) => {
      const t = db.transaction("docs", mode), r = f(t.objectStore("docs"));
      t.oncomplete = () => done(r.result);
      t.onerror = t.onabort = () => fail(t.error);
    });
  } finally { db.close(); }
}

export const store = {
  async save(key: string, text: string) {
    try {
      localStorage.setItem(key, text);
    } catch {
      localStorage.removeItem(key); // too big: make sure the old, smaller one isn't what comes back
      await big("readwrite", (s) => s.put(text, key));
    }
  },
  /** Always in the bigger place: for things there may be many of. */
  keep: (key: string, text: string) => big("readwrite", (s) => s.put(text, key)),
  get: (key: string): Promise<string | null> => big("readonly", (s) => s.get(key)),
  drop: (key: string) => big("readwrite", (s) => s.delete(key)).catch(() => {}),
  async load(key: string): Promise<string | null> {
    return localStorage.getItem(key) ?? (await big("readonly", (s) => s.get(key)).catch(() => null)) ?? null;
  },
};
