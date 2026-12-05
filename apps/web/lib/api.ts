import { cacheClear, cacheGet, cacheSet, queueAdd, queueAll, queueCount, queueDelete } from './idb';

const TOKEN = 'sg_token', HOUSEHOLD = 'sg_household';
export const token = () => (typeof window === 'undefined' ? null : localStorage.getItem(TOKEN));
export const setToken = (t: string | null) => (t ? localStorage.setItem(TOKEN, t) : localStorage.removeItem(TOKEN));
export const storedHousehold = () => (typeof window === 'undefined' ? null : localStorage.getItem(HOUSEHOLD));
export const setStoredHousehold = (id: string | null) => (id ? localStorage.setItem(HOUSEHOLD, id) : localStorage.removeItem(HOUSEHOLD));

export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
export class OfflineError extends Error { constructor() { super('You are offline'); } }
const emit = (name: string, detail?: any) => typeof window !== 'undefined' && window.dispatchEvent(new CustomEvent(name, { detail }));

async function raw(method: string, path: string, body?: any, form?: FormData) {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
      headers: { ...(form ? {} : { 'Content-Type': 'application/json' }), ...(token() ? { Authorization: `Bearer ${token()}` } : {}) },
    });
  } catch { throw new OfflineError(); }
  if (res.status === 401 && token()) { setToken(null); emit('sg:unauthorized'); }
  const text = await res.text();
  const data = text ? (() => { try { return JSON.parse(text); } catch { return text; } })() : null;
  if (!res.ok) throw new ApiError(res.status, Array.isArray(data?.message) ? data.message.join(', ') : data?.message || res.statusText);
  return data;
}

export const api = {
  /** Network-first; on network failure serves the last cached response (offline mode). */
  async get<T = any>(path: string): Promise<T & { __stale?: boolean }> {
    try { const d = await raw('GET', path); cacheSet(path, d); return d; }
    catch (e) {
      if (e instanceof OfflineError) { const hit = await cacheGet(path); if (hit !== undefined) { emit('sg:stale'); return hit; } }
      throw e;
    }
  },
  /** Mutations. With queue:true a failed-by-network write is stored and replayed when back online. */
  async send<T = any>(method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: any, opts: { queue?: boolean } = {}): Promise<T> {
    try { return await raw(method, path, body); }
    catch (e) {
      if (e instanceof OfflineError && opts.queue) { await queueAdd({ method, path, body, at: Date.now() }); emit('sg:queue', await queueCount()); return { queued: true } as any; }
      throw e;
    }
  },
  post: <T = any>(p: string, b?: any, o?: { queue?: boolean }) => api.send<T>('POST', p, b ?? {}, o),
  patch: <T = any>(p: string, b?: any, o?: { queue?: boolean }) => api.send<T>('PATCH', p, b ?? {}, o),
  put: <T = any>(p: string, b?: any) => api.send<T>('PUT', p, b),
  del: <T = any>(p: string, o?: { queue?: boolean }) => api.send<T>('DELETE', p, undefined, o),
  upload: <T = any>(p: string, form: FormData) => raw('POST', p, undefined, form) as Promise<T>,
  async blob(path: string) {
    const r = await fetch(`/api${path}`, { headers: { Authorization: `Bearer ${token()}` } });
    if (!r.ok) throw new ApiError(r.status, r.statusText);
    return r.blob();
  },
};

let flushing = false;
/** Replays queued offline writes in order. Stops at the first network failure; drops writes the server rejects. */
export async function flushQueue() {
  if (flushing || typeof window === 'undefined' || !navigator.onLine) return;
  flushing = true;
  try {
    for (const { key, op } of await queueAll()) {
      try { await raw(op.method, op.path, op.body); await queueDelete(key); }
      catch (e) { if (e instanceof OfflineError) break; await queueDelete(key); }
    }
  } finally { flushing = false; emit('sg:queue', await queueCount()); emit('sg:rt', { type: 'list' }); }
}
export const clearLocal = () => cacheClear();
