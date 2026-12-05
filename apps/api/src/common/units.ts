export type UnitName = 'PIECE' | 'G' | 'GRAM' | 'KG' | 'ML' | 'L' | 'TBSP' | 'TSP' | 'PACK';

// factor to the family's base unit (g for mass, ml for volume, 1 for count)
const TABLE: Record<UnitName, { family: 'mass' | 'volume' | 'count'; f: number }> = {
  G: { family: 'mass', f: 1 }, GRAM: { family: 'mass', f: 1 }, KG: { family: 'mass', f: 1000 },
  ML: { family: 'volume', f: 1 }, L: { family: 'volume', f: 1000 }, TBSP: { family: 'volume', f: 15 }, TSP: { family: 'volume', f: 5 },
  PIECE: { family: 'count', f: 1 }, PACK: { family: 'count', f: 1 },
};

/** Converts qty between compatible units; returns null when families differ (e.g. KG -> L). */
export function convert(qty: number, from: UnitName, to: UnitName): number | null {
  if (from === to) return qty;
  const a = TABLE[from], b = TABLE[to];
  if (!a || !b || a.family !== b.family) return null;
  return (qty * a.f) / b.f;
}

/** Same as convert but falls back to the raw qty when units are incompatible (keeps totals non-zero). */
export const convertOrRaw = (qty: number, from: UnitName, to: UnitName) => convert(qty, from, to) ?? qty;

export const DAY_MS = 86_400_000;
export const daysUntil = (d: Date | string | null | undefined, now = Date.now()) =>
  d ? Math.ceil((new Date(d).getTime() - now) / DAY_MS) : null;
