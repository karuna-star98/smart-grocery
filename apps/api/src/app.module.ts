import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule, PrismaService } from './prisma/prisma.service';
import { AccessModule } from './common/access.service';
import { RealtimeModule } from './realtime/realtime.service';
import { AuthModule } from './auth/auth.module';
import { HouseholdsModule } from './households/households.module';
import { InventoryModule } from './inventory/inventory.module';
import { ListModule } from './list/list.module';
import { RecipesModule } from './recipes/recipes.module';
import { PricesModule } from './prices/prices.module';
import { ImportModule } from './import/import.module';
import { NotificationsModule } from './notifications/notifications.module';
import { InsightsModule } from './insights/insights.module';
import { JobsModule } from './jobs/jobs.module';

@Controller()
class HealthController {
  constructor(private prisma: PrismaService) {}
  @Get('health') async health() { await this.prisma.$queryRaw`SELECT 1`; return { status: 'ok', time: new Date().toISOString() }; }
}

@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 200 }]),
    JwtModule.register({ global: true, secret: process.env.JWT_SECRET || 'dev-only-secret', signOptions: { expiresIn: '7d' } }),
    PrismaModule, AccessModule, RealtimeModule,
    AuthModule, HouseholdsModule, InventoryModule, ListModule, RecipesModule, PricesModule,
    ImportModule, NotificationsModule, InsightsModule, JobsModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
