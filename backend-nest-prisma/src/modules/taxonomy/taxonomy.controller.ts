import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { TaxonomyType } from '@prisma/client';
import { AuthUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { TaxonomyService } from './taxonomy.service';
import { CreateTaxonomyDto } from './dto/create-taxonomy.dto';
import { UpdateTaxonomyDto } from './dto/update-taxonomy.dto';

@UseGuards(JwtAuthGuard)
@Controller('taxonomy')
export class TaxonomyController {
  constructor(private readonly taxonomyService: TaxonomyService) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser, @Query('type') type?: TaxonomyType, @Query('listId') listId?: string) {
    return this.taxonomyService.findAll(user.id, type, listId);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateTaxonomyDto) {
    return this.taxonomyService.create(user.id, dto);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateTaxonomyDto) {
    return this.taxonomyService.update(user.id, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.taxonomyService.remove(user.id, id);
  }
}
