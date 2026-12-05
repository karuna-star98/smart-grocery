import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto, RegisterDto } from '../common/dto';
import { HouseholdsService } from '../households/households.service';

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService, private households: HouseholdsService) {}

  private sign(u: { id: string; email: string }) {
    return this.jwt.signAsync({ sub: u.id, email: u.email });
  }

  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email } })) throw new ConflictException('Email already registered');
    const user = await this.prisma.user.create({ data: { email, name: dto.name, password: await bcrypt.hash(dto.password, 12) } });

    // accept any pending invites; otherwise bootstrap a personal household so the app is usable immediately
    const invites = await this.prisma.invite.findMany({ where: { email } });
    for (const inv of invites) {
      await this.prisma.householdMember.create({ data: { userId: user.id, householdId: inv.householdId } });
    }
    if (invites.length) await this.prisma.invite.deleteMany({ where: { email } });
    else await this.households.create(user.id, `${dto.name || email.split('@')[0]}'s Home`);
    return { token: await this.sign(user), user: await this.me(user.id) };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email.toLowerCase() } });
    // constant-ish time: always run a compare to avoid user-enumeration timing leaks
    const ok = await bcrypt.compare(dto.password, user?.password ?? '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidi');
    if (!user || !ok) throw new UnauthorizedException('Invalid email or password');
    return { token: await this.sign(user), user: await this.me(user.id) };
  }

  async me(userId: string) {
    const u = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, email: true, name: true, households: { select: { role: true, household: { select: { id: true, name: true } } } } },
    });
    return { id: u.id, email: u.email, name: u.name, households: u.households.map((h) => ({ ...h.household, role: h.role })) };
  }
}
