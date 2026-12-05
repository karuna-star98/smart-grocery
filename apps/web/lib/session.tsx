'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { api, clearLocal, flushQueue, setStoredHousehold, setToken, storedHousehold, token } from './api';
import { queueCount } from './idb';

export interface Me { id: string; email: string; name?: string; households: { id: string; name: string; role: 'OWNER' | 'MEMBER' }[] }
interface Ctx {
  user: Me | null; loading: boolean; householdId: string | null; household?: Me['households'][number];
  online: boolean; queued: number;
  login(email: string, password: string): Promise<void>; register(email: string, password: string, name?: string): Promise<void>;
  logout(): void; switchHousehold(id: string): void; refresh(): Promise<void>;
}
const S = createContext<Ctx>(null as any);
export const useSession = () => useContext(S);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [householdId, setHid] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const [queued, setQueued] = useState(0);

  const adopt = useCallback((me: Me) => {
    setUser(me);
    const saved = storedHousehold();
    const hid = me.households.find((h) => h.id === saved)?.id ?? me.households[0]?.id ?? null;
    setHid(hid); setStoredHousehold(hid);
  }, []);
  const refresh = useCallback(async () => { adopt(await api.get<Me>('/auth/me')); }, [adopt]);

  useEffect(() => {
    setOnline(navigator.onLine); queueCount().then(setQueued);
    (token() ? refresh().catch(() => {}) : Promise.resolve()).finally(() => setLoading(false));
    const on = () => { setOnline(true); flushQueue(); }, off = () => setOnline(false);
    const q = (e: any) => setQueued(e.detail ?? 0), un = () => { setUser(null); };
    window.addEventListener('online', on); window.addEventListener('offline', off);
    window.addEventListener('sg:queue', q); window.addEventListener('sg:unauthorized', un);
    flushQueue();
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); window.removeEventListener('sg:queue', q); window.removeEventListener('sg:unauthorized', un); };
  }, [refresh]);

  // Live family sync: one SSE stream per household, fanned out as window events.
  const es = useRef<EventSource | null>(null);
  useEffect(() => {
    es.current?.close();
    if (!user || !householdId || !token()) return;
    const src = new EventSource(`/api/realtime/stream?token=${encodeURIComponent(token()!)}&householdId=${householdId}`);
    src.onmessage = (m) => { try { const d = JSON.parse(m.data); if (d.type !== 'ping') window.dispatchEvent(new CustomEvent('sg:rt', { detail: d })); } catch {} };
    es.current = src;
    return () => src.close();
  }, [user, householdId]);

  const finish = async (r: { token: string; user: Me }) => { setToken(r.token); adopt(r.user); };
  const value: Ctx = {
    user, loading, householdId, household: user?.households.find((h) => h.id === householdId), online, queued,
    login: async (email, password) => finish(await api.post('/auth/login', { email, password })),
    register: async (email, password, name) => finish(await api.post('/auth/register', { email, password, name })),
    logout: () => { setToken(null); setStoredHousehold(null); setUser(null); setHid(null); clearLocal(); },
    switchHousehold: (id) => { setHid(id); setStoredHousehold(id); },
    refresh,
  };
  return <S.Provider value={value}>{children}</S.Provider>;
}

/** Fetches `path` (scoped to the active household), refetching on live events of the given types. */
export function useResource<T = any>(path: string | null, types: string[] = []) {
  const { householdId } = useSession();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const url = path && householdId ? `${path}${path.includes('?') ? '&' : '?'}householdId=${householdId}` : null;

  const load = useCallback(async () => {
    if (!url) return;
    try { setData(await api.get<T>(url)); setError(null); } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }, [url]);

  useEffect(() => { setLoading(true); setData(null); load(); }, [load]);
  useEffect(() => {
    let t: any;
    const h = (e: any) => { if (!types.length || types.includes(e.detail?.type)) { clearTimeout(t); t = setTimeout(load, 250); } };
    window.addEventListener('sg:rt', h); window.addEventListener('online', load);
    return () => { clearTimeout(t); window.removeEventListener('sg:rt', h); window.removeEventListener('online', load); };
  }, [load, types.join()]);
  return { data, setData, error, loading, reload: load };
}
