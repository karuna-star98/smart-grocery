import { Module } from '@nestjs/common';
import { SuggestService } from './suggest.service';

@Module({ providers: [SuggestService], exports: [SuggestService] })
export class SuggestModule {}
