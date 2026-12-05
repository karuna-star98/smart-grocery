'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useEffect, useState } from 'react';
import { Icon, Toaster } from './ui';
import { SessionProvider, useResource, useSession } from '@/lib/session';

const MAIN = [
  { href: '/', label: 'Home', icon: 'home' }, { href: '/list', label: 'List', icon: 'list' }, { href: '/scan', label: 'Scan', icon: 'scan' }, { href: '/pantry', label: 'Pantry', icon: 'pantry' },
];
const MORE = [
  { href: '/recipes', label: 'Recipes', icon: 'recipe' }, { href: '/prices', label: 'Prices', icon: 'price' }, { href: '/insights', label: 'Insights', icon: 'chart' },
  { href: '/alerts', label: 'Alerts', icon: 'bell' }, { href: '/household', label: 'Household', icon: 'users' },
];

function Frame({ children }: { children: ReactNode }) {
  const path = usePathname(), router = useRouter();
  const { user, loading, online, queued, household, switchHousehold, householdId, logout } = useSession();
  const [more, setMore] = useState(false);
  const { data: notif } = useResource<{ unread: number }>(user ? '/notifications' : null, ['notification']);

  useEffect(() => { if (!loading && !user && path !== '/login') router.replace('/login'); }, [loading, user, path, router]);
  useEffect(() => { setMore(false); }, [path]);
  useEffect(() => { if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') navigator.serviceWorker.register('/sw.js').catch(() => {}); }, []);

  if (path === '/login') return <>{children}<Toaster /></>;
  if (loading || !user) return <div className="min-h-screen grid place-items-center text-muted">Loading your kitchen…</div>;

  const active = (h: string) => (h === '/' ? path === '/' : path.startsWith(h));
  const unread = notif?.unread ?? 0;
  const link = (n: { href: string; label: string; icon: string }) => (
    <Link key={n.href} href={n.href} aria-current={active(n.href) ? 'page' : undefined}
      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 font-medium ${active(n.href) ? 'bg-leaf-soft text-leaf' : 'text-muted hover:bg-line/40'}`}>
      <Icon name={n.icon} /> {n.label}
      {n.href === '/alerts' && unread > 0 && <span className="ml-auto bg-beet text-on-strong text-xs rounded-full px-1.5">{unread}</span>}
    </Link>
  );

  return (
    <div className="md:flex min-h-screen">
      <aside className="hidden md:flex flex-col w-60 shrink-0 border-r border-line p-4 gap-1 sticky top-0 h-screen">
        <div className="font-display text-xl font-bold px-3 pb-4">🧺 Pantry<span className="text-leaf">Pal</span></div>
        {[...MAIN, ...MORE].map(link)}
        <div className="mt-auto text-sm px-3 space-y-2">
          {user.households.length > 1 && (
            <select aria-label="Household" value={householdId ?? ''} onChange={(e) => switchHousehold(e.target.value)} className="w-full rounded-lg border border-line bg-surface p-2">
              {user.households.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>)}
          <div className="text-muted truncate">{user.name || user.email}</div>
          <button onClick={() => { logout(); router.replace('/login'); }} className="text-beet">Sign out</button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 pb-24 md:pb-8">
        <header className="md:hidden flex items-center justify-between px-4 pt-4">
          <span className="font-display text-lg font-bold">🧺 Pantry<span className="text-leaf">Pal</span></span>
          <span className="text-sm text-muted truncate max-w-[50%]">{household?.name}</span>
        </header>
        {(!online || queued > 0) && (
          <div role="status" className="mx-4 md:mx-8 mt-3 flex items-center gap-2 rounded-xl bg-mango-soft text-ink px-3 py-2 text-sm">
            <Icon name={online ? 'sync' : 'wifi'} className="w-4 h-4" />
            {online ? `Syncing ${queued} offline change(s)…` : `You're offline. Showing saved data${queued ? `, ${queued} change(s) will sync later` : ''}.`}
          </div>)}
        <main className="max-w-5xl mx-auto px-4 md:px-8 py-5">{children}</main>
      </div>

      <nav aria-label="Primary" className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-line grid grid-cols-5" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {MAIN.map((n) => (
          <Link key={n.href} href={n.href} className={`flex flex-col items-center gap-0.5 py-2 text-xs ${active(n.href) ? 'text-leaf font-semibold' : 'text-muted'}`}><Icon name={n.icon} />{n.label}</Link>))}
        <button onClick={() => setMore((m) => !m)} className={`relative flex flex-col items-center gap-0.5 py-2 text-xs ${more ? 'text-leaf' : 'text-muted'}`} aria-expanded={more}>
          <Icon name="more" />More{unread > 0 && <span className="absolute top-1 right-5 w-2 h-2 rounded-full bg-beet" />}
        </button>
      </nav>
      {more && (
        <div className="md:hidden fixed inset-0 z-30 bg-ink/40" onClick={() => setMore(false)}>
          <div className="sheet-in absolute bottom-16 inset-x-3 bg-surface rounded-2xl p-2 border border-line" onClick={(e) => e.stopPropagation()}>
            {MORE.map(link)}
            <button onClick={() => { logout(); router.replace('/login'); }} className="w-full text-left px-3 py-2.5 text-beet font-medium">Sign out</button>
          </div>
        </div>)}
      <Toaster />
    </div>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  return <SessionProvider><Frame>{children}</Frame></SessionProvider>;
}
