import { Controller, Get, Injectable, Module, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { JwtGuard } from '../common/jwt.guard';
import { SuggestModule } from '../suggest/suggest.module';
import { SuggestService } from '../suggest/suggest.service';
import { DAY_MS, daysUntil } from '../common/units';
import { lotRemaining } from '../common/stock';

@Injectable()
export class InsightsService {
  constructor(private prisma: PrismaService, private access: AccessService, private suggest: SuggestService) {}

  async overview(userId: string, householdId?: string) {
    const hid = await this.access.resolveHousehold(userId, householdId);
    const since30 = new Date(Date.now() - 30 * DAY_MS), since180 = new Date(Date.now() - 180 * DAY_MS);
    const [lots, itemCount, openEntries, events, prices, suggestions, unread, items] = await Promise.all([
      this.prisma.inventoryLot.findMany({ where: { item: { householdId: hid } }, include: { item: true } }),
      this.prisma.item.count({ where: { householdId: hid } }),
      this.prisma.groceryEntry.count({ where: { checked: false, list: { householdId: hid } } }),
      this.prisma.usageEvent.findMany({ where: { item: { householdId: hid }, createdAt: { gte: since30 } }, include: { item: true } }),
      this.prisma.priceHistory.findMany({ where: { item: { householdId: hid }, recordedAt: { gte: since180 } } }),
      this.suggest.suggestRestocks(hid),
      this.prisma.notification.count({ where: { householdId: hid, readAt: null } }),
      this.prisma.item.findMany({ where: { householdId: hid }, select: { category: true, _count: { select: { inventory: true } } } }),
    ]);

    const live = lots.filter((l) => lotRemaining(l) > 0);
    const withDays = live.map((l) => ({ lotId: l.id, itemId: l.itemId, name: l.item.name, qty: Math.round(lotRemaining(l) * 100) / 100, unit: l.unit, expiryAt: l.expiryAt, days: daysUntil(l.expiryAt) }));
    const useSoon = withDays.filter((l) => l.days !== null && l.days <= 3).sort((a, b) => a.days! - b.days!).slice(0, 8);

    const sum = (type: string) => events.filter((e) => e.type === type).reduce((a, e) => a + e.qty, 0);
    const consumed = sum('CONSUME'), wasted = sum('WASTE');
    const top = new Map<string, number>();
    events.filter((e) => e.type === 'CONSUME').forEach((e) => top.set(e.item.name, (top.get(e.item.name) ?? 0) + e.qty));

    const spend = new Map<string, number>();
    for (const p of prices) { const k = p.recordedAt.toISOString().slice(0, 7); spend.set(k, (spend.get(k) ?? 0) + p.price); }
    const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - (5 - i)); return d.toISOString().slice(0, 7); });

    const cats = new Map<string, number>();
    live.forEach((l) => cats.set(l.item.category || 'Other', (cats.get(l.item.category || 'Other') ?? 0) + 1));

    return {
      householdId: hid,
      kpis: { items: itemCount, activeLots: live.length, expiringSoon: withDays.filter((l) => l.days !== null && l.days >= 0 && l.days <= 3).length,
        expired: withDays.filter((l) => l.days !== null && l.days < 0).length, lowStock: suggestions.filter((s) => s.reason !== 'expiry').length,
        openListItems: openEntries, unreadAlerts: unread },
      useSoon,
      waste: { consumed30d: Math.round(consumed * 100) / 100, wasted30d: Math.round(wasted * 100) / 100, wastePct: consumed + wasted ? Math.round((wasted / (consumed + wasted)) * 1000) / 10 : 0 },
      topConsumed: [...top].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, qty]) => ({ name, qty: Math.round(qty * 100) / 100 })),
      monthlySpend: months.map((m) => ({ month: m, total: Math.round((spend.get(m) ?? 0) * 100) / 100 })),
      categories: [...cats].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
      suggestions: suggestions.slice(0, 5),
    };
  }
}

@ApiTags('insights') @ApiBearerAuth()
@Controller('insights') @UseGuards(JwtGuard)
export class InsightsController {
  constructor(private svc: InsightsService) {}
  @Get('overview') overview(@Req() req, @Query('householdId') h?: string) { return this.svc.overview(req.user.sub, h); }
}

@Module({ imports: [SuggestModule], controllers: [InsightsController], providers: [InsightsService] })
export class InsightsModule {}
