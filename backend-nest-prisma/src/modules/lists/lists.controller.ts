import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AuthUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreateListDto } from './dto/create-list.dto';
import { UpdateListDto } from './dto/update-list.dto';
import { ListsService } from './lists.service';

@UseGuards(JwtAuthGuard)
@Controller('lists')
export class ListsController {
  constructor(private readonly listsService: ListsService) {}

  @Get()
  findMine(@CurrentUser() user: AuthUser) {
    return this.listsService.findMine(user.id);
  }

  @Get('explore')
  findExplore(@CurrentUser() user: AuthUser, @Query('q') q?: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    const parsedPage = page ? Math.max(1, parseInt(page, 10) || 1) : 1;
    const parsedLimit = limit ? Math.min(50, Math.max(1, parseInt(limit, 10) || 12)) : 12;
    return this.listsService.findExplore(user.id, q, parsedPage, parsedLimit);
  }

  @Post('explore/:id/save')
  saveExplore(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.listsService.savePublicToUser(user.id, id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateListDto) {
    return this.listsService.create(user.id, dto);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateListDto) {
    return this.listsService.update(user.id, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.listsService.remove(user.id, id);
  }
}

