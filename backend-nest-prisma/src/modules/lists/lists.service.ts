import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@app/database';
import { CreateListDto } from './dto/create-list.dto';
import { UpdateListDto } from './dto/update-list.dto';

@Injectable()
export class ListsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Ensure every user always has an initial General List. */
  async ensureDefaultList(userId: string) {
    const existing = await this.prisma.bajarList.findFirst({
      where: { userId, isDefault: true },
    });
    if (existing) return existing;

    return this.prisma.bajarList.create({
      data: {
        userId,
        name: 'General List',
        isDefault: true,
        isPublic: false,
      },
    });
  }

  /** Verify ownership of an explicit listId or fall back to the user's default list. */
  async resolveListId(userId: string, listId?: string): Promise<string> {
    if (listId) {
      const found = await this.prisma.bajarList.findFirst({
        where: { id: listId, userId },
        select: { id: true },
      });
      if (!found) throw new NotFoundException('List not found');
      return found.id;
    }
    const def = await this.ensureDefaultList(userId);
    return def.id;
  }

  async findMine(userId: string) {
    await this.ensureDefaultList(userId);
    const lists = await this.prisma.bajarList.findMany({
      where: { userId },
      include: {
        _count: {
          select: {
            foods: true,
            taxonomies: true,
          },
        },
        ingredients: {
          where: { scopedFoodId: null },
          select: { id: true },
        },
      },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });

    return lists.map(({ ingredients, _count, ...rest }) => ({
      ...rest,
      itemCount: ingredients.length,
      foodCount: _count.foods,
      groupCount: _count.taxonomies,
    }));
  }

  async create(userId: string, dto: CreateListDto) {
    await this.ensureDefaultList(userId);
    const created = await this.prisma.bajarList.create({
      data: {
        userId,
        name: dto.name.trim(),
        description: dto.description?.trim() || undefined,
        isDefault: false,
        isPublic: dto.isPublic ?? false,
      },
    });
    return {
      ...created,
      itemCount: 0,
      foodCount: 0,
      groupCount: 0,
    };
  }

  async update(userId: string, id: string, dto: UpdateListDto) {
    const existing = await this.prisma.bajarList.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('List not found');
    const updated = await this.prisma.bajarList.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        description: dto.description !== undefined ? dto.description.trim() || null : undefined,
        isPublic: dto.isPublic,
      },
      include: {
        _count: { select: { foods: true, taxonomies: true } },
        ingredients: { where: { scopedFoodId: null }, select: { id: true } },
      },
    });
    const { ingredients, _count, ...rest } = updated;
    return {
      ...rest,
      itemCount: ingredients.length,
      foodCount: _count.foods,
      groupCount: _count.taxonomies,
    };
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.bajarList.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('List not found');
    if (existing.isDefault) {
      throw new BadRequestException('Your default General List cannot be deleted');
    }
    await this.prisma.bajarList.delete({ where: { id } });
    return { id, deleted: true };
  }

  async findExplore(currentUserId: string, q?: string, page = 1, limit = 12) {
    const [lists, savedLists] = await Promise.all([
      this.prisma.bajarList.findMany({
        where: { isPublic: true },
        include: {
          user: { select: { id: true, name: true } },
          taxonomies: { orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] },
          ingredients: {
            where: { scopedFoodId: null },
            include: { taxonomies: { select: { taxonomyId: true } } },
            orderBy: { updatedAt: 'desc' },
          },
          _count: { select: { foods: true } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.bajarList.findMany({
        where: { userId: currentUserId, sourceListId: { not: null } },
        select: { sourceListId: true },
      }),
    ]);

    const savedSourceIds = new Set(savedLists.map((l) => l.sourceListId).filter(Boolean));
    const searchFilter = q?.trim().toLowerCase();

    const formatted = lists
      .map((list) => ({
        id: list.id,
        name: list.name,
        description: list.description,
        ownerName: list.user?.name || 'Someone',
        isOwner: list.userId === currentUserId,
        isSaved: savedSourceIds.has(list.id),
        groupCount: list.taxonomies.length,
        foodCount: list._count.foods,
        groups: list.taxonomies.map((t) => ({ id: t.id, name: t.name, type: t.type })),
        items: list.ingredients.map((ing) => ({
          id: ing.id,
          name: ing.name,
          brand: ing.brand,
          qualityNote: ing.qualityNote,
          defaultQty: ing.defaultQty,
          unit: ing.unit,
          lastPrice: ing.lastPrice,
          minPrice: ing.minPrice,
          maxPrice: ing.maxPrice,
          priceUnit: ing.priceUnit,
          isGeneral: ing.isGeneral,
          taxonomyIds: ing.taxonomies.map((t) => t.taxonomyId),
        })),
        updatedAt: list.updatedAt,
      }))
      .filter((list) => {
        if (!searchFilter) return true;
        return (
          list.name.toLowerCase().includes(searchFilter) ||
          list.description?.toLowerCase().includes(searchFilter) ||
          list.ownerName.toLowerCase().includes(searchFilter) ||
          list.items.some((i) => i.name.toLowerCase().includes(searchFilter))
        );
      });

    const total = formatted.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * limit;

    return {
      items: formatted.slice(start, start + limit),
      total,
      page: safePage,
      limit,
      totalPages,
    };
  }

  /** Clone a public list, its groups, and its items into a new private list for the user. */
  async savePublicToUser(userId: string, listId: string) {
    const source = await this.prisma.bajarList.findFirst({
      where: { id: listId, isPublic: true },
      include: {
        taxonomies: true,
        ingredients: {
          where: { scopedFoodId: null },
          include: { taxonomies: true },
        },
        foods: {
          include: {
            ingredients: { include: { ingredient: true } },
          },
        },
      },
    });
    if (!source) throw new NotFoundException('Published list not found');
    if (source.userId === userId) {
      throw new ForbiddenException('You cannot save your own list');
    }

    const alreadySaved = await this.prisma.bajarList.findFirst({
      where: { userId, sourceListId: source.id },
      select: { id: true },
    });
    if (alreadySaved) {
      throw new ConflictException('You have already saved this list');
    }

    await this.ensureDefaultList(userId);

    const createdList = await this.prisma.$transaction(async (tx) => {
      const list = await tx.bajarList.create({
        data: {
          userId,
          sourceListId: source.id,
          name: source.name,
          description: source.description,
          isDefault: false,
          isPublic: false,
        },
      });

      const taxMap = new Map<string, string>();
      for (const t of source.taxonomies) {
        const createdTax = await tx.bajarTaxonomy.create({
          data: {
            userId,
            listId: list.id,
            type: t.type,
            name: t.name,
            slug: t.slug,
            sortOrder: t.sortOrder,
            isGeneral: t.isGeneral,
          },
        });
        taxMap.set(t.id, createdTax.id);
      }

      const ingMap = new Map<string, string>();
      for (const ing of source.ingredients) {
        const createdIng = await tx.ingredient.create({
          data: {
            userId,
            listId: list.id,
            name: ing.name,
            brand: ing.brand,
            qualityNote: ing.qualityNote,
            defaultQty: ing.defaultQty,
            unit: ing.unit,
            lastPrice: ing.lastPrice,
            minPrice: ing.minPrice,
            maxPrice: ing.maxPrice,
            priceUnit: ing.priceUnit,
            currency: ing.currency,
            isGeneral: ing.isGeneral,
          },
        });
        ingMap.set(ing.id, createdIng.id);

        if (ing.lastPrice != null) {
          await tx.ingredientPriceLog.create({
            data: {
              ingredientId: createdIng.id,
              price: ing.lastPrice,
              unit: ing.priceUnit || ing.unit,
            },
          });
        }

        const mappedTaxIds = ing.taxonomies
          .map((link) => taxMap.get(link.taxonomyId))
          .filter((id): id is string => Boolean(id));
        if (mappedTaxIds.length) {
          await tx.ingredientTaxonomy.createMany({
            data: mappedTaxIds.map((taxonomyId) => ({ ingredientId: createdIng.id, taxonomyId })),
            skipDuplicates: true,
          });
        }
      }

      for (const f of source.foods) {
        const createdFood = await tx.food.create({
          data: {
            userId,
            listId: list.id,
            name: f.name,
            notes: f.notes,
            youtubeUrls: f.youtubeUrls || [],
            taxonomyId: f.taxonomyId ? taxMap.get(f.taxonomyId) || null : null,
            exploreCategory: f.exploreCategory,
            isPublic: false,
            isShared: false,
          },
        });

        for (const link of f.ingredients) {
          let targetIngId = ingMap.get(link.ingredientId);
          if (!targetIngId) {
            const srcIng = link.ingredient;
            const clonedScoped = await tx.ingredient.create({
              data: {
                userId,
                listId: list.id,
                scopedFoodId: createdFood.id,
                name: srcIng.name,
                brand: srcIng.brand,
                qualityNote: srcIng.qualityNote,
                defaultQty: srcIng.defaultQty,
                unit: srcIng.unit,
                lastPrice: srcIng.lastPrice,
                minPrice: srcIng.minPrice,
                maxPrice: srcIng.maxPrice,
                priceUnit: srcIng.priceUnit,
                currency: srcIng.currency,
                isGeneral: false,
              },
            });
            targetIngId = clonedScoped.id;
          }
          await tx.foodIngredient.create({
            data: { foodId: createdFood.id, ingredientId: targetIngId },
          });
        }
      }

      return tx.bajarList.findUnique({
        where: { id: list.id },
        include: {
          _count: { select: { foods: true, taxonomies: true } },
          ingredients: { where: { scopedFoodId: null }, select: { id: true } },
        },
      });
    });

    if (!createdList) return null;
    const { ingredients, _count, ...rest } = createdList;
    return {
      ...rest,
      itemCount: ingredients.length,
      foodCount: _count.foods,
      groupCount: _count.taxonomies,
    };
  }
}

