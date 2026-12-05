// Tiny promise wrapper over IndexedDB: a read cache (last good GET responses) and an offline mutation queue.
const DB = 'smart-grocery', VERSION = 1;
let dbp: Promise<IDBDatabase> | null = null;

function open() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, VERSION);
    r.onupgradeneeded = () => { r.result.createObjectStore('cache'); r.result.createObjectStore('queue', { autoIncrement: true }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => { const q = fn(db.transaction(store, mode).objectStore(store)); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
}
export const cacheGet = <T = any>(k: string) => tx<T | undefined>('cache', 'readonly', (s) => s.get(k)).catch(() => undefined);
export const cacheSet = (k: string, v: any) => tx('cache', 'readwrite', (s) => s.put(v, k)).catch(() => undefined);
export const cacheClear = () => tx('cache', 'readwrite', (s) => s.clear()).catch(() => undefined);

export interface QueuedOp { method: string; path: string; body?: any; at: number }
export const queueAdd = (op: QueuedOp) => tx('queue', 'readwrite', (s) => s.add(op));
export async function queueAll(): Promise<{ key: IDBValidKey; op: QueuedOp }[]> {
  const db = await open();
  return new Promise((res, rej) => {
    const out: { key: IDBValidKey; op: QueuedOp }[] = [];
    const c = db.transaction('queue').objectStore('queue').openCursor();
    c.onsuccess = () => { const cur = c.result; if (cur) { out.push({ key: cur.key, op: cur.value }); cur.continue(); } else res(out); };
    c.onerror = () => rej(c.error);
  });
}
export const queueDelete = (key: IDBValidKey) => tx('queue', 'readwrite', (s) => s.delete(key));
export const queueCount = () => tx<number>('queue', 'readonly', (s) => s.count()).catch(() => 0);
