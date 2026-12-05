import { Injectable, Module, OnModuleDestroy, OnModuleInit, Controller, Post, Req, UseGuards, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { SuggestModule } from '../suggest/suggest.module';
import { SuggestService } from '../suggest/suggest.service';
import { RealtimeService } from '../realtime/realtime.service';
import { AccessService } from '../common/access.service';
import { JwtGuard } from '../common/jwt.guard';
import { processDaily, startJobs } from './worker';

@Injectable()
export class JobsService implements OnModuleInit, OnModuleDestroy {
  private handle?: ReturnType<typeof startJobs>;
  constructor(private prisma: PrismaService, private suggest: SuggestService, private rt: RealtimeService) {}

  private deps() { return { prisma: this.prisma, suggest: this.suggest, onNotify: (householdId: string) => this.rt.emit({ householdId, type: 'notification' }) }; }
  onModuleInit() {
    if (process.env.ENABLE_JOBS === 'false') return;
    try { this.handle = startJobs(this.deps(), { host: process.env.REDIS_HOST || 'localhost', port: +(process.env.REDIS_PORT || 6379) }); }
    catch (e) { console.warn('[jobs] disabled:', (e as Error).message); }
  }
  async onModuleDestroy() { await this.handle?.close(); }
  runNow(householdId: string) { return processDaily(this.deps(), householdId); }
}

@ApiTags('jobs')
@Controller('jobs') @UseGuards(JwtGuard)
export class JobsController {
  constructor(private jobs: JobsService, private access: AccessService) {}
  /** Lets a member trigger today's digest immediately (handy for demos and tests). */
  @Post('digest/run') async run(@Req() req, @Query('householdId') h?: string) { return this.jobs.runNow(await this.access.resolveHousehold(req.user.sub, h)); }
}

@Module({ imports: [SuggestModule], controllers: [JobsController], providers: [JobsService] })
export class JobsModule {}
