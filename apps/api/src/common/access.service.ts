import { ForbiddenException, Global, Injectable, Module, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** Multi-tenant row-level checks: every resource resolves to a household the caller must belong to. */
@Injectable()
export class AccessService {
  constructor(private prisma: PrismaService) {}

  async assertMember(userId: string, householdId: string, ownerOnly = false) {
    const m = await this.prisma.householdMember.findUnique({ where: { userId_householdId: { userId, householdId } } });
    if (!m) throw new ForbiddenException('You are not a member of this household');
    if (ownerOnly && m.role !== 'OWNER') throw new ForbiddenException('Owner access required');
    return m;
  }

  /** Resolve the household the caller means: explicit id, else their first household. */
  async resolveHousehold(userId: string, householdId?: string) {
    if (householdId) { await this.assertMember(userId, householdId); return householdId; }
    const m = await this.prisma.householdMember.findFirst({ where: { userId }, orderBy: { id: 'asc' } });
    if (!m) throw new NotFoundException('Create or join a household first');
    return m.householdId;
  }

  private async guard(userId: string, householdId: string | undefined) {
    if (!householdId) throw new NotFoundException('Resource not found');
    await this.assertMember(userId, householdId);
    return householdId;
  }
  async item(userId: string, id: string) {
    const r = await this.prisma.item.findUnique({ where: { id } });
    await this.guard(userId, r?.householdId); return r!;
  }
  async lot(userId: string, id: string) {
    const r = await this.prisma.inventoryLot.findUnique({ where: { id }, include: { item: true } });
    await this.guard(userId, r?.item.householdId); return r!;
  }
  async list(userId: string, id: string) {
    const r = await this.prisma.groceryList.findUnique({ where: { id } });
    await this.guard(userId, r?.householdId); return r!;
  }
  async entry(userId: string, id: string) {
    const r = await this.prisma.groceryEntry.findUnique({ where: { id }, include: { list: true } });
    await this.guard(userId, r?.list.householdId); return r!;
  }
  async recipe(userId: string, id: string) {
    const r = await this.prisma.recipe.findUnique({ where: { id }, include: { ingredients: true } });
    await this.guard(userId, r?.householdId); return r!;
  }
}

@Global()
@Module({ providers: [AccessService], exports: [AccessService] })
export class AccessModule {}
