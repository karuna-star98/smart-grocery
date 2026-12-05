'use client';
import { ReactNode, useEffect, useState, ButtonHTMLAttributes, InputHTMLAttributes, SelectHTMLAttributes } from 'react';

const ICONS: Record<string, string> = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  list: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01',
  pantry: 'M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01',
  scan: 'M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M7 12h10',
  recipe: 'M6 3h12v18l-6-3-6 3zM9 8h6M9 12h6',
  price: 'M4 18l5-6 4 3 7-9M15 6h5v5',
  chart: 'M5 20V10M12 20V4M19 20v-7',
  bell: 'M6 16V11a6 6 0 1112 0v5l2 2H4zM10 20a2 2 0 004 0',
  users: 'M16 19v-1a4 4 0 00-4-4H8a4 4 0 00-4 4v1M10 11a3 3 0 100-6 3 3 0 000 6zM20 19v-1a4 4 0 00-3-3.8M16 5.2a3 3 0 010 5.6',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', check: 'M5 12l5 5 9-10',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  wifi: 'M5 12a10 10 0 0114 0M8.5 15.5a5 5 0 017 0M12 19h.01',
  sync: 'M20 11a8 8 0 00-14-4M4 5v4h4M4 13a8 8 0 0014 4M20 19v-4h-4',
};
export const Icon = ({ name, className = 'w-5 h-5' }: { name: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICONS[name] || ''} /></svg>
);

const BTN = {
  primary: 'bg-leaf text-on-strong hover:opacity-90', soft: 'bg-leaf-soft text-leaf hover:opacity-80',
  ghost: 'border border-line hover:bg-line/40', danger: 'bg-beet-soft text-beet hover:opacity-80',
};
export function Button({ variant = 'primary', small, className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BTN; small?: boolean }) {
  return <button {...p} className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium transition disabled:opacity-50 disabled:pointer-events-none ${small ? 'px-3 py-1.5 text-sm' : 'px-4 py-2.5'} ${BTN[variant]} ${className}`} />;
}
export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <section className={`bg-surface border border-line rounded-shelf ${className}`}>{children}</section>
);
export const Badge = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${className}`}>{children}</span>
);
const field = 'w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-base placeholder:text-muted/70';
export const Input = ({ label, className = '', ...p }: InputHTMLAttributes<HTMLInputElement> & { label?: string }) => (
  <label className="block text-sm">{label && <span className="mb-1 block text-muted">{label}</span>}<input {...p} className={`${field} ${className}`} /></label>
);
export const Select = ({ label, children, className = '', ...p }: SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) => (
  <label className="block text-sm">{label && <span className="mb-1 block text-muted">{label}</span>}<select {...p} className={`${field} ${className}`}>{children}</select></label>
);
export const Empty = ({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) => (
  <div className="text-center py-12 px-4"><p className="font-display text-lg">{title}</p>{hint && <p className="text-muted mt-1 max-w-sm mx-auto">{hint}</p>}{action && <div className="mt-4">{action}</div>}</div>
);
export const Skeleton = ({ rows = 3 }: { rows?: number }) => (
  <div className="space-y-2" aria-busy>{Array.from({ length: rows }, (_, i) => <div key={i} className="h-14 rounded-shelf bg-line/50 animate-pulse" />)}</div>
);
export function PageHeader({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return <div className="flex items-end justify-between gap-3 mb-5"><div><h1 className="text-2xl font-bold">{title}</h1>{sub && <p className="text-muted text-sm mt-0.5">{sub}</p>}</div>{action}</div>;
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/40" onClick={onClose} role="dialog" aria-modal aria-label={title}>
      <div className="sheet-in bg-surface w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4"><h2 className="text-lg font-bold">{title}</h2><button onClick={onClose} aria-label="Close" className="p-1 text-muted"><Icon name="x" /></button></div>
        {children}
      </div>
    </div>
  );
}

export const toast = (msg: string, tone: 'ok' | 'bad' = 'ok') => window.dispatchEvent(new CustomEvent('sg:toast', { detail: { msg, tone } }));
export function Toaster() {
  const [t, setT] = useState<{ msg: string; tone: string; id: number } | null>(null);
  useEffect(() => {
    const h = (e: any) => { const id = Date.now(); setT({ ...e.detail, id }); setTimeout(() => setT((x) => (x?.id === id ? null : x)), 3200); };
    window.addEventListener('sg:toast', h); return () => window.removeEventListener('sg:toast', h);
  }, []);
  return t ? <div role="status" className={`fixed z-[60] left-1/2 -translate-x-1/2 bottom-24 md:bottom-8 px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium sheet-in ${t.tone === 'bad' ? 'bg-beet text-on-strong' : 'bg-ink text-bg'}`}>{t.msg}</div> : null;
}
export const errMsg = (e: any) => (e?.message || 'Something went wrong');
