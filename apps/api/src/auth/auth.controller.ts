import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LoginDto, RegisterDto } from '../common/dto';
import { JwtGuard } from '../common/jwt.guard';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private svc: AuthService) {}

  @Post('register') @Throttle({ default: { limit: 10, ttl: 60_000 } })
  register(@Body() dto: RegisterDto) { return this.svc.register(dto); }

  @Post('login') @Throttle({ default: { limit: 10, ttl: 60_000 } })
  login(@Body() dto: LoginDto) { return this.svc.login(dto); }

  @Get('me') @UseGuards(JwtGuard)
  me(@Req() req) { return this.svc.me(req.user.sub); }
}
