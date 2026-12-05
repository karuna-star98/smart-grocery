export const UNITS = ['PIECE', 'PACK', 'G', 'KG', 'ML', 'L', 'TBSP', 'TSP'] as const;
export const unitLabel = (u?: string | null) => ({ PIECE: 'pc', PACK: 'pack', G: 'g', GRAM: 'g', KG: 'kg', ML: 'ml', L: 'L', TBSP: 'tbsp', TSP: 'tsp' } as any)[u || ''] ?? (u || '');
export const inr = (n?: number | null) => (n == null ? '–' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n));
export const qtyText = (q?: number | null, u?: string | null) => (q == null ? '' : `${Math.round(q * 100) / 100} ${unitLabel(u)}`.trim());
export const daysLeft = (d?: string | null) => (d ? Math.ceil((new Date(d).getTime() - Date.now()) / 86400000) : null);
export const dateShort = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');
export const trendIcon = (t?: string) => (t === 'up' ? '▲' : t === 'down' ? '▼' : '–');
// price up = bad (beet), price down = good (leaf)
export const trendTone = (t?: string) => (t === 'up' ? 'text-beet' : t === 'down' ? 'text-leaf' : 'text-muted');
export const SOURCE_LABEL: Record<string, string> = { lowstock: 'Low stock', suggestion: 'Running out', recipe: 'Recipe', manual: 'Added by hand', expiry: 'Use soon' };

export function expiryTone(days: number | null) {
  if (days === null) return { cls: 'bg-line/60 text-muted', label: 'No expiry' };
  if (days < 0) return { cls: 'bg-beet text-on-strong', label: `Expired ${-days}d ago` };
  if (days === 0) return { cls: 'bg-beet text-on-strong', label: 'Expires today' };
  if (days <= 3) return { cls: 'bg-mango text-on-mango', label: `${days}d left` };
  if (days <= 7) return { cls: 'bg-mango-soft text-ink', label: `${days}d left` };
  return { cls: 'bg-leaf-soft text-leaf', label: `${days}d left` };
}
