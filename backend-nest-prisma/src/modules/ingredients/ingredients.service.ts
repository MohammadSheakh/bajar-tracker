import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@app/database';
import { ListsService } from '../lists/lists.service';
import { CreateIngredientDto } from './dto/create-ingredient.dto';
import { UpdateIngredientDto } from './dto/update-ingredient.dto';
import { UpdatePriceDto } from './dto/update-price.dto';

const INCLUDE_RELATIONS = {
  taxonomies: { include: { taxonomy: true } },
  foods: { include: { food: true } },
  priceHistory: { orderBy: { recordedAt: 'desc' as const }, take: 10 },
};

@Injectable()
export class IngredientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly listsService: ListsService,
  ) {}

  async findAll(
    userId: string,
    query: { q?: string; general?: string; taxonomyId?: string; foodId?: string; includeScoped?: string; listId?: string },
  ) {
    const where: any = { userId };
    if (query.listId) {
      where.listId = query.listId;
    }
    if (!query.foodId && query.includeScoped !== 'true') {
      where.scopedFoodId = null;
    }
    if (query.q) {
      where.OR = [
        { name: { contains: query.q, mode: 'insensitive' } },
        { brand: { contains: query.q, mode: 'insensitive' } },
        { qualityNote: { contains: query.q, mode: 'insensitive' } },
      ];
    }
    if (query.general === 'true') where.isGeneral = true;
    if (query.taxonomyId) where.taxonomies = { some: { taxonomyId: query.taxonomyId } };
    if (query.foodId) where.foods = { some: { foodId: query.foodId } };

    return this.prisma.ingredient.findMany({
      where,
      include: INCLUDE_RELATIONS,
      orderBy: { updatedAt: 'desc' },
    });
  }

  private async syncRelations(tx: any, ingredientId: string, userId: string, taxonomyIds?: string[], foodIds?: string[]) {
    if (taxonomyIds !== undefined) {
      await tx.ingredientTaxonomy.deleteMany({ where: { ingredientId } });
      if (taxonomyIds.length) {
        const owned = await tx.bajarTaxonomy.findMany({ where: { id: { in: taxonomyIds }, userId }, select: { id: true } });
        if (owned.length) {
          await tx.ingredientTaxonomy.createMany({ data: owned.map((t: { id: string }) => ({ ingredientId, taxonomyId: t.id })) });
        }
      }
    }
    if (foodIds !== undefined) {
      await tx.foodIngredient.deleteMany({ where: { ingredientId } });
      if (foodIds.length) {
        const owned = await tx.food.findMany({ where: { id: { in: foodIds }, userId }, select: { id: true } });
        if (owned.length) {
          await tx.foodIngredient.createMany({ data: owned.map((f: { id: string }) => ({ ingredientId, foodId: f.id })) });
        }
      }
    }
  }

  async create(userId: string, dto: CreateIngredientDto) {
    const { taxonomyIds = [], foodIds = [], listId: requestedListId, ...data } = dto;
    const listId = await this.listsService.resolveListId(userId, requestedListId);
    return this.prisma.$transaction(async (tx) => {
      const ingredient = await tx.ingredient.create({ data: { ...data, userId, listId } });
      await this.syncRelations(tx, ingredient.id, userId, taxonomyIds, foodIds);
      if (data.lastPrice != null) {
        await tx.ingredientPriceLog.create({
          data: { ingredientId: ingredient.id, price: data.lastPrice, unit: data.priceUnit || data.unit },
        });
      }
      return tx.ingredient.findUnique({ where: { id: ingredient.id }, include: INCLUDE_RELATIONS });
    });
  }

  async update(userId: string, id: string, dto: UpdateIngredientDto) {
    const existing = await this.prisma.ingredient.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Ingredient not found');

    const { taxonomyIds, foodIds, ...data } = dto;
    const updateData: any = { ...data };
    if (existing.scopedFoodId && dto.isGeneral === true) {
      updateData.scopedFoodId = null;
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.ingredient.update({ where: { id }, data: updateData });
      await this.syncRelations(tx, id, userId, taxonomyIds, foodIds);
      return tx.ingredient.findUnique({ where: { id }, include: INCLUDE_RELATIONS });
    });
  }

  async updatePrice(userId: string, id: string, dto: UpdatePriceDto) {
    const existing = await this.prisma.ingredient.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Ingredient not found');

    return this.prisma.$transaction(async (tx) => {
      await tx.ingredient.update({
        where: { id },
        data: { lastPrice: dto.price, priceUnit: dto.unit ?? existing.priceUnit },
      });
      await tx.ingredientPriceLog.create({
        data: { ingredientId: id, price: dto.price, unit: dto.unit ?? existing.unit, marketNote: dto.marketNote },
      });
      return tx.ingredient.findUnique({ where: { id }, include: INCLUDE_RELATIONS });
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.ingredient.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Ingredient not found');
    await this.prisma.ingredient.delete({ where: { id } });
    return { id, deleted: true };
  }
}
