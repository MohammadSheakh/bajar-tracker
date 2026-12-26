import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

const TRANSIENT_PRISMA_CODES = new Set(['P1001', 'P1017', 'P2024']);

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super();
    // Retry once on transient Neon serverless idle disconnects (P1017 / P1001 / P2024).
    this.$use(async (params, next) => {
      try {
        return await next(params);
      } catch (err) {
        const code = err instanceof Prisma.PrismaClientKnownRequestError ? err.code : undefined;
        if (code && TRANSIENT_PRISMA_CODES.has(code)) {
          this.logger.warn(`Transient Prisma error (${code}) on ${params.model}.${params.action}; reconnecting...`);
          await this.$disconnect().catch(() => {});
          await this.$connect();
          return next(params);
        }
        throw err;
      }
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
