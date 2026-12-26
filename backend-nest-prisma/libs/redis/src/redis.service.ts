import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly client: Redis;
  private readonly inFlight = new Map<string, Promise<unknown>>();

  constructor() {
    this.client = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
      lazyConnect: true,
      maxRetriesPerRequest: 2,
    });
  }

  async ping(): Promise<boolean> {
    try {
      const res = await this.client.ping();
      return res === 'PONG';
    } catch {
      return false;
    }
  }

  async get(key: string): Promise<string | null> {
    try {
      return await this.client.get(key);
    } catch {
      return null;
    }
  }

  async set(key: string, value: string, ttlSeconds = 60): Promise<void> {
    try {
      await this.client.set(key, value, 'EX', ttlSeconds);
    } catch {
      // Fail open on cache error
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.client.del(key);
    } catch {
      // Fail open
    }
  }

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      await this.del(key);
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds = 300): Promise<void> {
    try {
      await this.set(key, JSON.stringify(value), ttlSeconds);
    } catch {
      // Fail open on serialization/cache error
    }
  }

  async getVersion(versionKey: string): Promise<string> {
    const val = await this.get(versionKey);
    return val ?? '0';
  }

  async bumpVersion(versionKey: string): Promise<void> {
    try {
      await this.client.incr(versionKey);
    } catch {
      // Fail open
    }
  }

  /**
   * Stampede-safe read-through cache: coalesces concurrent cold misses in-process
   * and fails open to the loader if Redis is unavailable.
   */
  async remember<T>(key: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T> {
    const cached = await this.getJson<T>(key);
    if (cached !== null) {
      return cached;
    }

    const pending = this.inFlight.get(key);
    if (pending) {
      return (await pending) as T;
    }

    const work = (async () => {
      const result = await loader();
      await this.setJson(key, result, ttlSeconds);
      return result;
    })();

    this.inFlight.set(key, work);
    try {
      return await work;
    } finally {
      this.inFlight.delete(key);
    }
  }

  getUserCatalogVersion(userId: string) {
    return this.getVersion(`v:u:${userId}:cat`);
  }

  invalidateUserCatalog(userId: string) {
    return this.bumpVersion(`v:u:${userId}:cat`);
  }

  getUserExploreMetaVersion(userId: string) {
    return this.getVersion(`v:u:${userId}:exmeta`);
  }

  invalidateUserExploreMeta(userId: string) {
    return this.bumpVersion(`v:u:${userId}:exmeta`);
  }

  getExploreFoodsVersion() {
    return this.getVersion('v:explore:foods');
  }

  invalidateExploreFoods() {
    return this.bumpVersion('v:explore:foods');
  }

  getExploreListsVersion() {
    return this.getVersion('v:explore:lists');
  }

  invalidateExploreLists() {
    return this.bumpVersion('v:explore:lists');
  }

  async onModuleDestroy() {
    this.client.disconnect();
  }
}
