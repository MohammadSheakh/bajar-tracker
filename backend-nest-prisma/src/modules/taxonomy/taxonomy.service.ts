import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@app/database';
import { TaxonomyType } from '@prisma/client';
import { ListsService } from '../lists/lists.service';
import { CreateTaxonomyDto } from './dto/create-taxonomy.dto';
import { UpdateTaxonomyDto } from './dto/update-taxonomy.dto';

@Injectable()
export class TaxonomyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly listsService: ListsService,
  ) {}

  findAll(userId: string, type?: TaxonomyType, listId?: string) {
    return this.prisma.bajarTaxonomy.findMany({
      where: {
        userId,
        ...(type ? { type } : {}),
        ...(listId ? { listId } : {}),
      },
      orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async create(userId: string, dto: CreateTaxonomyDto) {
    const listId = await this.listsService.resolveListId(userId, dto.listId);
    const slug = (dto.slug || dto.name).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return this.prisma.bajarTaxonomy.create({
      data: {
        userId,
        listId,
        type: dto.type,
        name: dto.name.trim(),
        slug: slug || `item-${Date.now()}`,
        sortOrder: dto.sortOrder ?? 0,
        isGeneral: dto.isGeneral ?? false,
      },
    });
  }

  async update(userId: string, id: string, dto: UpdateTaxonomyDto) {
    const existing = await this.prisma.bajarTaxonomy.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Taxonomy not found');
    return this.prisma.bajarTaxonomy.update({
      where: { id },
      data: {
        type: dto.type,
        name: dto.name?.trim(),
        sortOrder: dto.sortOrder,
        isGeneral: dto.isGeneral,
      },
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.bajarTaxonomy.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Taxonomy not found');
    await this.prisma.bajarTaxonomy.delete({ where: { id } });
    return { id, deleted: true };
  }
}
