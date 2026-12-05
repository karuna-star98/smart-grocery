import { convertOrRaw, UnitName } from './units';

interface LotLike { qty: number; consumedQty: number; wastedQty?: number; unit: any; expiryAt?: Date | null }
export const lotRemaining = (l: LotLike) => Math.max(0, l.qty - l.consumedQty - (l.wastedQty ?? 0));

/** Total remaining stock of an item expressed in its default unit (lots may use different units). */
export function stockOf(item: { defaultUnit: any; inventory: LotLike[] }) {
  const total = item.inventory.reduce((a, l) => a + convertOrRaw(lotRemaining(l), l.unit as UnitName, item.defaultUnit as UnitName), 0);
  return Math.round(total * 1000) / 1000;
}

export type Trend = 'up' | 'down' | 'flat';
/** prices must be ordered newest first. */
export function priceTrend(prices: { price: number }[]): Trend {
  if (prices.length < 2) return 'flat';
  const [latest, prev] = [prices[0].price, prices[1].price];
  return latest > prev ? 'up' : latest < prev ? 'down' : 'flat';
}
