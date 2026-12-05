import { Body, Controller, Get, Injectable, Module, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { JwtGuard } from '../common/jwt.guard';
import { PriceDto } from '../common/dto';
import { priceTrend } from '../common/stock';

@Injectable()
export class PricesService {
  constructor(private prisma: PrismaService, private access: AccessService) {}

  async history(userId: string, itemId: string) {
    await this.access.item(userId, itemId);
    return this.prisma.priceHistory.findMany({ where: { itemId }, orderBy: { recordedAt: 'desc' }, take: 5 });
  }
  async record(userId: string, itemId: string, dto: PriceDto) {
    await this.access.item(userId, itemId);
    return this.prisma.priceHistory.create({ data: { itemId, price: dto.price, store: dto.store, currency: dto.currency ?? 'INR' } });
  }
  /** Per item: last 5 prices, trend arrow, average and the cheapest store seen. */
  async summary(userId: string, householdId?: string) {
    const hid = await this.access.resolveHousehold(userId, householdId);
    const items = await this.prisma.item.findMany({ where: { householdId: hid, prices: { some: {} } }, include: { prices: { orderBy: { recordedAt: 'desc' }, take: 20 } }, orderBy: { name: 'asc' } });
    return items.map((it) => {
      const last5 = it.prices.slice(0, 5);
      const byStore = new Map<string, number[]>();
      for (const p of it.prices) if (p.store) byStore.set(p.store, [...(byStore.get(p.store) ?? []), p.price]);
      const stores = [...byStore].map(([store, ps]) => ({ store, avg: ps.reduce((a, b) => a + b, 0) / ps.length })).sort((a, b) => a.avg - b.avg);
      const avg = last5.reduce((a, p) => a + p.price, 0) / last5.length;
      return { itemId: it.id, name: it.name, category: it.category, last5, latest: last5[0].price, avg: Math.round(avg * 100) / 100,
        trend: priceTrend(last5), changePct: last5.length > 1 ? Math.round(((last5[0].price - last5[1].price) / last5[1].price) * 1000) / 10 : 0,
        cheapestStore: stores[0]?.store ?? null, stores };
    });
  }
}

@ApiTags('prices') @ApiBearerAuth()
@Controller('prices') @UseGuards(JwtGuard)
export class PricesController {
  constructor(private svc: PricesService) {}
  @Get('summary') summary(@Req() req, @Query('householdId') h?: string) { return this.svc.summary(req.user.sub, h); }
  @Get('item/:itemId/history') history(@Req() req, @Param('itemId') id: string) { return this.svc.history(req.user.sub, id); }
  @Post('item/:itemId') record(@Req() req, @Param('itemId') id: string, @Body() dto: PriceDto) { return this.svc.record(req.user.sub, id, dto); }
}

@Module({ controllers: [PricesController], providers: [PricesService] })
export class PricesModule {}
