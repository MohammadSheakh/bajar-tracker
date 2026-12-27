import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AuthUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { IngredientsService } from './ingredients.service';
import { CreateIngredientDto } from './dto/create-ingredient.dto';
import { UpdateIngredientDto } from './dto/update-ingredient.dto';
import { UpdatePriceDto } from './dto/update-price.dto';

@UseGuards(JwtAuthGuard)
@Controller('ingredients')
export class IngredientsController {
  constructor(private readonly ingredientsService: IngredientsService) {}

  @Get()
  findAll(
    @CurrentUser() user: AuthUser,
    @Query() query: { q?: string; general?: string; taxonomyId?: string; foodId?: string; includeScoped?: string; listId?: string; badgeId?: string },
  ) {
    return this.ingredientsService.findAll(user.id, query);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateIngredientDto) {
    return this.ingredientsService.create(user.id, dto);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateIngredientDto) {
    return this.ingredientsService.update(user.id, id, dto);
  }

  @Patch(':id/price')
  updatePrice(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdatePriceDto) {
    return this.ingredientsService.updatePrice(user.id, id, dto);
  }

  @Delete(':id/price-history/:logId')
  removePriceLog(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('logId') logId: string) {
    return this.ingredientsService.removePriceLog(user.id, id, logId);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.ingredientsService.remove(user.id, id);
  }
}
