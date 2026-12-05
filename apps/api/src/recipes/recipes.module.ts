import { Body, Controller, Delete, Get, Injectable, Module, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { RealtimeService } from '../realtime/realtime.service';
import { JwtGuard } from '../common/jwt.guard';
import { RecipeDto } from '../common/dto';
import { stockOf } from '../common/stock';
import { UnitName, convertOrRaw } from '../common/units';

@Injectable()
export class RecipesService {
  constructor(private prisma: PrismaService, private access: AccessService, private rt: RealtimeService) {}

  /** How much of a recipe the pantry already covers (matches by item id, falling back to name). */
  private async withCoverage(householdId: string, recipes: any[]) {
    const items = await this.prisma.item.findMany({ where: { householdId }, include: { inventory: true } });
    const byId = new Map(items.map((i) => [i.id, i])), byName = new Map(items.map((i) => [i.name.toLowerCase(), i]));
    return recipes.map((r) => {
      const lines = r.ingredients.map((g: any) => {
        const item = (g.itemId && byId.get(g.itemId)) || byName.get(g.name.toLowerCase());
        const have = item ? convertOrRaw(stockOf(item), item.defaultUnit as UnitName, g.unit) : 0;
        return { ...g, have: Math.round(have * 100) / 100, missing: Math.max(0, Math.round((g.qty - have) * 100) / 100), ratio: g.qty ? Math.min(1, have / g.qty) : 1 };
      });
      const coverage = lines.length ? Math.round((lines.reduce((a: number, l: any) => a + l.ratio, 0) / lines.length) * 100) : 0;
      return { ...r, ingredients: lines, coverage, canCook: lines.every((l: any) => l.missing === 0) };
    }).sort((a, b) => b.coverage - a.coverage);
  }

  async list(userId: string, householdId?: string) {
    const hid = await this.access.resolveHousehold(userId, householdId);
    const recipes = await this.prisma.recipe.findMany({ where: { householdId: hid }, include: { ingredients: true } });
    return this.withCoverage(hid, recipes);
  }
  async get(userId: string, id: string) {
    const r = await this.access.recipe(userId, id);
    return (await this.withCoverage(r.householdId, [r]))[0];
  }
  async create(userId: string, dto: RecipeDto) {
    await this.access.assertMember(userId, dto.householdId);
    const r = await this.prisma.recipe.create({
      data: { householdId: dto.householdId, title: dto.title, stepsMd: dto.stepsMd, ingredients: { create: dto.ingredients.map((i) => ({ ...i, unit: i.unit as any })) } },
      include: { ingredients: true } });
    this.rt.emit({ householdId: dto.householdId, type: 'recipes', by: userId });
    return r;
  }
  async update(userId: string, id: string, dto: RecipeDto) {
    const r = await this.access.recipe(userId, id);
    await this.prisma.$transaction([
      this.prisma.recipeIngredient.deleteMany({ where: { recipeId: id } }),
      this.prisma.recipe.update({ where: { id }, data: { title: dto.title, stepsMd: dto.stepsMd, ingredients: { create: dto.ingredients.map((i) => ({ ...i, unit: i.unit as any })) } } }),
    ]);
    this.rt.emit({ householdId: r.householdId, type: 'recipes', by: userId });
    return this.get(userId, id);
  }
  async remove(userId: string, id: string) {
    const r = await this.access.recipe(userId, id);
    await this.prisma.recipe.delete({ where: { id } });
    this.rt.emit({ householdId: r.householdId, type: 'recipes', by: userId });
    return { deleted: true };
  }
}

@ApiTags('recipes') @ApiBearerAuth()
@Controller('recipes') @UseGuards(JwtGuard)
export class RecipesController {
  constructor(private svc: RecipesService) {}
  @Get() list(@Req() req, @Query('householdId') h?: string) { return this.svc.list(req.user.sub, h); }
  @Get(':id') get(@Req() req, @Param('id') id: string) { return this.svc.get(req.user.sub, id); }
  @Post() create(@Req() req, @Body() dto: RecipeDto) { return this.svc.create(req.user.sub, dto); }
  @Put(':id') update(@Req() req, @Param('id') id: string, @Body() dto: RecipeDto) { return this.svc.update(req.user.sub, id, dto); }
  @Delete(':id') remove(@Req() req, @Param('id') id: string) { return this.svc.remove(req.user.sub, id); }
}

@Module({ controllers: [RecipesController], providers: [RecipesService] })
export class RecipesModule {}
