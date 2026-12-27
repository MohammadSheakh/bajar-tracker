import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

const TRANSIENT_PRISMA_CODES = new Set(['P1001', 'P1017', 'P2024']);

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      transactionOptions: {
        maxWait: 10000,
        timeout: 20000,
      },
    });
    // Retry transient Neon serverless idle/network hiccups with backoff WITHOUT tearing down
    // the shared query engine for concurrent in-flight requests.
    this.$use(async (params, next) => {
      const maxAttempts = 3;
      for (let attempt = 1; ; attempt++) {
        try {
          return await next(params);
        } catch (err) {
          const code = err instanceof Prisma.PrismaClientKnownRequestError ? err.code : undefined;
          const isTransient = Boolean(code && TRANSIENT_PRISMA_CODES.has(code));
          if (!isTransient || attempt >= maxAttempts) {
            throw err;
          }
          this.logger.warn(
            `Transient Prisma error (${code}) on ${params.model}.${params.action} (attempt ${attempt}/${maxAttempts}); retrying...`,
          );
          await new Promise((resolve) => setTimeout(resolve, attempt * 200));
        }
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
