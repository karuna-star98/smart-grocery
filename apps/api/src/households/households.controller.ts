import { Body, Controller, Delete, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { HouseholdsService } from './households.service';
import { JwtGuard } from '../common/jwt.guard';
import { InviteDto, NameDto } from '../common/dto';

@ApiTags('households') @ApiBearerAuth()
@Controller('households')
@UseGuards(JwtGuard)
export class HouseholdsController {
  constructor(private svc: HouseholdsService) {}

  @Post()
  createHousehold(@Req() req, @Body() dto: NameDto) { return this.svc.create(req.user.sub, dto.name); }

  @Get()
  mine(@Req() req) { return this.svc.mine(req.user.sub); }

  @Get(':id')
  get(@Req() req, @Param('id') id: string) { return this.svc.get(req.user.sub, id); }

  @Post(':id/invite')
  invite(@Req() req, @Param('id') id: string, @Body() dto: InviteDto) {
    // add member if user exists; else create a pending invite accepted on registration
    return this.svc.invite(req.user.sub, id, dto.email);
  }

  @Delete(':id/members/:userId')
  removeMember(@Req() req, @Param('id') id: string, @Param('userId') userId: string) { return this.svc.removeMember(req.user.sub, id, userId); }

  @Delete(':id/invites/:inviteId')
  revoke(@Req() req, @Param('id') id: string, @Param('inviteId') inviteId: string) { return this.svc.revokeInvite(req.user.sub, id, inviteId); }
}
