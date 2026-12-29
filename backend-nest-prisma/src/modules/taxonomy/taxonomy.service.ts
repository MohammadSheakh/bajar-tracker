import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@app/database';
import { RedisService } from '@app/redis';
import { TaxonomyType } from '@prisma/client';
import { FamilyService } from '../family/family.service';
import { ListsService } from '../lists/lists.service';
import { CreateTaxonomyDto } from './dto/create-taxonomy.dto';
import { UpdateTaxonomyDto } from './dto/update-taxonomy.dto';

@Injectable()
export class TaxonomyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly listsService: ListsService,
    private readonly familyService: FamilyService,
  ) {}

  async findAll(userId: string, type?: TaxonomyType, listId?: string) {
    if (listId) {
      await this.listsService.resolveListId(userId, listId);
    }
    const epoch = await this.redis.getUserCatalogVersion(userId);
    const key = `cache:u:${userId}:v${epoch}:tax:${type || 'all'}:${listId || 'all'}`;
    return this.redis.remember(key, 600, async () => {
      const listWhere = listId ? { listId } : { OR: [{ userId, listId: null }, { list: await this.familyService.getListAccessWhere(userId) }] };
      return this.prisma.bajarTaxonomy.findMany({
        where: {
          ...listWhere,
          ...(type ? { type } : {}),
        },
        orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
      });
    });
  }

  async create(userId: string, dto: CreateTaxonomyDto) {
    const { listId, ownerId } = await this.listsService.resolveListAccess(userId, dto.listId);
    const slug = (dto.slug || dto.name).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const created = await this.prisma.bajarTaxonomy.create({
      data: {
        userId: ownerId,
        listId,
        type: dto.type,
        name: dto.name.trim(),
        slug: slug || `item-${Date.now()}`,
        sortOrder: dto.sortOrder ?? 0,
        isGeneral: dto.isGeneral ?? false,
      },
    });
    await Promise.all([
      this.familyService.invalidateFamilyCatalogs(userId, ownerId),
      this.redis.invalidateExploreLists(),
    ]);
    return created;
  }

  async update(userId: string, id: string, dto: UpdateTaxonomyDto) {
    const listWhere = await this.familyService.getListAccessWhere(userId);
    const existing = await this.prisma.bajarTaxonomy.findFirst({
      where: { id, OR: [{ userId, listId: null }, { list: listWhere }] },
    });
    if (!existing) throw new NotFoundException('Taxonomy not found');
    const updated = await this.prisma.bajarTaxonomy.update({
      where: { id },
      data: {
        type: dto.type,
        name: dto.name?.trim(),
        sortOrder: dto.sortOrder,
        isGeneral: dto.isGeneral,
      },
    });
    await Promise.all([
      this.familyService.invalidateFamilyCatalogs(userId, existing.userId),
      this.redis.invalidateExploreLists(),
    ]);
    return updated;
  }

  async remove(userId: string, id: string) {
    const listWhere = await this.familyService.getListAccessWhere(userId);
    const existing = await this.prisma.bajarTaxonomy.findFirst({
      where: { id, OR: [{ userId, listId: null }, { list: listWhere }] },
    });
    if (!existing) throw new NotFoundException('Taxonomy not found');
    if (existing.isGeneral) {
      throw new BadRequestException('Default General group cannot be deleted');
    }
    await this.prisma.bajarTaxonomy.delete({ where: { id } });
    await Promise.all([
      this.familyService.invalidateFamilyCatalogs(userId, existing.userId),
      this.redis.invalidateExploreLists(),
    ]);
    return { id, deleted: true };
  }
}
