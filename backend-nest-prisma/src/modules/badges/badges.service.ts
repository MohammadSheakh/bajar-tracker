import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@app/database';
import { RedisService } from '@app/redis';
import { BadgeTone } from '@prisma/client';
import { CreateBadgeDto } from './dto/create-badge.dto';

const STARTER_BADGES: Array<{ name: string; slug: string; tone: BadgeTone; sortOrder: number }> = [
  { name: 'Need', slug: 'need', tone: BadgeTone.NEUTRAL, sortOrder: 0 },
  { name: 'Urgent', slug: 'urgent', tone: BadgeTone.ROSE, sortOrder: 1 },
  { name: 'Optional', slug: 'optional', tone: BadgeTone.AMBER, sortOrder: 2 },
  { name: 'Bought', slug: 'bought', tone: BadgeTone.EMERALD, sortOrder: 3 },
];

function slugifyBadge(name: string): string {
  const cleaned = name
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || `badge-${Date.now()}`;
}

@Injectable()
export class BadgesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async ensureDefaultBadges(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { badgesSeeded: true },
    });

    if (user && !user.badgesSeeded) {
      await this.prisma.$transaction(async (tx) => {
        await tx.itemBadge.createMany({
          data: STARTER_BADGES.map((b) => ({
            userId,
            name: b.name,
            slug: b.slug,
            tone: b.tone,
            sortOrder: b.sortOrder,
          })),
          skipDuplicates: true,
        });
        await tx.user.update({
          where: { id: userId },
          data: { badgesSeeded: true },
        });
      });
    }

    return this.prisma.itemBadge.findMany({
      where: { userId },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async findAll(userId: string) {
    const epoch = await this.redis.getUserCatalogVersion(userId);
    const key = `cache:u:${userId}:v${epoch}:badges`;
    return this.redis.remember(key, 600, () => this.ensureDefaultBadges(userId));
  }

  async create(userId: string, dto: CreateBadgeDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Badge name is required');
    await this.ensureDefaultBadges(userId);

    const slug = slugifyBadge(name);
    const existing = await this.prisma.itemBadge.findUnique({
      where: { userId_slug: { userId, slug } },
    });
    if (existing) {
      return existing;
    }

    const last = await this.prisma.itemBadge.findFirst({
      where: { userId },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });

    const created = await this.prisma.itemBadge.create({
      data: {
        userId,
        name,
        slug,
        tone: dto.tone ?? BadgeTone.NEUTRAL,
        sortOrder: (last?.sortOrder ?? 3) + 1,
      },
    });

    await this.redis.invalidateUserCatalog(userId);
    return created;
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.itemBadge.findFirst({
      where: { id, userId },
    });
    if (!existing) throw new NotFoundException('Badge not found');

    await this.prisma.itemBadge.delete({ where: { id } });

    await Promise.all([
      this.redis.invalidateUserCatalog(userId),
      this.redis.invalidateExploreLists(),
    ]);

    return { id, deleted: true };
  }
}
