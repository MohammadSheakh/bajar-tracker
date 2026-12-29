import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '@app/database';
import { RedisService } from '@app/redis';
import { Prisma } from '@prisma/client';
import { ListsService } from '../lists/lists.service';
import { FamilyService } from '../family/family.service';
import { CreateFoodDto } from './dto/create-food.dto';
import { UpdateFoodDto } from './dto/update-food.dto';

export interface YoutubeRecipeSuggestion {
  videoId: string;
  title: string;
  channel: string;
  duration: string | null;
  url: string;
  thumbnail: string;
}

const INCLUDE_FOOD = {
  taxonomy: true,
  ingredients: { include: { ingredient: { include: { badges: { include: { badge: true } } } } } },
  ratings: { select: { userId: true, rating: true } },
};

const INCLUDE_EXPLORE_FOOD = {
  user: { select: { id: true, name: true } },
  taxonomy: { select: { name: true, type: true } },
  ingredients: { include: { ingredient: true } },
  ratings: { select: { userId: true, rating: true } },
};

@Injectable()
export class FoodsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly listsService: ListsService,
    private readonly familyService: FamilyService,
  ) {}

  private computeRatingSummary(ratings: Array<{ userId: string; rating: number }> = [], currentUserId?: string) {
    const ratingCount = ratings.length;
    const averageRating =
      ratingCount > 0 ? Math.round((ratings.reduce((sum, r) => sum + r.rating, 0) / ratingCount) * 10) / 10 : null;
    const myRating = currentUserId ? ratings.find((r) => r.userId === currentUserId)?.rating ?? null : null;
    return { averageRating, ratingCount, myRating };
  }

  private formatFood(food: any, currentUserId?: string) {
    if (!food) return food;
    const { ratings, ...rest } = food;
    return {
      ...rest,
      ...this.computeRatingSummary(ratings, currentUserId),
    };
  }

  private resolveFoodCategory(food: { exploreCategory?: string | null; taxonomy?: { name?: string | null } | null }) {
    return food.exploreCategory?.trim() || food.taxonomy?.name?.trim() || 'General';
  }

  private formatPublicIngredient(ing: any) {
    return {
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
      currency: ing.currency,
    };
  }

  async findAll(userId: string, taxonomyId?: string, listId?: string) {
    if (listId) {
      await this.listsService.resolveListId(userId, listId);
    }
    const epoch = await this.redis.getUserCatalogVersion(userId);
    const key = `cache:u:${userId}:v${epoch}:foods:${taxonomyId || 'all'}:${listId || 'all'}`;
    return this.redis.remember(key, 600, async () => {
      const scopeWhere = listId
        ? { listId }
        : { OR: [{ userId, listId: null }, { list: await this.familyService.getListAccessWhere(userId) }] };
      const foods = await this.prisma.food.findMany({
        where: {
          ...scopeWhere,
          ...(taxonomyId ? { taxonomyId } : {}),
        },
        include: INCLUDE_FOOD,
        orderBy: { name: 'asc' },
      });
      return foods.map((f) => this.formatFood(f, userId));
    });
  }

  private normalizeYoutubeUrls(urls?: string[]): string[] {
    if (!urls?.length) return [];
    return Array.from(new Set(urls.map((u) => u.trim()).filter(Boolean)));
  }

  private async syncFoodIngredients(
    tx: any,
    foodId: string,
    ownerId: string,
    listWhere: Prisma.BajarListWhereInput,
    ingredientIds?: string[],
  ) {
    if (ingredientIds === undefined) return;
    await tx.foodIngredient.deleteMany({ where: { foodId } });
    if (!ingredientIds.length) return;
    const owned = await tx.ingredient.findMany({
      where: { id: { in: ingredientIds }, OR: [{ userId: ownerId, listId: null }, { list: listWhere }] },
      select: { id: true },
    });
    if (owned.length) {
      await tx.foodIngredient.createMany({
        data: owned.map((i: { id: string }) => ({ foodId, ingredientId: i.id })),
        skipDuplicates: true,
      });
    }
  }

  /** Clone a shared or public food and scope its ingredients strictly to the new food. */
  private async cloneFoodToUser(userId: string, source: any, targetListId?: string) {
    if (source.userId === userId) {
      throw new ForbiddenException('You cannot save your own food');
    }

    const alreadySaved = await this.prisma.food.findFirst({
      where: { userId, sourceFoodId: source.id },
      select: { id: true },
    });
    if (alreadySaved) {
      throw new ConflictException('You have already saved this food');
    }

    const listId = await this.listsService.resolveListId(userId, targetListId);

    const cloned = await this.prisma.$transaction(async (tx) => {
      const createdFood = await tx.food.create({
        data: {
          userId,
          listId,
          sourceFoodId: source.id,
          name: source.name,
          notes: source.notes,
          youtubeUrls: source.youtubeUrls || [],
          exploreCategory: source.exploreCategory,
          isPublic: false,
          isShared: false,
        },
      });

      for (const link of source.ingredients || []) {
        const src = link.ingredient;
        const createdIng = await tx.ingredient.create({
          data: {
            userId,
            listId,
            scopedFoodId: createdFood.id,
            name: src.name,
            brand: src.brand,
            qualityNote: src.qualityNote,
            additionalNote: src.additionalNote,
            defaultQty: src.defaultQty,
            unit: src.unit,
            askingPrice: src.askingPrice,
            lastPrice: src.lastPrice,
            minPrice: src.minPrice,
            maxPrice: src.maxPrice,
            priceUnit: src.priceUnit,
            currency: src.currency,
            isGeneral: false,
          },
        });
        if (src.lastPrice != null) {
          await tx.ingredientPriceLog.create({
            data: {
              ingredientId: createdIng.id,
              price: src.lastPrice,
              unit: src.priceUnit || src.unit,
            },
          });
        }

        await tx.foodIngredient.create({
          data: { foodId: createdFood.id, ingredientId: createdIng.id },
        });
      }

      return tx.food.findUnique({ where: { id: createdFood.id }, include: INCLUDE_FOOD });
    });

    await Promise.all([
      this.redis.invalidateUserCatalog(userId),
      this.redis.invalidateUserExploreMeta(userId),
    ]);
    return this.formatFood(cloned, userId);
  }

  async create(userId: string, dto: CreateFoodDto) {
    const [{ listId, ownerId }, listWhere] = await Promise.all([
      this.listsService.resolveListAccess(userId, dto.listId),
      this.familyService.getListAccessWhere(userId),
    ]);
    const created = await this.prisma.$transaction(async (tx) => {
      let resolvedCategory = dto.exploreCategory?.trim() || null;
      if (dto.taxonomyId) {
        const taxonomy = await tx.bajarTaxonomy.findFirst({
          where: { id: dto.taxonomyId, OR: [{ userId: ownerId, listId: null }, { list: listWhere }] },
        });
        if (!taxonomy) throw new NotFoundException('Group not found');
        if (!resolvedCategory && dto.isPublic) {
          resolvedCategory = taxonomy.name;
        }
      }
      const food = await tx.food.create({
        data: {
          userId: ownerId,
          listId,
          name: dto.name.trim(),
          notes: dto.notes?.trim() || undefined,
          youtubeUrls: this.normalizeYoutubeUrls(dto.youtubeUrls),
          taxonomyId: dto.taxonomyId || undefined,
          isPublic: dto.isPublic ?? false,
          exploreCategory: resolvedCategory,
        },
      });
      await this.syncFoodIngredients(tx, food.id, ownerId, listWhere, dto.ingredientIds);
      return tx.food.findUnique({ where: { id: food.id }, include: INCLUDE_FOOD });
    });
    await this.familyService.invalidateFamilyCatalogs(userId, ownerId);
    if (dto.isPublic) {
      await this.redis.invalidateExploreFoods();
    }
    return this.formatFood(created, userId);
  }

  async update(userId: string, id: string, dto: UpdateFoodDto) {
    const listWhere = await this.familyService.getListAccessWhere(userId);
    const existing = await this.prisma.food.findFirst({
      where: { id, OR: [{ userId, listId: null }, { list: listWhere }] },
    });
    if (!existing) throw new NotFoundException('Food not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      let taxonomyName: string | null = null;
      if (dto.taxonomyId) {
        const taxonomy = await tx.bajarTaxonomy.findFirst({
          where: { id: dto.taxonomyId, OR: [{ userId: existing.userId, listId: null }, { list: listWhere }] },
        });
        if (!taxonomy) throw new NotFoundException('Group not found');
        taxonomyName = taxonomy.name;
      }

      let exploreCategoryUpdate: string | null | undefined = undefined;
      if (dto.exploreCategory !== undefined) {
        exploreCategoryUpdate = dto.exploreCategory ? dto.exploreCategory.trim() || null : null;
      } else if (dto.isPublic && !existing.exploreCategory && taxonomyName) {
        exploreCategoryUpdate = taxonomyName;
      }

      await tx.food.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          notes: dto.notes !== undefined ? dto.notes.trim() || null : undefined,
          youtubeUrls: dto.youtubeUrls !== undefined ? this.normalizeYoutubeUrls(dto.youtubeUrls) : undefined,
          taxonomyId: dto.taxonomyId === null ? null : dto.taxonomyId,
          isPublic: dto.isPublic,
          exploreCategory: exploreCategoryUpdate,
        },
      });
      await this.syncFoodIngredients(tx, id, existing.userId ?? userId, listWhere, dto.ingredientIds);
      return tx.food.findUnique({ where: { id }, include: INCLUDE_FOOD });
    });
    await this.familyService.invalidateFamilyCatalogs(userId, existing.userId);
    if (existing.isPublic || dto.isPublic !== undefined) {
      await this.redis.invalidateExploreFoods();
    }
    return this.formatFood(updated, userId);
  }

  async share(userId: string, id: string) {
    const listWhere = await this.familyService.getListAccessWhere(userId);
    const existing = await this.prisma.food.findFirst({
      where: { id, OR: [{ userId, listId: null }, { list: listWhere }] },
    });
    if (!existing) throw new NotFoundException('Food not found');
    const shareToken = existing.shareToken || randomBytes(12).toString('base64url');
    const updated = await this.prisma.food.update({
      where: { id },
      data: { isShared: true, shareToken },
      include: INCLUDE_FOOD,
    });
    await this.familyService.invalidateFamilyCatalogs(userId, existing.userId);
    return this.formatFood(updated, userId);
  }

  async unshare(userId: string, id: string) {
    const listWhere = await this.familyService.getListAccessWhere(userId);
    const existing = await this.prisma.food.findFirst({
      where: { id, OR: [{ userId, listId: null }, { list: listWhere }] },
    });
    if (!existing) throw new NotFoundException('Food not found');
    const updated = await this.prisma.food.update({
      where: { id },
      data: { isShared: false },
      include: INCLUDE_FOOD,
    });
    await this.familyService.invalidateFamilyCatalogs(userId, existing.userId);
    return this.formatFood(updated, userId);
  }

  /** Public read-only view of a shared food and its ingredients. */
  async findShared(token: string) {
    const food = await this.prisma.food.findFirst({
      where: { shareToken: token, isShared: true },
      include: INCLUDE_EXPLORE_FOOD,
    });
    if (!food) throw new NotFoundException('Shared food not found or no longer available');

    return {
      id: food.id,
      name: food.name,
      notes: food.notes,
      youtubeUrls: food.youtubeUrls || [],
      shareToken: food.shareToken,
      ownerName: food.user?.name || 'Someone',
      taxonomyName: this.resolveFoodCategory(food),
      ...this.computeRatingSummary(food.ratings),
      ingredients: food.ingredients.map((link) => this.formatPublicIngredient(link.ingredient)),
    };
  }

  /** Clone a shared food and its ingredients into the signed-in user's account. */
  async saveSharedToUser(userId: string, token: string) {
    const shared = await this.prisma.food.findFirst({
      where: { shareToken: token, isShared: true },
      include: { ingredients: { include: { ingredient: true } } },
    });
    if (!shared) throw new NotFoundException('Shared food not found or no longer available');
    return this.cloneFoodToUser(userId, shared);
  }

  /** List all published public foods grouped by category with ratings and pagination for Explore. */
  async findExplore(currentUserId: string, category?: string, q?: string, page = 1, limit = 12) {
    const [foodsEpoch, metaEpoch] = await Promise.all([
      this.redis.getExploreFoodsVersion(),
      this.redis.getUserExploreMetaVersion(currentUserId),
    ]);

    const [catalog, userMeta] = await Promise.all([
      this.redis.remember(`cache:explore:foods:v${foodsEpoch}`, 600, async () => {
        const foods = await this.prisma.food.findMany({
          where: { isPublic: true },
          include: INCLUDE_EXPLORE_FOOD,
          orderBy: { updatedAt: 'desc' },
        });
        return foods.map((food) => {
          const { averageRating, ratingCount } = this.computeRatingSummary(food.ratings);
          return {
            id: food.id,
            ownerId: food.userId,
            name: food.name,
            notes: food.notes,
            youtubeUrls: food.youtubeUrls || [],
            category: this.resolveFoodCategory(food),
            ownerName: food.user?.name || 'Someone',
            averageRating,
            ratingCount,
            ingredients: food.ingredients.map((link) => this.formatPublicIngredient(link.ingredient)),
            updatedAt: food.updatedAt,
          };
        });
      }),
      this.redis.remember(`cache:u:${currentUserId}:exmeta:v${metaEpoch}:foods`, 600, async () => {
        const [savedFoods, ratings] = await Promise.all([
          this.prisma.food.findMany({
            where: { userId: currentUserId, sourceFoodId: { not: null } },
            select: { sourceFoodId: true },
          }),
          this.prisma.foodRating.findMany({
            where: { userId: currentUserId },
            select: { foodId: true, rating: true },
          }),
        ]);
        const myRatings: Record<string, number> = {};
        for (const r of ratings) myRatings[r.foodId] = r.rating;
        return {
          savedSourceIds: savedFoods.map((f) => f.sourceFoodId).filter((id): id is string => Boolean(id)),
          myRatings,
        };
      }),
    ]);

    const savedSourceIds = new Set(userMeta.savedSourceIds);
    const formatted = catalog.map(({ ownerId, ...rest }) => ({
      ...rest,
      isOwner: ownerId === currentUserId,
      isSaved: savedSourceIds.has(rest.id),
      myRating: userMeta.myRatings[rest.id] ?? null,
    }));

    const categories = Array.from(new Set(formatted.map((f) => f.category))).sort((a, b) => a.localeCompare(b));
    const categoryFilter = category?.trim().toLowerCase();
    const searchFilter = q?.trim().toLowerCase();

    const filtered = formatted.filter((item) => {
      const matchesCategory = !categoryFilter || categoryFilter === 'all' || item.category.toLowerCase() === categoryFilter;
      const matchesSearch =
        !searchFilter ||
        item.name.toLowerCase().includes(searchFilter) ||
        item.notes?.toLowerCase().includes(searchFilter) ||
        item.category.toLowerCase().includes(searchFilter) ||
        item.ownerName.toLowerCase().includes(searchFilter) ||
        item.ingredients.some((i) => i.name.toLowerCase().includes(searchFilter));
      return matchesCategory && matchesSearch;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * limit;
    const items = filtered.slice(start, start + limit);

    return {
      categories,
      items,
      total,
      page: safePage,
      limit,
      totalPages,
    };
  }

  /** Rate another user's public food (1 to 5 stars) and return updated rating summary. */
  async ratePublicFood(userId: string, foodId: string, rating: number) {
    const food = await this.prisma.food.findFirst({ where: { id: foodId, isPublic: true } });
    if (!food) throw new NotFoundException('Published food not found');
    if (food.userId === userId) {
      throw new ForbiddenException('You cannot rate your own food');
    }

    await this.prisma.foodRating.upsert({
      where: { foodId_userId: { foodId, userId } },
      update: { rating },
      create: { foodId, userId, rating },
    });

    const ratings = await this.prisma.foodRating.findMany({
      where: { foodId },
      select: { userId: true, rating: true },
    });

    await Promise.all([
      this.redis.invalidateExploreFoods(),
      this.redis.invalidateUserExploreMeta(userId),
      ...(food.userId ? [this.redis.invalidateUserCatalog(food.userId)] : []),
    ]);

    return {
      foodId,
      ...this.computeRatingSummary(ratings, userId),
    };
  }

  /** Save a published Explore food and its ingredients (scoped to the saved food) to the current user. */
  async savePublicToUser(userId: string, foodId: string, targetListId?: string) {
    const food = await this.prisma.food.findFirst({
      where: { id: foodId, isPublic: true },
      include: { ingredients: { include: { ingredient: true } } },
    });
    if (!food) throw new NotFoundException('Published food not found');
    return this.cloneFoodToUser(userId, food, targetListId);
  }

  /** Fetch up to 4 YouTube recipe video suggestions for a food name, cached in Redis. */
  async suggestYoutubeRecipes(rawQuery: string): Promise<YoutubeRecipeSuggestion[]> {
    const q = (rawQuery || '').trim();
    if (!q) return [];

    const cacheKey = `yt_recipe:${q.toLowerCase()}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      try {
        return JSON.parse(cached) as YoutubeRecipeSuggestion[];
      } catch {
        // Ignore corrupt cache entry and refetch
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    try {
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${q} recipe`)}`;
      const res = await fetch(searchUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      if (!res.ok) return [];
      const html = await res.text();
      const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
      if (!match) return [];

      const data = JSON.parse(match[1]);
      const contents =
        data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents?.[0]
          ?.itemSectionRenderer?.contents || [];

      const videos: YoutubeRecipeSuggestion[] = [];
      for (const entry of contents) {
        const v = entry?.videoRenderer;
        if (!v?.videoId) continue;
        const title = v.title?.runs?.[0]?.text;
        if (!title) continue;
        videos.push({
          videoId: v.videoId,
          title,
          channel: v.ownerText?.runs?.[0]?.text || 'YouTube',
          duration: v.lengthText?.simpleText || null,
          url: `https://www.youtube.com/watch?v=${v.videoId}`,
          thumbnail: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
        });
        if (videos.length >= 4) break;
      }

      if (videos.length) {
        await this.redis.set(cacheKey, JSON.stringify(videos), 3600);
      }
      return videos;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  async remove(userId: string, id: string) {
    const listWhere = await this.familyService.getListAccessWhere(userId);
    const existing = await this.prisma.food.findFirst({
      where: { id, OR: [{ userId, listId: null }, { list: listWhere }] },
    });
    if (!existing) throw new NotFoundException('Food not found');
    await this.prisma.food.delete({ where: { id } });
    await Promise.all([
      this.familyService.invalidateFamilyCatalogs(userId, existing.userId),
      this.redis.invalidateExploreLists(),
      ...(existing.isPublic ? [this.redis.invalidateExploreFoods()] : []),
    ]);
    return { id, deleted: true };
  }
}
