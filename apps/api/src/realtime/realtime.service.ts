import { Controller, Global, Injectable, MessageEvent, Module, Query, Sse, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Observable, Subject, filter, interval, map, merge } from 'rxjs';
import { AccessService } from '../common/access.service';

export interface RtEvent { householdId: string; type: 'list' | 'inventory' | 'notification' | 'recipes'; by?: string }

/** In-process pub/sub that fans household changes out to every connected family member over SSE. */
@Injectable()
export class RealtimeService {
  private bus = new Subject<RtEvent>();
  emit(e: RtEvent) { this.bus.next(e); }
  stream(householdId: string) { return this.bus.pipe(filter((e) => e.householdId === householdId)); }
}

@Controller('realtime')
export class RealtimeController {
  constructor(private rt: RealtimeService, private jwt: JwtService, private access: AccessService) {}

  // EventSource cannot set headers, so the JWT travels as a query parameter for this one endpoint.
  @Sse('stream')
  async stream(@Query('token') token: string, @Query('householdId') householdId: string): Promise<Observable<MessageEvent>> {
    let sub: string;
    try { sub = (await this.jwt.verifyAsync(token)).sub; } catch { throw new UnauthorizedException(); }
    await this.access.assertMember(sub, householdId);
    const events = this.rt.stream(householdId).pipe(map((e) => ({ data: e }) as MessageEvent));
    const heartbeat = interval(25_000).pipe(map(() => ({ data: { type: 'ping' } }) as MessageEvent));
    return merge(events, heartbeat);
  }
}

@Global()
@Module({ controllers: [RealtimeController], providers: [RealtimeService], exports: [RealtimeService] })
export class RealtimeModule {}
