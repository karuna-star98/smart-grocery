import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';

@Injectable()
export class HouseholdsService {
  constructor(private prisma: PrismaService, private access: AccessService) {}

  async create(userId: string, name: string) {
    return this.prisma.household.create({
      data: { name, members: { create: { userId, role: 'OWNER' } }, lists: { create: { title: 'Main List' } } },
      include: { lists: true },
    });
  }

  mine(userId: string) {
    return this.prisma.household.findMany({ where: { members: { some: { userId } } }, include: { _count: { select: { members: true, items: true } } } });
  }

  async get(userId: string, id: string) {
    await this.access.assertMember(userId, id);
    const h = await this.prisma.household.findUnique({
      where: { id },
      include: { members: { include: { user: { select: { id: true, email: true, name: true } } } }, invites: true, lists: true },
    });
    if (!h) throw new NotFoundException();
    return h;
  }

  /** Adds the member if the user exists; otherwise stores a pending invite that is accepted on sign-up. */
  async invite(userId: string, householdId: string, rawEmail: string) {
    await this.access.assertMember(userId, householdId, true);
    const email = rawEmail.toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user) {
      const exists = await this.prisma.householdMember.findUnique({ where: { userId_householdId: { userId: user.id, householdId } } });
      if (exists) throw new BadRequestException('Already a member');
      await this.prisma.householdMember.create({ data: { userId: user.id, householdId } });
      return { status: 'added', email };
    }
    await this.prisma.invite.upsert({
      where: { householdId_email: { householdId, email } },
      update: {}, create: { householdId, email, invitedById: userId },
    });
    return { status: 'pending', email };
  }

  async removeMember(userId: string, householdId: string, memberUserId: string) {
    if (userId !== memberUserId) await this.access.assertMember(userId, householdId, true);
    else await this.access.assertMember(userId, householdId);
    const target = await this.prisma.householdMember.findUnique({ where: { userId_householdId: { userId: memberUserId, householdId } } });
    if (!target) throw new NotFoundException();
    if (target.role === 'OWNER') throw new BadRequestException('The owner cannot be removed');
    await this.prisma.householdMember.delete({ where: { id: target.id } });
    return { removed: true };
  }

  async revokeInvite(userId: string, householdId: string, inviteId: string) {
    await this.access.assertMember(userId, householdId, true);
    await this.prisma.invite.deleteMany({ where: { id: inviteId, householdId } });
    return { revoked: true };
  }
}
