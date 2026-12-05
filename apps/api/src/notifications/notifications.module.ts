import { Controller, Get, Injectable, Module, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { JwtGuard } from '../common/jwt.guard';

@Injectable()
export class NotificationsService {
  constructor(private prisma: PrismaService, private access: AccessService) {}
  async list(userId: string, householdId?: string) {
    const hid = await this.access.resolveHousehold(userId, householdId);
    const [items, unread] = await Promise.all([
      this.prisma.notification.findMany({ where: { householdId: hid }, orderBy: { createdAt: 'desc' }, take: 50 }),
      this.prisma.notification.count({ where: { householdId: hid, readAt: null } }),
    ]);
    return { items, unread };
  }
  async read(userId: string, id: string) {
    const n = await this.prisma.notification.findUnique({ where: { id } });
    if (n) await this.access.assertMember(userId, n.householdId);
    return this.prisma.notification.updateMany({ where: { id }, data: { readAt: new Date() } });
  }
  async readAll(userId: string, householdId?: string) {
    const hid = await this.access.resolveHousehold(userId, householdId);
    return this.prisma.notification.updateMany({ where: { householdId: hid, readAt: null }, data: { readAt: new Date() } });
  }
}

@ApiTags('notifications') @ApiBearerAuth()
@Controller('notifications') @UseGuards(JwtGuard)
export class NotificationsController {
  constructor(private svc: NotificationsService) {}
  @Get() list(@Req() req, @Query('householdId') h?: string) { return this.svc.list(req.user.sub, h); }
  @Post('read-all') readAll(@Req() req, @Query('householdId') h?: string) { return this.svc.readAll(req.user.sub, h); }
  @Patch(':id/read') read(@Req() req, @Param('id') id: string) { return this.svc.read(req.user.sub, id); }
}

@Module({ controllers: [NotificationsController], providers: [NotificationsService] })
export class NotificationsModule {}
