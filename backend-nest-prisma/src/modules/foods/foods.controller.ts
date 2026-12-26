import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AuthUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { FoodsService } from './foods.service';
import { CreateFoodDto } from './dto/create-food.dto';
import { RateFoodDto } from './dto/rate-food.dto';
import { UpdateFoodDto } from './dto/update-food.dto';

@Controller('foods')
export class FoodsController {
  constructor(private readonly foodsService: FoodsService) {}

  @Get('shared/:token')
  findShared(@Param('token') token: string) {
    return this.foodsService.findShared(token);
  }

  @UseGuards(JwtAuthGuard)
  @Post('shared/:token/save')
  saveShared(@CurrentUser() user: AuthUser, @Param('token') token: string) {
    return this.foodsService.saveSharedToUser(user.id, token);
  }

  @UseGuards(JwtAuthGuard)
  @Get('youtube-suggest')
  suggestYoutube(@Query('q') q?: string) {
    return this.foodsService.suggestYoutubeRecipes(q || '');
  }

  @UseGuards(JwtAuthGuard)
  @Get('explore')
  findExplore(
    @CurrentUser() user: AuthUser,
    @Query('category') category?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedPage = page ? Math.max(1, parseInt(page, 10) || 1) : 1;
    const parsedLimit = limit ? Math.min(50, Math.max(1, parseInt(limit, 10) || 12)) : 12;
    return this.foodsService.findExplore(user.id, category, q, parsedPage, parsedLimit);
  }

  @UseGuards(JwtAuthGuard)
  @Post('explore/:id/rate')
  rateExplore(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: RateFoodDto) {
    return this.foodsService.ratePublicFood(user.id, id, dto.rating);
  }

  @UseGuards(JwtAuthGuard)
  @Post('explore/:id/save')
  saveExplore(@CurrentUser() user: AuthUser, @Param('id') id: string, @Query('listId') listId?: string) {
    return this.foodsService.savePublicToUser(user.id, id, listId);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  findAll(@CurrentUser() user: AuthUser, @Query('taxonomyId') taxonomyId?: string, @Query('listId') listId?: string) {
    return this.foodsService.findAll(user.id, taxonomyId, listId);
  }

  @UseGuards(JwtAuthGuard)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateFoodDto) {
    return this.foodsService.create(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateFoodDto) {
    return this.foodsService.update(user.id, id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/share')
  share(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.foodsService.share(user.id, id);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id/share')
  unshare(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.foodsService.unshare(user.id, id);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.foodsService.remove(user.id, id);
  }
}
