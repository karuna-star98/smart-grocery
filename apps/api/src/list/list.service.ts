import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { RealtimeService } from '../realtime/realtime.service';
import { InventoryService } from '../inventory/inventory.service';
import { SuggestService } from '../suggest/suggest.service';
import { AddEntryDto, ApplySuggestionsDto, CompleteShoppingDto, UpdateEntryDto } from '../common/dto';
import { priceTrend } from '../common/stock';
import { DAY_MS } from '../common/units';

@Injectable()
export class ListService {
  constructor(private prisma: PrismaService, private access: AccessService, private rt: RealtimeService,
    private inv: InventoryService, private suggest: SuggestService) {}

  private changed(householdId: string, by?: string) { this.rt.emit({ householdId, type: 'list', by }); }

  /** The household's active list with aisle + last-price/trend per entry (creates "Main List" on first use). */
  async current(userId: string, householdId?: string) {
    const hid = await this.access.resolveHousehold(userId, householdId);
    let list = await this.prisma.groceryList.findFirst({ where: { householdId: hid }, orderBy: { createdAt: 'asc' } });
    if (!list) list = await this.prisma.groceryList.create({ data: { householdId: hid } });
    const entries = await this.prisma.groceryEntry.findMany({
      where: { listId: list.id }, orderBy: [{ checked: 'asc' }, { createdAt: 'asc' }],
      include: { item: { include: { prices: { orderBy: { recordedAt: 'desc' }, take: 5 } } } },
    });
    return {
      ...list, householdId: hid,
      entries: entries.map(({ item, ...e }) => ({
        ...e,
        item: item ? { id: item.id, name: item.name, category: item.category, preferredAisle: item.preferredAisle, preferredStore: item.preferredStore, defaultUnit: item.defaultUnit } : null,
        aisle: item?.preferredAisle || item?.category || 'Other',
        lastPrice: item?.prices[0]?.price ?? null, trend: item ? priceTrend(item.prices) : 'flat',
      })),
    };
  }

  async add(userId: string, listId: string, dto: AddEntryDto) {
    const list = await this.access.list(userId, listId);
    if (!dto.itemId && !dto.customText?.trim()) throw new BadRequestException('Provide an item or some text');
    if (dto.itemId) {
      const item = await this.access.item(userId, dto.itemId);
      if (item.householdId !== list.householdId) throw new BadRequestException('Item belongs to another household');
      const dupe = await this.prisma.groceryEntry.findFirst({ where: { listId, itemId: dto.itemId, checked: false } });
      if (dupe) { // merge instead of duplicating
        const r = await this.prisma.groceryEntry.update({ where: { id: dupe.id }, data: { qty: (dupe.qty ?? 0) + (dto.qty ?? 0) || dupe.qty } });
        this.changed(list.householdId, userId); return r;
      }
    }
    const r = await this.prisma.groceryEntry.create({
      data: { listId, itemId: dto.itemId, customText: dto.customText, qty: dto.qty, unit: dto.unit as any, source: dto.source ?? 'manual',
        neededBy: dto.neededBy ? new Date(dto.neededBy) : undefined, addedById: userId } });
    this.changed(list.householdId, userId);
    return r;
  }

  async check(userId: string, id: string, checked: boolean) {
    const e = await this.access.entry(userId, id);
    const r = await this.prisma.groceryEntry.update({ where: { id }, data: { checked } });
    this.changed(e.list.householdId, userId);
    return r;
  }

  async update(userId: string, id: string, dto: UpdateEntryDto) {
    const e = await this.access.entry(userId, id);
    const r = await this.prisma.groceryEntry.update({ where: { id }, data: { ...dto, unit: dto.unit as any, neededBy: dto.neededBy ? new Date(dto.neededBy) : undefined } });
    this.changed(e.list.householdId, userId);
    return r;
  }

  async remove(userId: string, id: string) {
    const e = await this.access.entry(userId, id);
    await this.prisma.groceryEntry.delete({ where: { id } });
    this.changed(e.list.householdId, userId);
    return { deleted: true };
  }

  suggestions(userId: string, householdId?: string) {
    return this.access.resolveHousehold(userId, householdId).then((h) => this.suggest.suggestRestocks(h));
  }

  async applySuggestions(userId: string, listId: string, dto: ApplySuggestionsDto) {
    const list = await this.access.list(userId, listId);
    const reasons = dto.reasons?.length ? dto.reasons : ['lowstock', 'predicted'];
    const picks = (await this.suggest.suggestRestocks(list.householdId)).filter((s) => reasons.includes(s.reason));
    for (const s of picks) {
      await this.prisma.groceryEntry.create({ data: { listId, itemId: s.itemId, customText: s.reason === 'expiry' ? `Use soon: ${s.name}` : undefined,
        qty: s.qty, unit: s.reason === 'expiry' ? undefined : (s.unit as any), source: s.reason === 'predicted' ? 'suggestion' : s.reason, addedById: userId } });
    }
    this.changed(list.householdId, userId);
    return { added: picks.length };
  }

  async addRecipe(userId: string, listId: string, recipeId: string) {
    const list = await this.access.list(userId, listId);
    const recipe = await this.access.recipe(userId, recipeId);
    if (recipe.householdId !== list.householdId) throw new BadRequestException('Recipe belongs to another household');
    const r = await this.suggest.addRecipeToList(listId, recipeId, userId);
    this.changed(list.householdId, userId);
    return r;
  }

  async clearChecked(userId: string, listId: string) {
    const list = await this.access.list(userId, listId);
    const r = await this.prisma.groceryEntry.deleteMany({ where: { listId, checked: true } });
    this.changed(list.householdId, userId);
    return { cleared: r.count };
  }

  /** "Finished shopping": checked entries become pantry lots and leave the list. */
  async complete(userId: string, listId: string, dto: CompleteShoppingDto) {
    const list = await this.access.list(userId, listId);
    const entries = await this.prisma.groceryEntry.findMany({ where: { listId, checked: true }, include: { item: true } });
    for (const e of entries) {
      const item = e.item ?? (e.customText ? await this.inv.upsertItem(list.householdId, e.customText.replace(/^Use soon:\s*/i, ''), e.unit ?? 'PIECE') : null);
      if (!item || e.source === 'expiry') continue;
      const expiryAt = dto.defaultShelfLifeDays ? new Date(Date.now() + dto.defaultShelfLifeDays * DAY_MS) : null;
      await this.inv.stockIn(item.id, e.qty || 1, e.unit ?? item.defaultUnit, { expiryAt, store: dto.store });
    }
    await this.prisma.groceryEntry.deleteMany({ where: { listId, checked: true } });
    this.changed(list.householdId, userId);
    return { stocked: entries.length };
  }
}
