import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ListService } from './list.service';
import { JwtGuard } from '../common/jwt.guard';
import { AddEntryDto, ApplySuggestionsDto, CheckDto, CompleteShoppingDto, UpdateEntryDto } from '../common/dto';

@ApiTags('list') @ApiBearerAuth()
@Controller('list') @UseGuards(JwtGuard)
export class ListController {
  constructor(private svc: ListService) {}

  @Get('current') current(@Req() req, @Query('householdId') h?: string) { return this.svc.current(req.user.sub, h); }
  @Get('suggestions') suggestions(@Req() req, @Query('householdId') h?: string) { return this.svc.suggestions(req.user.sub, h); }

  @Post(':listId/add') add(@Req() req, @Param('listId') id: string, @Body() dto: AddEntryDto) { return this.svc.add(req.user.sub, id, dto); }
  @Patch('entry/:id/check') toggle(@Req() req, @Param('id') id: string, @Body() dto: CheckDto) { return this.svc.check(req.user.sub, id, dto.checked); }
  @Patch('entry/:id') update(@Req() req, @Param('id') id: string, @Body() dto: UpdateEntryDto) { return this.svc.update(req.user.sub, id, dto); }
  @Delete('entry/:id') remove(@Req() req, @Param('id') id: string) { return this.svc.remove(req.user.sub, id); }

  @Post(':listId/suggest/apply') apply(@Req() req, @Param('listId') id: string, @Body() dto: ApplySuggestionsDto) { return this.svc.applySuggestions(req.user.sub, id, dto); }
  @Post(':listId/recipe/:recipeId') recipe(@Req() req, @Param('listId') id: string, @Param('recipeId') rid: string) { return this.svc.addRecipe(req.user.sub, id, rid); }
  @Post(':listId/clear-checked') clear(@Req() req, @Param('listId') id: string) { return this.svc.clearChecked(req.user.sub, id); }
  @Post(':listId/complete') complete(@Req() req, @Param('listId') id: string, @Body() dto: CompleteShoppingDto) { return this.svc.complete(req.user.sub, id, dto); }
}
