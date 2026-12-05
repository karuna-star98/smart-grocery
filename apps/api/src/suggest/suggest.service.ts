import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DAY_MS, UnitName, convertOrRaw, daysUntil } from '../common/units';
import { lotRemaining, stockOf } from '../common/stock';

export type SuggestionReason = 'lowstock' | 'predicted' | 'expiry';
export interface Suggestion {
  itemId: string; name: string; reason: SuggestionReason; qty?: number; unit: string; detail: string; stock: number; daysLeft?: number | null;
}
const EXPIRY_WINDOW_DAYS = 3;
const RATE_WINDOW_DAYS = 30;

@Injectable()
export class SuggestService {
  constructor(private prisma: PrismaService) {}

  /** Average daily consumption (in the item's default unit) over the last 30 days. */
  async usageRate(itemId: string): Promise<number> {
    const since = new Date(Date.now() - RATE_WINDOW_DAYS * DAY_MS);
    const ev = await this.prisma.usageEvent.findMany({ where: { itemId, type: 'CONSUME', createdAt: { gte: since } }, orderBy: { createdAt: 'asc' } });
    if (!ev.length) return 0;
    const span = Math.min(RATE_WINDOW_DAYS, Math.max(7, (Date.now() - ev[0].createdAt.getTime()) / DAY_MS));
    return ev.reduce((a, e) => a + e.qty, 0) / span;
  }

  /** Nightly job helper: persist the inferred rate on each item. */
  async refreshUsageRates(householdId: string) {
    const items = await this.prisma.item.findMany({ where: { householdId }, select: { id: true } });
    for (const it of items) await this.prisma.item.update({ where: { id: it.id }, data: { avgDailyUse: (await this.usageRate(it.id)) || null } });
    return items.length;
  }

  /** Low-stock + predicted run-out + expiry suggestions, skipping items already waiting on the list. */
  async suggestRestocks(householdId: string): Promise<Suggestion[]> {
    const [items, open] = await Promise.all([
      this.prisma.item.findMany({ where: { householdId }, include: { inventory: true } }),
      this.prisma.groceryEntry.findMany({ where: { checked: false, itemId: { not: null }, list: { householdId } }, select: { itemId: true, source: true } }),
    ]);
    const onList = new Set(open.map((e) => e.itemId));
    const expiryOnList = new Set(open.filter((e) => e.source === 'expiry').map((e) => e.itemId));
    const out: Suggestion[] = [];

    for (const it of items) {
      const stock = stockOf(it);
      const live = it.inventory.filter((l) => lotRemaining(l) > 0);
      const expSoon = live.filter((l) => l.expiryAt && (daysUntil(l.expiryAt) as number) <= EXPIRY_WINDOW_DAYS);
      const hasHistory = it.inventory.length > 0 || it.avgDailyUse != null;

      if (!onList.has(it.id) && hasHistory) {
        const rate = it.avgDailyUse ?? 0;
        const daysLeft = rate > 0 ? stock / rate : null;
        if (stock < it.minQty) {
          out.push({ itemId: it.id, name: it.name, reason: 'lowstock', qty: Math.max(1, Math.ceil(it.minQty - stock)), unit: it.defaultUnit,
            stock, daysLeft, detail: `Only ${stock} ${it.defaultUnit} left (minimum ${it.minQty})` });
        } else if (daysLeft !== null && daysLeft <= 3) {
          out.push({ itemId: it.id, name: it.name, reason: 'predicted', qty: Math.max(1, Math.ceil(rate * 7 - stock)), unit: it.defaultUnit,
            stock, daysLeft: Math.round(daysLeft * 10) / 10, detail: `At your usual pace this runs out in ~${Math.max(0, Math.round(daysLeft))} day(s)` });
        }
      }
      if (expSoon.length && !expiryOnList.has(it.id)) {
        const soonest = Math.min(...expSoon.map((l) => daysUntil(l.expiryAt) as number));
        out.push({ itemId: it.id, name: it.name, reason: 'expiry', unit: it.defaultUnit, stock, daysLeft: soonest,
          detail: soonest < 0 ? `Expired ${-soonest} day(s) ago, use or discard` : soonest === 0 ? 'Expires today, use it now' : `Expires in ${soonest} day(s), consume soon or buy a smaller pack next time` });
      }
    }
    const rank = { lowstock: 0, predicted: 1, expiry: 2 };
    return out.sort((a, b) => rank[a.reason] - rank[b.reason]);
  }

  /** Pushes only the *missing* quantity of each recipe ingredient to the list (pantry stock is subtracted). */
  async addRecipeToList(listId: string, recipeId: string, userId?: string) {
    const list = await this.prisma.groceryList.findUniqueOrThrow({ where: { id: listId } });
    const r = await this.prisma.recipe.findUniqueOrThrow({ where: { id: recipeId }, include: { ingredients: true } });
    let added = 0, skipped = 0;
    for (const ing of r.ingredients) {
      let need = ing.qty;
      if (ing.itemId) {
        const item = await this.prisma.item.findUnique({ where: { id: ing.itemId }, include: { inventory: true } });
        if (item) need = ing.qty - convertOrRaw(stockOf(item), item.defaultUnit as UnitName, ing.unit as UnitName);
      }
      if (need <= 0.0001) { skipped++; continue; }
      const existing = await this.prisma.groceryEntry.findFirst({
        where: { listId, checked: false, unit: ing.unit, ...(ing.itemId ? { itemId: ing.itemId } : { customText: ing.name }) } });
      if (existing) await this.prisma.groceryEntry.update({ where: { id: existing.id }, data: { qty: (existing.qty ?? 0) + need } });
      else await this.prisma.groceryEntry.create({ data: { listId: list.id, itemId: ing.itemId ?? undefined, customText: ing.name, qty: Math.round(need * 100) / 100, unit: ing.unit, source: 'recipe', addedById: userId } });
      added++;
    }
    return { added, skipped, recipe: r.title };
  }
}
