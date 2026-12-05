import { Body, Controller, Delete, Get, Header, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { InventoryService } from './inventory.service';
import { JwtGuard } from '../common/jwt.guard';
import { AddLotDto, ConsumeDto, ConsumeItemDto, CreateItemDto, UpdateItemDto, WasteDto } from '../common/dto';

@ApiTags('inventory') @ApiBearerAuth()
@Controller('inventory') @UseGuards(JwtGuard)
export class InventoryController {
  constructor(private svc: InventoryService) {}

  @Get('items') items(@Req() req, @Query('householdId') h?: string) { return this.svc.listItems(req.user.sub, h); }
  @Post('items') createItem(@Req() req, @Body() dto: CreateItemDto) { return this.svc.createItem(req.user.sub, dto); }
  @Patch('items/:id') updateItem(@Req() req, @Param('id') id: string, @Body() dto: UpdateItemDto) { return this.svc.updateItem(req.user.sub, id, dto); }
  @Delete('items/:id') deleteItem(@Req() req, @Param('id') id: string) { return this.svc.deleteItem(req.user.sub, id); }

  @Post('lots') addLot(@Req() req, @Body() dto: AddLotDto) { return this.svc.addLot(req.user.sub, dto); }
  @Delete('lots/:id') deleteLot(@Req() req, @Param('id') id: string) { return this.svc.deleteLot(req.user.sub, id); }

  @Post('consume') consume(@Req() req, @Body() dto: ConsumeDto) { return this.svc.consume(req.user.sub, dto); }
  @Post('consume-item') consumeItem(@Req() req, @Body() dto: ConsumeItemDto) { return this.svc.consumeItem(req.user.sub, dto); }
  @Post('waste') waste(@Req() req, @Body() dto: WasteDto) { return this.svc.waste(req.user.sub, dto.lotId); }

  @Get('overview') overview(@Req() req, @Query('householdId') h?: string) { return this.svc.overview(req.user.sub, h); }
  @Get('barcode/:code') barcode(@Req() req, @Param('code') code: string, @Query('householdId') h?: string) { return this.svc.barcode(req.user.sub, code, h); }
  @Get('export.csv') @Header('Content-Type', 'text/csv') @Header('Content-Disposition', 'attachment; filename="pantry.csv"')
  csv(@Req() req, @Query('householdId') h?: string) { return this.svc.exportCsv(req.user.sub, h); }
}
