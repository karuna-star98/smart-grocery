import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { RealtimeService } from '../realtime/realtime.service';
import { AddLotDto, ConsumeDto, ConsumeItemDto, CreateItemDto, UpdateItemDto } from '../common/dto';
import { UnitName, convert, convertOrRaw, daysUntil } from '../common/units';
import { lotRemaining, priceTrend, stockOf } from '../common/stock';

@Injectable()
export class InventoryService {
  constructor(private prisma: PrismaService, private access: AccessService, private rt: RealtimeService) {}

  private changed(householdId: string, by?: string) { this.rt.emit({ householdId, type: 'inventory', by }); }

  /** Find an item by (case-insensitive) name inside a household, or create it. */
  async upsertItem(householdId: string, name: string, unit: string, extra: { barcode?: string; category?: string } = {}) {
    const found = await this.prisma.item.findFirst({ where: { householdId, name: { equals: name.trim(), mode: 'insensitive' } } });
    if (found) {
      if (extra.barcode && !found.barcode) return this.prisma.item.update({ where: { id: found.id }, data: { barcode: extra.barcode } });
      return found;
    }
    return this.prisma.item.create({ data: { householdId, name: name.trim(), defaultUnit: unit as any, ...extra } });
  }

  /** Core stock-in: lot + purchase event (+ optional price). Used by manual add, receipts and "complete shopping". */
  async stockIn(itemId: string, qty: number, unit: string, o: { expiryAt?: Date | null; notes?: string; price?: number; store?: string } = {}) {
    const item = await this.prisma.item.findUniqueOrThrow({ where: { id: itemId } });
    const lot = await this.prisma.inventoryLot.create({ data: { itemId, qty, unit: unit as any, expiryAt: o.expiryAt ?? null, notes: o.notes ?? o.store } });
    await this.prisma.usageEvent.create({ data: { itemId, qty: convertOrRaw(qty, unit as UnitName, item.defaultUnit as UnitName), type: 'PURCHASE' } });
    if (o.price != null) await this.prisma.priceHistory.create({ data: { itemId, price: o.price, store: o.store ?? item.preferredStore } });
    this.changed(item.householdId);
    return lot;
  }

  async createItem(userId: string, dto: CreateItemDto) {
    await this.access.assertMember(userId, dto.householdId);
    const item = await this.prisma.item.create({ data: { ...dto, defaultUnit: dto.defaultUnit as any } });
    this.changed(dto.householdId, userId);
    return item;
  }

  async updateItem(userId: string, id: string, dto: UpdateItemDto) {
    const it = await this.access.item(userId, id);
    const r = await this.prisma.item.update({ where: { id }, data: { ...dto, defaultUnit: dto.defaultUnit as any } });
    this.changed(it.householdId, userId);
    return r;
  }

  async deleteItem(userId: string, id: string) {
    const it = await this.access.item(userId, id);
    await this.prisma.item.delete({ where: { id } });
    this.changed(it.householdId, userId);
    return { deleted: true };
  }

  async listItems(userId: string, householdId?: string) {
    const hid = await this.access.resolveHousehold(userId, householdId);
    const items = await this.prisma.item.findMany({ where: { householdId: hid }, orderBy: { name: 'asc' },
      include: { inventory: true, prices: { orderBy: { recordedAt: 'desc' }, take: 5 } } });
    return items.map(({ inventory, prices, ...it }) => {
      const live = inventory.filter((l) => lotRemaining(l) > 0);
      const soonest = live.map((l) => l.expiryAt).filter(Boolean).sort((a, b) => +a! - +b!)[0] ?? null;
      return { ...it, stock: stockOf({ defaultUnit: it.defaultUnit, inventory }), lots: live.length, nextExpiry: soonest,
        lastPrice: prices[0]?.price ?? null, trend: priceTrend(prices) };
    });
  }

  async addLot(userId: string, dto: AddLotDto) {
    const item = await this.access.item(userId, dto.itemId);
    const lot = await this.stockIn(dto.itemId, dto.qty, dto.unit, { expiryAt: dto.expiryAt ? new Date(dto.expiryAt) : null, notes: dto.notes, price: dto.price, store: dto.store });
    return { ...lot, itemName: item.name };
  }

  async consume(userId: string, dto: ConsumeDto) {
    const lot = await this.access.lot(userId, dto.lotId);
    if (dto.qty > lotRemaining(lot) + 1e-6) throw new BadRequestException(`Only ${lotRemaining(lot)} ${lot.unit} left in this lot`);
    const [updated] = await this.prisma.$transaction([
      this.prisma.inventoryLot.update({ where: { id: lot.id }, data: { consumedQty: { increment: dto.qty } } }),
      this.prisma.usageEvent.create({ data: { itemId: lot.itemId, qty: convertOrRaw(dto.qty, lot.unit as UnitName, lot.item.defaultUnit as UnitName), type: 'CONSUME' } }),
    ]);
    this.changed(lot.item.householdId, userId);
    return updated;
  }

  /** FIFO/FEFO: consume from the lots expiring first, spilling into the next lot when one runs out. */
  async consumeItem(userId: string, dto: ConsumeItemDto) {
    const item = await this.access.item(userId, dto.itemId);
    const lots = await this.prisma.inventoryLot.findMany({ where: { itemId: item.id }, orderBy: [{ expiryAt: { sort: 'asc', nulls: 'last' } }, { boughtAt: 'asc' }] });
    let left = dto.qty;
    const ops: any[] = [];
    for (const l of lots) {
      if (left <= 1e-9) break;
      const remInDefault = convertOrRaw(lotRemaining(l), l.unit as UnitName, item.defaultUnit as UnitName);
      if (remInDefault <= 0) continue;
      const take = Math.min(left, remInDefault);
      const takeInLot = convert(take, item.defaultUnit as UnitName, l.unit as UnitName) ?? take;
      ops.push(this.prisma.inventoryLot.update({ where: { id: l.id }, data: { consumedQty: { increment: takeInLot } } }));
      left -= take;
    }
    if (left > 1e-6) throw new BadRequestException(`Not enough stock: short by ${Math.round(left * 100) / 100} ${item.defaultUnit}`);
    ops.push(this.prisma.usageEvent.create({ data: { itemId: item.id, qty: dto.qty, type: 'CONSUME' } }));
    await this.prisma.$transaction(ops);
    this.changed(item.householdId, userId);
    return { consumed: dto.qty, unit: item.defaultUnit };
  }

  /** Discard what is left of a lot (expired / spoiled) and log it as waste. */
  async waste(userId: string, lotId: string) {
    const lot = await this.access.lot(userId, lotId);
    const rem = lotRemaining(lot);
    if (rem <= 0) return { wasted: 0 };
    await this.prisma.$transaction([
      this.prisma.inventoryLot.update({ where: { id: lotId }, data: { wastedQty: { increment: rem } } }),
      this.prisma.usageEvent.create({ data: { itemId: lot.itemId, qty: convertOrRaw(rem, lot.unit as UnitName, lot.item.defaultUnit as UnitName), type: 'WASTE' } }),
    ]);
    this.changed(lot.item.householdId, userId);
    return { wasted: rem, unit: lot.unit };
  }

  async deleteLot(userId: string, id: string) {
    const lot = await this.access.lot(userId, id);
    await this.prisma.inventoryLot.delete({ where: { id } });
    this.changed(lot.item.householdId, userId);
    return { deleted: true };
  }

  /** One row per active lot, soonest expiry first (drives the Pantry page). */
  async overview(userId: string, householdId?: string) {
    const hid = await this.access.resolveHousehold(userId, householdId);
    const lots = await this.prisma.inventoryLot.findMany({ where: { item: { householdId: hid } }, include: { item: true } });
    return lots.filter((l) => lotRemaining(l) > 0)
      .map((l) => ({ lotId: l.id, itemId: l.itemId, itemName: l.item.name, category: l.item.category, aisle: l.item.preferredAisle,
        qty: Math.round(lotRemaining(l) * 1000) / 1000, originalQty: l.qty, unit: l.unit, boughtAt: l.boughtAt, expiryAt: l.expiryAt,
        daysLeft: daysUntil(l.expiryAt), notes: l.notes }))
      .sort((a, b) => (a.expiryAt ? +new Date(a.expiryAt) : Infinity) - (b.expiryAt ? +new Date(b.expiryAt) : Infinity));
  }

  /** Barcode: known household item first, then the ingest microservice, then a graceful stub. */
  async barcode(userId: string, code: string, householdId?: string) {
    const hid = await this.access.resolveHousehold(userId, householdId);
    const known = await this.prisma.item.findFirst({ where: { householdId: hid, barcode: code } });
    if (known) return { known: true, item: known, name: known.name, unit: known.defaultUnit, category: known.category };
    try {
      const r = await fetch(`${process.env.INGEST_URL}/barcode/${encodeURIComponent(code)}`, { signal: AbortSignal.timeout(6000) });
      if (!r.ok) throw new Error(String(r.status));
      return { known: false, ...(await r.json()) };
    } catch {
      return { known: false, barcode: code, name: 'Unknown', unit: 'PIECE', category: 'Misc', source: 'offline' };
    }
  }

  async exportCsv(userId: string, householdId?: string) {
    const rows = await this.overview(userId, householdId);
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const head = 'item,category,qty,unit,bought,expiry,days_left';
    return [head, ...rows.map((r) => [r.itemName, r.category, r.qty, r.unit, r.boughtAt?.toISOString().slice(0, 10), r.expiryAt?.toISOString().slice(0, 10) ?? '', r.daysLeft ?? ''].map(esc).join(','))].join('\n');
  }
}
