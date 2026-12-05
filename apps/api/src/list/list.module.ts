import { Module } from '@nestjs/common';
import { ListController } from './list.controller';
import { ListService } from './list.service';
import { InventoryModule } from '../inventory/inventory.module';
import { SuggestModule } from '../suggest/suggest.module';

@Module({ imports: [InventoryModule, SuggestModule], controllers: [ListController], providers: [ListService] })
export class ListModule {}
