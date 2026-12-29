import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@app/database';
import { RedisService } from '@app/redis';
import { CreateListDto } from './dto/create-list.dto';
import { UpdateListDto } from './dto/update-list.dto';
import { ImportToListDto } from './dto/import-to-list.dto';
import { FamilyService } from '../family/family.service';
import { ListFamilyShareScope, Prisma } from '@prisma/client';

@Injectable()
export class ListsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly familyService: FamilyService,
  ) {}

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
        familyShareScope: ListFamilyShareScope.NONE,
      },
    });
  }

  /** Verify ownership or accepted family access for an explicit listId, or fall back to user's default list. */
  async resolveListAccess(userId: string, listId?: string): Promise<{ listId: string; ownerId: string }> {
    if (listId) {
      const accessWhere = await this.familyService.getListAccessWhere(userId);
      const found = await this.prisma.bajarList.findFirst({
        where: { id: listId, AND: [accessWhere] },
        select: { id: true, userId: true },
      });
      if (!found) throw new NotFoundException('List not found');
      return { listId: found.id, ownerId: found.userId };
    }
    const def = await this.ensureDefaultList(userId);
    return { listId: def.id, ownerId: def.userId };
  }

  private formatListResponse(
    list: {
      id: string;
      name: string;
      description: string | null;
      isDefault: boolean;
      isPublic: boolean;
      familyShareScope: ListFamilyShareScope;
      createdAt: Date;
      updatedAt: Date;
      user?: { id?: string; name: string | null; email: string | null } | null;
      familyShares?: Array<{ userId: string }>;
      _count: { foods: number; taxonomies: number };
      ingredients: Array<{ id: string }>;
      userId: string;
    },
    viewerUserId: string,
  ) {
    const { ingredients, _count, user, familyShares, ...rest } = list;
    const isOwner = rest.userId === viewerUserId;
    return {
      ...rest,
      isOwner,
      ownerName: user?.name || null,
      ownerEmail: user?.email || null,
      sharedMemberIds: isOwner ? (familyShares || []).map((s) => s.userId) : [],
      itemCount: ingredients.length,
      foodCount: _count.foods,
      groupCount: _count.taxonomies,
    };
  }

  private async syncListFamilySharesTx(
    tx: Prisma.TransactionClient,
    ownerId: string,
    listId: string,
    scope: ListFamilyShareScope,
    requestedMemberIds?: string[],
  ) {
    await tx.listFamilyShare.deleteMany({ where: { listId } });
    if (scope !== ListFamilyShareScope.SELECTED || !requestedMemberIds?.length) return;

    const partnerIds = new Set(await this.familyService.getAcceptedPartnerIds(ownerId));
    const validIds = Array.from(new Set(requestedMemberIds)).filter((id) => partnerIds.has(id));
    if (validIds.length) {
      await tx.listFamilyShare.createMany({
        data: validIds.map((uid) => ({ listId, userId: uid })),
        skipDuplicates: true,
      });
    }
  }

  /** Verify ownership or family access of an explicit listId or fall back to the user's default list. */
  async resolveListId(userId: string, listId?: string): Promise<string> {
    const { listId: resolvedId } = await this.resolveListAccess(userId, listId);
    return resolvedId;
  }

  async findMine(userId: string) {
    const epoch = await this.redis.getUserCatalogVersion(userId);
    return this.redis.remember(`cache:u:${userId}:v${epoch}:lists`, 600, async () => {
      await this.ensureDefaultList(userId);
      const accessWhere = await this.familyService.getListAccessWhere(userId);
      const lists = await this.prisma.bajarList.findMany({
        where: accessWhere,
        include: {
          user: { select: { id: true, name: true, email: true } },
          familyShares: { select: { userId: true } },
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

      return lists
        .map((l) => this.formatListResponse(l, userId))
        .sort((a, b) => {
          if (a.isOwner !== b.isOwner) return a.isOwner ? -1 : 1;
          if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
          return 0;
        });
    });
  }

  async create(userId: string, dto: CreateListDto) {
    await this.ensureDefaultList(userId);
    const hasImports = Boolean(
      dto.importGroupIds?.length || dto.importFoodIds?.length || dto.importIngredientIds?.length,
    );

    const result = await this.prisma.$transaction(async (tx) => {
      const scope = dto.familyShareScope ?? ListFamilyShareScope.NONE;
      const list = await tx.bajarList.create({
        data: {
          userId,
          name: dto.name.trim(),
          description: dto.description?.trim() || undefined,
          isDefault: false,
          isPublic: dto.isPublic ?? false,
          familyShareScope: scope,
        },
      });

      if (scope === ListFamilyShareScope.SELECTED && dto.sharedMemberIds?.length) {
        await this.syncListFamilySharesTx(tx, userId, list.id, scope, dto.sharedMemberIds);
      }

      const accessWhere = await this.familyService.getListAccessWhere(userId);
      const imported = hasImports
        ? await this.importIntoListTx(tx, userId, accessWhere, list.id, {
            groupIds: dto.importGroupIds,
            foodIds: dto.importFoodIds,
            ingredientIds: dto.importIngredientIds,
          })
        : { groups: 0, foods: 0, items: 0 };

      const hydrated = await tx.bajarList.findUniqueOrThrow({
        where: { id: list.id },
        include: {
          user: { select: { name: true, email: true } },
          familyShares: { select: { userId: true } },
          _count: { select: { foods: true, taxonomies: true } },
          ingredients: { where: { scopedFoodId: null }, select: { id: true } },
        },
      });

      return {
        ...this.formatListResponse(hydrated, userId),
        imported,
      };
    });

    await this.familyService.invalidateFamilyCatalogs(userId);
    if (dto.isPublic) {
      await this.redis.invalidateExploreLists();
    }
    return result;
  }

  /** Return all accessible lists (own + family) with groups, foods, and standalone items for cross-list import. */
  async getImportLibrary(userId: string, excludeListId?: string) {
    const epoch = await this.redis.getUserCatalogVersion(userId);
    const allLists = await this.redis.remember(`cache:u:${userId}:v${epoch}:library`, 600, async () => {
      await this.ensureDefaultList(userId);
      const accessWhere = await this.familyService.getListAccessWhere(userId);
      const lists = await this.prisma.bajarList.findMany({
        where: accessWhere,
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
        include: {
          user: { select: { name: true } },
          taxonomies: {
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            include: { _count: { select: { ingredients: true } } },
          },
          foods: {
            orderBy: { createdAt: 'desc' },
            include: {
              _count: { select: { ingredients: true } },
              taxonomy: { select: { id: true, name: true } },
            },
          },
          ingredients: {
            where: { scopedFoodId: null },
            orderBy: { updatedAt: 'desc' },
            include: {
              taxonomies: { include: { taxonomy: { select: { id: true, name: true, type: true } } } },
              foods: { include: { food: { select: { id: true, name: true } } } },
            },
          },
        },
      });

      return lists.map((l) => ({
        id: l.id,
        name: l.userId === userId || !l.user?.name ? l.name : `${l.name} (${l.user.name})`,
        isDefault: l.isDefault,
        groups: l.taxonomies.map((t) => ({
          id: t.id,
          type: t.type,
          name: t.name,
          slug: t.slug,
          isGeneral: t.isGeneral,
          itemCount: t._count.ingredients,
        })),
        foods: l.foods.map((f) => ({
          id: f.id,
          name: f.name,
          notes: f.notes,
          exploreCategory: f.exploreCategory,
          taxonomyName: f.taxonomy?.name || null,
          itemCount: f._count.ingredients,
        })),
        items: l.ingredients.map((i) => ({
          id: i.id,
          name: i.name,
          brand: i.brand,
          qualityNote: i.qualityNote,
          defaultQty: i.defaultQty != null ? Number(i.defaultQty) : null,
          unit: i.unit,
          lastPrice: i.lastPrice != null ? Number(i.lastPrice) : null,
          priceUnit: i.priceUnit,
          currency: i.currency,
          isGeneral: i.isGeneral,
          groupNames: i.taxonomies.map((t) => t.taxonomy.name),
          foodNames: i.foods.map((f) => f.food.name),
        })),
      }));
    });

    return {
      lists: excludeListId ? allLists.filter((l) => l.id !== excludeListId) : allLists,
    };
  }

  /** Import selected groups, foods, and standalone items into an accessible (own or family) list. */
  async importIntoList(userId: string, targetListId: string, dto: ImportToListDto) {
    const accessWhere = await this.familyService.getListAccessWhere(userId);
    const response = await this.prisma.$transaction(async (tx) => {
      const targetList = await tx.bajarList.findFirst({
        where: { id: targetListId, AND: [accessWhere] },
        select: { id: true, userId: true, isPublic: true },
      });
      if (!targetList) throw new NotFoundException('List not found');

      const imported = await this.importIntoListTx(tx, targetList.userId, accessWhere, targetListId, dto);

      const updated = await tx.bajarList.findUniqueOrThrow({
        where: { id: targetListId },
        include: {
          user: { select: { name: true, email: true } },
          familyShares: { select: { userId: true } },
          _count: { select: { foods: true, taxonomies: true } },
          ingredients: { where: { scopedFoodId: null }, select: { id: true } },
        },
      });
      return {
        ownerId: targetList.userId,
        isPublic: targetList.isPublic,
        payload: {
          list: this.formatListResponse(updated, userId),
          imported,
        },
      };
    });

    await this.familyService.invalidateFamilyCatalogs(userId, response.ownerId);
    if (response.isPublic) {
      await this.redis.invalidateExploreLists();
    }
    return response.payload;
  }

  private async upsertIngredientIntoListTx(
    tx: Prisma.TransactionClient,
    userId: string,
    targetListId: string,
    srcIng: {
      id: string;
      badges?: Array<{ badgeId: string }>;
      name: string;
      brand: string | null;
      qualityNote: string | null;
      additionalNote: string | null;
      defaultQty: Prisma.Decimal | number | null;
      unit: string | null;
      askingPrice: Prisma.Decimal | number | null;
      lastPrice: Prisma.Decimal | number | null;
      minPrice: Prisma.Decimal | number | null;
      maxPrice: Prisma.Decimal | number | null;
      priceUnit: string | null;
      currency: string;
      isGeneral: boolean;
    },
    ingMap: Map<string, string>,
  ): Promise<{ id: string; created: boolean }> {
    const cached = ingMap.get(srcIng.id);
    if (cached) return { id: cached, created: false };

    const existing = await tx.ingredient.findFirst({
      where: {
        userId,
        listId: targetListId,
        scopedFoodId: null,
        name: { equals: srcIng.name, mode: 'insensitive' },
        brand: srcIng.brand ?? null,
      },
      select: { id: true },
    });
    if (existing) {
      ingMap.set(srcIng.id, existing.id);
      return { id: existing.id, created: false };
    }

    const created = await tx.ingredient.create({
      data: {
        userId,
        listId: targetListId,
        name: srcIng.name,
        brand: srcIng.brand,
        qualityNote: srcIng.qualityNote,
        additionalNote: srcIng.additionalNote,
        defaultQty: srcIng.defaultQty,
        unit: srcIng.unit,
        askingPrice: srcIng.askingPrice,
        lastPrice: srcIng.lastPrice,
        minPrice: srcIng.minPrice,
        maxPrice: srcIng.maxPrice,
        priceUnit: srcIng.priceUnit,
        currency: srcIng.currency,
        isGeneral: srcIng.isGeneral,
      },
    });
    if (srcIng.badges?.length) {
      await tx.ingredientBadge.createMany({
        data: srcIng.badges.map((b) => ({ ingredientId: created.id, badgeId: b.badgeId })),
        skipDuplicates: true,
      });
    }
    if (srcIng.lastPrice != null) {
      await tx.ingredientPriceLog.create({
        data: {
          ingredientId: created.id,
          price: srcIng.lastPrice,
          unit: srcIng.priceUnit || srcIng.unit,
        },
      });
    }
    ingMap.set(srcIng.id, created.id);
    return { id: created.id, created: true };
  }

  private async importIntoListTx(
    tx: Prisma.TransactionClient,
    userId: string,
    accessWhere: Prisma.BajarListWhereInput,
    targetListId: string,
    dto: ImportToListDto,
  ): Promise<{ groups: number; foods: number; items: number }> {
    const groupIds = Array.from(new Set(dto.groupIds || [])).filter(Boolean);
    const foodIds = Array.from(new Set(dto.foodIds || [])).filter(Boolean);
    const ingredientIds = Array.from(new Set(dto.ingredientIds || [])).filter(Boolean);

    let importedGroups = 0;
    let importedFoods = 0;
    let importedItems = 0;

    const taxMap = new Map<string, string>();
    const ingMap = new Map<string, string>();

    if (groupIds.length > 0) {
      const sourceGroups = await tx.bajarTaxonomy.findMany({
        where: { id: { in: groupIds }, list: accessWhere, listId: { not: targetListId } },
        include: {
          ingredients: {
            include: { ingredient: { include: { badges: { select: { badgeId: true } } } } },
          },
        },
      });

      for (const srcGroup of sourceGroups) {
        let targetTax = await tx.bajarTaxonomy.findUnique({
          where: {
            listId_type_slug: {
              listId: targetListId,
              type: srcGroup.type,
              slug: srcGroup.slug,
            },
          },
        });
        if (!targetTax) {
          targetTax = await tx.bajarTaxonomy.create({
            data: {
              userId,
              listId: targetListId,
              type: srcGroup.type,
              name: srcGroup.name,
              slug: srcGroup.slug,
              sortOrder: srcGroup.sortOrder,
              isGeneral: srcGroup.isGeneral,
            },
          });
          importedGroups++;
        }
        taxMap.set(srcGroup.id, targetTax.id);

        for (const link of srcGroup.ingredients) {
          if (link.ingredient.scopedFoodId !== null) continue;
          const res = await this.upsertIngredientIntoListTx(tx, userId, targetListId, link.ingredient, ingMap);
          if (res.created) importedItems++;
          await tx.ingredientTaxonomy.createMany({
            data: [{ ingredientId: res.id, taxonomyId: targetTax.id }],
            skipDuplicates: true,
          });
        }
      }
    }

    if (ingredientIds.length > 0) {
      const sourceItems = await tx.ingredient.findMany({
        where: {
          id: { in: ingredientIds },
          list: accessWhere,
          scopedFoodId: null,
          listId: { not: targetListId },
        },
        include: {
          taxonomies: { include: { taxonomy: true } },
          badges: { select: { badgeId: true } },
        },
      });

      for (const srcIng of sourceItems) {
        const res = await this.upsertIngredientIntoListTx(tx, userId, targetListId, srcIng, ingMap);
        if (res.created) importedItems++;

        const mappedTaxIds: string[] = [];
        for (const tLink of srcIng.taxonomies) {
          const mapped = taxMap.get(tLink.taxonomyId);
          if (mapped) {
            mappedTaxIds.push(mapped);
            continue;
          }
          const matchingTargetTax = await tx.bajarTaxonomy.findUnique({
            where: {
              listId_type_slug: {
                listId: targetListId,
                type: tLink.taxonomy.type,
                slug: tLink.taxonomy.slug,
              },
            },
            select: { id: true },
          });
          if (matchingTargetTax) mappedTaxIds.push(matchingTargetTax.id);
        }

        if (mappedTaxIds.length > 0) {
          await tx.ingredientTaxonomy.createMany({
            data: mappedTaxIds.map((taxonomyId) => ({ ingredientId: res.id, taxonomyId })),
            skipDuplicates: true,
          });
        }
      }
    }

    if (foodIds.length > 0) {
      const sourceFoods = await tx.food.findMany({
        where: { id: { in: foodIds }, list: accessWhere, listId: { not: targetListId } },
        include: {
          taxonomy: true,
          ingredients: {
            include: { ingredient: { include: { badges: { select: { badgeId: true } } } } },
          },
        },
      });

      for (const srcFood of sourceFoods) {
        let targetTaxId: string | null = null;
        if (srcFood.taxonomyId && srcFood.taxonomy) {
          const mapped = taxMap.get(srcFood.taxonomyId);
          if (mapped) {
            targetTaxId = mapped;
          } else {
            const matchingTax = await tx.bajarTaxonomy.findUnique({
              where: {
                listId_type_slug: {
                  listId: targetListId,
                  type: srcFood.taxonomy.type,
                  slug: srcFood.taxonomy.slug,
                },
              },
              select: { id: true },
            });
            targetTaxId = matchingTax?.id || null;
          }
        }

        let targetFood = await tx.food.findFirst({
          where: {
            userId,
            listId: targetListId,
            name: { equals: srcFood.name, mode: 'insensitive' },
          },
        });

        if (!targetFood) {
          targetFood = await tx.food.create({
            data: {
              userId,
              listId: targetListId,
              name: srcFood.name,
              notes: srcFood.notes,
              youtubeUrls: srcFood.youtubeUrls || [],
              taxonomyId: targetTaxId,
              exploreCategory: srcFood.exploreCategory,
              isPublic: false,
              isShared: false,
            },
          });
          importedFoods++;
        }

        for (const link of srcFood.ingredients) {
          const srcIng = link.ingredient;
          let targetIngId: string;

          if (!srcIng.scopedFoodId) {
            const res = await this.upsertIngredientIntoListTx(tx, userId, targetListId, srcIng, ingMap);
            if (res.created) importedItems++;
            targetIngId = res.id;
          } else {
            const existingScoped = await tx.ingredient.findFirst({
              where: {
                userId,
                listId: targetListId,
                scopedFoodId: targetFood.id,
                name: { equals: srcIng.name, mode: 'insensitive' },
                brand: srcIng.brand ?? null,
              },
              select: { id: true },
            });
            if (existingScoped) {
              targetIngId = existingScoped.id;
            } else {
              const clonedScoped = await tx.ingredient.create({
                data: {
                  userId,
                  listId: targetListId,
                  scopedFoodId: targetFood.id,
                  name: srcIng.name,
                  brand: srcIng.brand,
                  qualityNote: srcIng.qualityNote,
                  additionalNote: srcIng.additionalNote,
                  defaultQty: srcIng.defaultQty,
                  unit: srcIng.unit,
                  askingPrice: srcIng.askingPrice,
                  lastPrice: srcIng.lastPrice,
                  minPrice: srcIng.minPrice,
                  maxPrice: srcIng.maxPrice,
                  priceUnit: srcIng.priceUnit,
                  currency: srcIng.currency,
                  isGeneral: false,
                },
              });
              if (srcIng.badges?.length) {
                await tx.ingredientBadge.createMany({
                  data: srcIng.badges.map((b) => ({ ingredientId: clonedScoped.id, badgeId: b.badgeId })),
                  skipDuplicates: true,
                });
              }
              if (srcIng.lastPrice != null) {
                await tx.ingredientPriceLog.create({
                  data: {
                    ingredientId: clonedScoped.id,
                    price: srcIng.lastPrice,
                    unit: srcIng.priceUnit || srcIng.unit,
                  },
                });
              }
              targetIngId = clonedScoped.id;
            }
          }

          await tx.foodIngredient.createMany({
            data: [{ foodId: targetFood.id, ingredientId: targetIngId }],
            skipDuplicates: true,
          });
        }
      }
    }

    return {
      groups: importedGroups,
      foods: importedFoods,
      items: importedItems,
    };
  }

  async update(userId: string, id: string, dto: UpdateListDto) {
    const accessWhere = await this.familyService.getListAccessWhere(userId);
    const existing = await this.prisma.bajarList.findFirst({
      where: { id, AND: [accessWhere] },
    });
    if (!existing) throw new NotFoundException('List not found');

    const isOwner = existing.userId === userId;
    if (
      !isOwner &&
      ((dto.isPublic !== undefined && dto.isPublic !== existing.isPublic) ||
        dto.familyShareScope !== undefined ||
        dto.sharedMemberIds !== undefined)
    ) {
      throw new ForbiddenException('Only the list owner can change sharing settings');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextScope = dto.familyShareScope ?? existing.familyShareScope;
      await tx.bajarList.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          description: dto.description !== undefined ? dto.description.trim() || null : undefined,
          isPublic: isOwner ? dto.isPublic : undefined,
          familyShareScope: isOwner ? dto.familyShareScope : undefined,
        },
      });

      if (isOwner && (dto.familyShareScope !== undefined || dto.sharedMemberIds !== undefined)) {
        if (nextScope !== ListFamilyShareScope.SELECTED || dto.sharedMemberIds !== undefined) {
          await this.syncListFamilySharesTx(tx, existing.userId, id, nextScope, dto.sharedMemberIds);
        }
      }

      return tx.bajarList.findUniqueOrThrow({
        where: { id },
        include: {
          user: { select: { name: true, email: true } },
          familyShares: { select: { userId: true } },
          _count: { select: { foods: true, taxonomies: true } },
          ingredients: { where: { scopedFoodId: null }, select: { id: true } },
        },
      });
    });

    await this.familyService.invalidateFamilyCatalogs(userId, existing.userId);
    if (existing.isPublic || dto.isPublic !== undefined) {
      await this.redis.invalidateExploreLists();
    }
    return this.formatListResponse(updated, userId);
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.bajarList.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('List not found');
    if (existing.isDefault) {
      throw new BadRequestException('Your default General List cannot be deleted');
    }
    await this.prisma.bajarList.delete({ where: { id } });
    await Promise.all([
      this.familyService.invalidateFamilyCatalogs(userId),
      this.redis.invalidateExploreFoods(),
      ...(existing.isPublic ? [this.redis.invalidateExploreLists()] : []),
    ]);
    return { id, deleted: true };
  }

  async findExplore(currentUserId: string, q?: string, page = 1, limit = 12) {
    const [listsEpoch, metaEpoch] = await Promise.all([
      this.redis.getExploreListsVersion(),
      this.redis.getUserExploreMetaVersion(currentUserId),
    ]);

    const [catalog, userMeta] = await Promise.all([
      this.redis.remember(`cache:explore:lists:v${listsEpoch}`, 600, async () => {
        const lists = await this.prisma.bajarList.findMany({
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
        });
        return lists.map((list) => ({
          id: list.id,
          ownerId: list.userId,
          name: list.name,
          description: list.description,
          ownerName: list.user?.name || 'Someone',
          groupCount: list.taxonomies.length,
          foodCount: list._count.foods,
          groups: list.taxonomies.map((t) => ({ id: t.id, name: t.name, type: t.type })),
          items: list.ingredients.map((ing) => ({
            id: ing.id,
            name: ing.name,
            brand: ing.brand,
            qualityNote: ing.qualityNote,
            additionalNote: ing.additionalNote,
            defaultQty: ing.defaultQty,
            unit: ing.unit,
            askingPrice: ing.askingPrice,
            lastPrice: ing.lastPrice,
            minPrice: ing.minPrice,
            maxPrice: ing.maxPrice,
            priceUnit: ing.priceUnit,
            isGeneral: ing.isGeneral,
            taxonomyIds: ing.taxonomies.map((t) => t.taxonomyId),
          })),
          updatedAt: list.updatedAt,
        }));
      }),
      this.redis.remember(`cache:u:${currentUserId}:exmeta:v${metaEpoch}:lists`, 600, async () => {
        const savedLists = await this.prisma.bajarList.findMany({
          where: { userId: currentUserId, sourceListId: { not: null } },
          select: { sourceListId: true },
        });
        return {
          savedSourceIds: savedLists.map((l) => l.sourceListId).filter((id): id is string => Boolean(id)),
        };
      }),
    ]);

    const savedSourceIds = new Set(userMeta.savedSourceIds);
    const searchFilter = q?.trim().toLowerCase();

    const formatted = catalog
      .map(({ ownerId, ...list }) => ({
        ...list,
        isOwner: ownerId === currentUserId,
        isSaved: savedSourceIds.has(list.id),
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
            additionalNote: ing.additionalNote,
            defaultQty: ing.defaultQty,
            unit: ing.unit,
            askingPrice: ing.askingPrice,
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
                additionalNote: srcIng.additionalNote,
                defaultQty: srcIng.defaultQty,
                unit: srcIng.unit,
                askingPrice: srcIng.askingPrice,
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
    await Promise.all([
      this.redis.invalidateUserCatalog(userId),
      this.redis.invalidateUserExploreMeta(userId),
    ]);
    const { ingredients, _count, ...rest } = createdList;
    return {
      ...rest,
      itemCount: ingredients.length,
      foodCount: _count.foods,
      groupCount: _count.taxonomies,
    };
  }
}

