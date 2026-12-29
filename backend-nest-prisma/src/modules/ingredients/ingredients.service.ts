import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@app/database';
import { RedisService } from '@app/redis';
import { Prisma } from '@prisma/client';
import { FamilyService } from '../family/family.service';
import { ListsService } from '../lists/lists.service';
import { CreateIngredientDto } from './dto/create-ingredient.dto';
import { UpdateIngredientDto } from './dto/update-ingredient.dto';
import { UpdatePriceDto } from './dto/update-price.dto';

const INCLUDE_RELATIONS = {
  badges: { include: { badge: true }, orderBy: { badge: { sortOrder: 'asc' as const } } },
  taxonomies: { include: { taxonomy: true } },
  foods: { include: { food: true } },
  priceHistory: { orderBy: { recordedAt: 'desc' as const }, take: 10 },
};

@Injectable()
export class IngredientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly listsService: ListsService,
    private readonly familyService: FamilyService,
  ) {}

  async findAll(
    userId: string,
    query: { q?: string; general?: string; taxonomyId?: string; foodId?: string; includeScoped?: string; listId?: string; badgeId?: string },
  ) {
    if (query.listId) {
      await this.listsService.resolveListId(userId, query.listId);
    }

    const epoch = await this.redis.getUserCatalogVersion(userId);
    const keyPayload = Buffer.from(
      JSON.stringify([
        query.listId || '',
        query.general || '',
        query.taxonomyId || '',
        query.foodId || '',
        query.includeScoped || '',
        query.badgeId || '',
        query.q || '',
      ]),
    ).toString('base64url');
    const cacheKey = `cache:u:${userId}:v${epoch}:ing:${keyPayload}`;

    return this.redis.remember(cacheKey, 600, async () => {
      const where: any = {};
      if (query.listId) {
        where.listId = query.listId;
      } else {
        where.OR = [
          { userId, listId: null },
          { list: await this.familyService.getListAccessWhere(userId) },
        ];
      }

      if (!query.foodId && query.includeScoped !== 'true') {
        where.scopedFoodId = null;
      }
      if (query.q) {
        where.AND = [
          {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' } },
              { brand: { contains: query.q, mode: 'insensitive' } },
              { qualityNote: { contains: query.q, mode: 'insensitive' } },
              { additionalNote: { contains: query.q, mode: 'insensitive' } },
            ],
          },
        ];
      }
      if (query.general === 'true') {
        where.isGeneral = true;
        where.taxonomies = { none: {} };
      }
      if (query.taxonomyId) where.taxonomies = { some: { taxonomyId: query.taxonomyId } };
      if (query.foodId) where.foods = { some: { foodId: query.foodId } };
      if (query.badgeId === 'NONE') {
        where.badges = { none: {} };
      } else if (query.badgeId) {
        where.badges = { some: { badgeId: query.badgeId } };
      }

      return this.prisma.ingredient.findMany({
        where,
        include: INCLUDE_RELATIONS,
        orderBy: { updatedAt: 'desc' },
      });
    });
  }

  private async syncRelations(
    tx: any,
    ingredientId: string,
    ownerId: string,
    accessibleIds: string[],
    listWhere: Prisma.BajarListWhereInput,
    taxonomyIds?: string[],
    foodIds?: string[],
    badgeIds?: string[],
  ) {
    if (taxonomyIds !== undefined) {
      await tx.ingredientTaxonomy.deleteMany({ where: { ingredientId } });
      if (taxonomyIds.length) {
        const owned = await tx.bajarTaxonomy.findMany({
          where: { id: { in: taxonomyIds }, OR: [{ userId: ownerId, listId: null }, { list: listWhere }] },
          select: { id: true },
        });
        if (owned.length) {
          await tx.ingredientTaxonomy.createMany({
            data: owned.map((t: { id: string }) => ({ ingredientId, taxonomyId: t.id })),
          });
        }
      }
    }
    if (foodIds !== undefined) {
      await tx.foodIngredient.deleteMany({ where: { ingredientId } });
      if (foodIds.length) {
        const owned = await tx.food.findMany({
          where: { id: { in: foodIds }, OR: [{ userId: ownerId, listId: null }, { list: listWhere }] },
          select: { id: true },
        });
        if (owned.length) {
          await tx.foodIngredient.createMany({
            data: owned.map((f: { id: string }) => ({ ingredientId, foodId: f.id })),
          });
        }
      }
    }
    if (badgeIds !== undefined) {
      await tx.ingredientBadge.deleteMany({ where: { ingredientId } });
      const uniqueBadgeIds = Array.from(new Set(badgeIds)).filter(Boolean);
      if (uniqueBadgeIds.length) {
        const ownedBadges = await tx.itemBadge.findMany({
          where: { id: { in: uniqueBadgeIds }, userId: { in: accessibleIds } },
          select: { id: true },
        });
        if (ownedBadges.length) {
          await tx.ingredientBadge.createMany({
            data: ownedBadges.map((b: { id: string }) => ({ ingredientId, badgeId: b.id })),
            skipDuplicates: true,
          });
        }
      }
    }
  }

  async create(userId: string, dto: CreateIngredientDto) {
    const { taxonomyIds = [], foodIds = [], badgeIds = [], listId: requestedListId, ...data } = dto;
    const [{ listId, ownerId }, accessibleIds, listWhere] = await Promise.all([
      this.listsService.resolveListAccess(userId, requestedListId),
      this.familyService.getAccessibleUserIds(userId),
      this.familyService.getListAccessWhere(userId),
    ]);
    const resolvedGeneral = taxonomyIds.length > 0 ? false : (data.isGeneral ?? true);
    const created = await this.prisma.$transaction(async (tx) => {
      const ingredient = await tx.ingredient.create({
        data: { ...data, isGeneral: resolvedGeneral, userId: ownerId, listId },
      });
      await this.syncRelations(tx, ingredient.id, ownerId, accessibleIds, listWhere, taxonomyIds, foodIds, badgeIds);
      if (data.lastPrice != null) {
        await tx.ingredientPriceLog.create({
          data: { ingredientId: ingredient.id, price: data.lastPrice, unit: data.priceUnit || data.unit },
        });
      }
      return tx.ingredient.findUnique({ where: { id: ingredient.id }, include: INCLUDE_RELATIONS });
    });
    await this.invalidateAfterMutation(userId, ownerId);
    return created;
  }

  private invalidateAfterMutation(actorUserId: string, ownerUserId?: string | null) {
    return Promise.all([
      this.familyService.invalidateFamilyCatalogs(actorUserId, ownerUserId),
      this.redis.invalidateExploreFoods(),
      this.redis.invalidateExploreLists(),
    ]);
  }

  async update(userId: string, id: string, dto: UpdateIngredientDto) {
    const [accessibleIds, listWhere] = await Promise.all([
      this.familyService.getAccessibleUserIds(userId),
      this.familyService.getListAccessWhere(userId),
    ]);
    const existing = await this.prisma.ingredient.findFirst({
      where: { id, OR: [{ userId, listId: null }, { list: listWhere }] },
    });
    if (!existing) throw new NotFoundException('Ingredient not found');

    const { taxonomyIds, foodIds, badgeIds, ...data } = dto;
    const updateData: any = { ...data };
    if (taxonomyIds !== undefined && taxonomyIds.length > 0) {
      updateData.isGeneral = false;
    }
    if (existing.scopedFoodId && updateData.isGeneral === true) {
      updateData.scopedFoodId = null;
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.ingredient.update({ where: { id }, data: updateData });
      await this.syncRelations(
        tx,
        id,
        existing.userId || userId,
        accessibleIds,
        listWhere,
        taxonomyIds,
        foodIds,
        badgeIds,
      );
      return tx.ingredient.findUnique({ where: { id }, include: INCLUDE_RELATIONS });
    });
    await this.invalidateAfterMutation(userId, existing.userId);
    return updated;
  }

  async updatePrice(userId: string, id: string, dto: UpdatePriceDto) {
    const listWhere = await this.familyService.getListAccessWhere(userId);
    const existing = await this.prisma.ingredient.findFirst({
      where: { id, OR: [{ userId, listId: null }, { list: listWhere }] },
    });
    if (!existing) throw new NotFoundException('Ingredient not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.ingredient.update({
        where: { id },
        data: { lastPrice: dto.price, priceUnit: dto.unit ?? existing.priceUnit },
      });
      await tx.ingredientPriceLog.create({
        data: { ingredientId: id, price: dto.price, unit: dto.unit ?? existing.unit, marketNote: dto.marketNote },
      });
      return tx.ingredient.findUnique({ where: { id }, include: INCLUDE_RELATIONS });
    });
    await this.invalidateAfterMutation(userId, existing.userId);
    return updated;
  }

  async removePriceLog(userId: string, id: string, logId: string) {
    const listWhere = await this.familyService.getListAccessWhere(userId);
    const existingLog = await this.prisma.ingredientPriceLog.findFirst({
      where: {
        id: logId,
        ingredientId: id,
        ingredient: { OR: [{ userId, listId: null }, { list: listWhere }] },
      },
      include: { ingredient: { select: { userId: true, priceUnit: true } } },
    });
    if (!existingLog) throw new NotFoundException('Price history entry not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.ingredientPriceLog.delete({ where: { id: logId } });
      const latest = await tx.ingredientPriceLog.findFirst({
        where: { ingredientId: id },
        orderBy: { recordedAt: 'desc' },
      });
      await tx.ingredient.update({
        where: { id },
        data: {
          lastPrice: latest ? latest.price : null,
          priceUnit: latest ? latest.unit ?? existingLog.ingredient.priceUnit : null,
        },
      });
      return tx.ingredient.findUnique({ where: { id }, include: INCLUDE_RELATIONS });
    });
    await this.invalidateAfterMutation(userId, existingLog.ingredient.userId);
    return updated;
  }

  async remove(userId: string, id: string) {
    const listWhere = await this.familyService.getListAccessWhere(userId);
    const existing = await this.prisma.ingredient.findFirst({
      where: { id, OR: [{ userId, listId: null }, { list: listWhere }] },
    });
    if (!existing) throw new NotFoundException('Ingredient not found');
    await this.prisma.ingredient.delete({ where: { id } });
    await this.invalidateAfterMutation(userId, existing.userId);
    return { id, deleted: true };
  }
}
