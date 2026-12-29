import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@app/database';
import { RedisService } from '@app/redis';
import { FamilyInviteStatus, ListFamilyShareScope, Prisma } from '@prisma/client';
import { InviteFamilyDto } from './dto/invite-family.dto';

export type InviteEmailResultStatus =
  | 'invited'
  | 'accepted_mutual'
  | 'already_invited'
  | 'already_connected'
  | 'not_found'
  | 'self';

export interface InviteEmailResult {
  email: string;
  status: InviteEmailResultStatus;
  name?: string;
  message: string;
}

const USER_SUMMARY_SELECT = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
};

@Injectable()
export class FamilyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async getAccessibleUserIds(userId: string): Promise<string[]> {
    const epoch = await this.redis.getUserCatalogVersion(userId);
    return this.redis.remember(`cache:u:${userId}:v${epoch}:famIds`, 300, async () => {
      const accepted = await this.prisma.familyConnection.findMany({
        where: {
          status: FamilyInviteStatus.ACCEPTED,
          OR: [{ requesterId: userId }, { addresseeId: userId }],
        },
        select: { requesterId: true, addresseeId: true },
      });
      const ids = new Set<string>([userId]);
      for (const edge of accepted) {
        ids.add(edge.requesterId);
        ids.add(edge.addresseeId);
      }
      return Array.from(ids);
    });
  }

  async getAcceptedPartnerIds(userId: string): Promise<string[]> {
    const ids = await this.getAccessibleUserIds(userId);
    return ids.filter((id) => id !== userId);
  }

  async getListAccessWhere(userId: string): Promise<Prisma.BajarListWhereInput> {
    const partnerIds = await this.getAcceptedPartnerIds(userId);
    if (partnerIds.length === 0) {
      return { userId };
    }
    return {
      OR: [
        { userId },
        {
          userId: { in: partnerIds },
          OR: [
            { familyShareScope: ListFamilyShareScope.ALL },
            {
              familyShareScope: ListFamilyShareScope.SELECTED,
              familyShares: { some: { userId } },
            },
          ],
        },
      ],
    };
  }

  async invalidateFamilyCatalogs(...seedUserIds: Array<string | null | undefined>): Promise<void> {
    const seeds = Array.from(new Set(seedUserIds.filter((id): id is string => Boolean(id))));
    if (!seeds.length) return;

    const groups = await Promise.all(seeds.map((id) => this.getAccessibleUserIds(id)));
    const allMemberIds = new Set<string>(seeds);
    for (const group of groups) {
      for (const id of group) allMemberIds.add(id);
    }
    await Promise.all(Array.from(allMemberIds).map((id) => this.redis.invalidateUserCatalog(id)));
  }

  async getOverview(userId: string) {
    const rows = await this.prisma.familyConnection.findMany({
      where: {
        OR: [{ requesterId: userId }, { addresseeId: userId }],
        status: { in: [FamilyInviteStatus.ACCEPTED, FamilyInviteStatus.PENDING] },
      },
      include: {
        requester: { select: USER_SUMMARY_SELECT },
        addressee: { select: USER_SUMMARY_SELECT },
      },
      orderBy: [{ updatedAt: 'desc' }],
    });

    const members: Array<{
      connectionId: string;
      userId: string;
      name: string;
      email: string;
      avatarUrl: string | null;
      connectedAt: Date;
      role: 'invited_by_you' | 'invited_you';
    }> = [];
    const incoming: Array<{
      connectionId: string;
      userId: string;
      name: string;
      email: string;
      avatarUrl: string | null;
      createdAt: Date;
    }> = [];
    const outgoing: Array<{
      connectionId: string;
      userId: string;
      name: string;
      email: string;
      avatarUrl: string | null;
      createdAt: Date;
    }> = [];

    for (const row of rows) {
      const isRequester = row.requesterId === userId;
      const counterpart = isRequester ? row.addressee : row.requester;

      if (row.status === FamilyInviteStatus.ACCEPTED) {
        members.push({
          connectionId: row.id,
          userId: counterpart.id,
          name: counterpart.name,
          email: counterpart.email,
          avatarUrl: counterpart.avatarUrl,
          connectedAt: row.respondedAt || row.updatedAt,
          role: isRequester ? 'invited_by_you' : 'invited_you',
        });
      } else if (row.status === FamilyInviteStatus.PENDING) {
        if (isRequester) {
          outgoing.push({
            connectionId: row.id,
            userId: counterpart.id,
            name: counterpart.name,
            email: counterpart.email,
            avatarUrl: counterpart.avatarUrl,
            createdAt: row.createdAt,
          });
        } else {
          incoming.push({
            connectionId: row.id,
            userId: counterpart.id,
            name: counterpart.name,
            email: counterpart.email,
            avatarUrl: counterpart.avatarUrl,
            createdAt: row.createdAt,
          });
        }
      }
    }

    return { members, incoming, outgoing };
  }

  async inviteByEmails(userId: string, dto: InviteFamilyDto) {
    const self = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true },
    });
    if (!self) throw new NotFoundException('User not found');

    const normalizedEmails = Array.from(
      new Set(dto.emails.map((e) => e.trim().toLowerCase()).filter(Boolean)),
    );
    if (!normalizedEmails.length) {
      throw new BadRequestException('At least one email address is required');
    }

    const candidates = await this.prisma.user.findMany({
      where: {
        OR: normalizedEmails.map((email) => ({
          email: { equals: email, mode: 'insensitive' },
        })),
      },
      select: USER_SUMMARY_SELECT,
    });
    const byEmail = new Map(candidates.map((u) => [u.email.toLowerCase(), u]));
    const selfEmailLower = self.email.toLowerCase();

    const results: InviteEmailResult[] = [];
    const acceptedPartnerIds: string[] = [];

    await this.prisma.$transaction(async (tx) => {
      for (const email of normalizedEmails) {
        if (email === selfEmailLower) {
          results.push({
            email,
            status: 'self',
            message: 'You cannot invite your own email address.',
          });
          continue;
        }

        const target = byEmail.get(email);
        if (!target) {
          results.push({
            email,
            status: 'not_found',
            message: 'No registered user found with this email.',
          });
          continue;
        }

        const existing = await tx.familyConnection.findFirst({
          where: {
            OR: [
              { requesterId: userId, addresseeId: target.id },
              { requesterId: target.id, addresseeId: userId },
            ],
          },
        });

        if (existing) {
          if (existing.status === FamilyInviteStatus.ACCEPTED) {
            results.push({
              email,
              status: 'already_connected',
              name: target.name,
              message: `${target.name} is already a family member.`,
            });
            continue;
          }

          if (existing.status === FamilyInviteStatus.PENDING) {
            if (existing.requesterId === userId) {
              results.push({
                email,
                status: 'already_invited',
                name: target.name,
                message: `Invitation already sent to ${target.email}.`,
              });
            } else {
              await tx.familyConnection.update({
                where: { id: existing.id },
                data: { status: FamilyInviteStatus.ACCEPTED, respondedAt: new Date() },
              });
              acceptedPartnerIds.push(target.id);
              results.push({
                email,
                status: 'accepted_mutual',
                name: target.name,
                message: `${target.name} had already invited you — connected as family members.`,
              });
            }
            continue;
          }

          // Re-invite after previous decline
          if (existing.requesterId === userId) {
            await tx.familyConnection.update({
              where: { id: existing.id },
              data: { status: FamilyInviteStatus.PENDING, respondedAt: null },
            });
          } else {
            await tx.familyConnection.delete({ where: { id: existing.id } });
            await tx.familyConnection.create({
              data: {
                requesterId: userId,
                addresseeId: target.id,
                status: FamilyInviteStatus.PENDING,
              },
            });
          }
          results.push({
            email,
            status: 'invited',
            name: target.name,
            message: `Invitation sent to ${target.name} (${target.email}).`,
          });
          continue;
        }

        await tx.familyConnection.create({
          data: {
            requesterId: userId,
            addresseeId: target.id,
            status: FamilyInviteStatus.PENDING,
          },
        });
        results.push({
          email,
          status: 'invited',
          name: target.name,
          message: `Invitation sent to ${target.name} (${target.email}).`,
        });
      }
    });

    if (acceptedPartnerIds.length > 0) {
      await this.invalidateFamilyCatalogs(userId, ...acceptedPartnerIds);
    }

    const overview = await this.getOverview(userId);
    return { results, overview };
  }

  async accept(userId: string, connectionId: string) {
    const conn = await this.prisma.familyConnection.findUnique({ where: { id: connectionId } });
    if (!conn) throw new NotFoundException('Invitation not found');
    if (conn.addresseeId !== userId) {
      throw new ForbiddenException('Only the invited user can accept this request');
    }
    if (conn.status !== FamilyInviteStatus.PENDING) {
      throw new BadRequestException('Invitation is no longer pending');
    }

    await this.prisma.familyConnection.update({
      where: { id: connectionId },
      data: { status: FamilyInviteStatus.ACCEPTED, respondedAt: new Date() },
    });

    await Promise.all([
      this.invalidateFamilyCatalogs(conn.requesterId, conn.addresseeId),
      this.redis.invalidateExploreLists(),
    ]);

    return { accepted: true, overview: await this.getOverview(userId) };
  }

  async decline(userId: string, connectionId: string) {
    const conn = await this.prisma.familyConnection.findUnique({ where: { id: connectionId } });
    if (!conn) throw new NotFoundException('Invitation not found');
    if (conn.addresseeId !== userId) {
      throw new ForbiddenException('Only the invited user can decline this request');
    }
    if (conn.status !== FamilyInviteStatus.PENDING) {
      throw new BadRequestException('Invitation is no longer pending');
    }

    await this.prisma.familyConnection.update({
      where: { id: connectionId },
      data: { status: FamilyInviteStatus.DECLINED, respondedAt: new Date() },
    });

    return { declined: true, overview: await this.getOverview(userId) };
  }

  async cancel(userId: string, connectionId: string) {
    const conn = await this.prisma.familyConnection.findUnique({ where: { id: connectionId } });
    if (!conn) throw new NotFoundException('Invitation not found');
    if (conn.requesterId !== userId) {
      throw new ForbiddenException('Only the sender can cancel this invitation');
    }
    if (conn.status !== FamilyInviteStatus.PENDING) {
      throw new BadRequestException('Only pending invitations can be cancelled');
    }

    await this.prisma.familyConnection.delete({ where: { id: connectionId } });
    return { cancelled: true, overview: await this.getOverview(userId) };
  }

  async removeMember(userId: string, connectionId: string) {
    const conn = await this.prisma.familyConnection.findUnique({ where: { id: connectionId } });
    if (!conn) throw new NotFoundException('Family connection not found');
    if (conn.requesterId !== userId && conn.addresseeId !== userId) {
      throw new ForbiddenException('You are not part of this family connection');
    }
    if (conn.status !== FamilyInviteStatus.ACCEPTED) {
      throw new BadRequestException('Connection is not active');
    }

    await this.prisma.$transaction([
      this.prisma.listFamilyShare.deleteMany({
        where: {
          OR: [
            { userId: conn.addresseeId, list: { userId: conn.requesterId } },
            { userId: conn.requesterId, list: { userId: conn.addresseeId } },
          ],
        },
      }),
      this.prisma.familyConnection.delete({ where: { id: connectionId } }),
    ]);

    await Promise.all([
      this.redis.invalidateUserCatalog(conn.requesterId),
      this.redis.invalidateUserCatalog(conn.addresseeId),
      this.redis.invalidateExploreLists(),
    ]);

    return { removed: true, overview: await this.getOverview(userId) };
  }
}
