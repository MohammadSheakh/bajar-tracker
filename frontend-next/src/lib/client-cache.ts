'use client';

interface CacheEnvelope<T> {
  data: T;
  updatedAt: number;
  staleAt: number;
}

export interface CacheLookupResult<T> {
  data: T;
  isStale: boolean;
  updatedAt: number;
}

const STORAGE_PREFIX = 'bajar_cache_v1:';
const MAX_LOCAL_AGE_MS = 1000 * 60 * 60 * 24; // 24h persistent hydration bound

export const DEFAULT_LIST_STALE_MS = 30_000;
export const DEFAULT_EXPLORE_STALE_MS = 45_000;
export const DEFAULT_LIBRARY_STALE_MS = 30_000;

export const CACHE_KEYS = {
  lists: 'lists',
  badges: 'badges',
  family: 'family',
  activeListId: 'activeListId',
  listBundle: (listId: string) => `list:${listId}`,
  library: (excludeListId?: string) => `library:${excludeListId || 'all'}`,
  exploreFoods: (category: string, query: string) =>
    `explore:foods:${category.trim().toLowerCase()}:${query.trim().toLowerCase()}`,
  exploreLists: (query: string) => `explore:lists:${query.trim().toLowerCase()}`,
};

class ClientCacheStore {
  private scope = 'anon';
  private memory = new Map<string, CacheEnvelope<unknown>>();

  setScope(userId: string | null) {
    const nextScope = userId || 'anon';
    if (this.scope !== nextScope) {
      this.scope = nextScope;
      this.memory.clear();
    }
  }

  private storageKey(key: string) {
    return `${STORAGE_PREFIX}${this.scope}:${key}`;
  }

  get<T>(key: string): CacheLookupResult<T> | null {
    const fullKey = this.storageKey(key);
    const inMem = this.memory.get(fullKey) as CacheEnvelope<T> | undefined;
    if (inMem) {
      return {
        data: inMem.data,
        isStale: Date.now() >= inMem.staleAt,
        updatedAt: inMem.updatedAt,
      };
    }

    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(fullKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as CacheEnvelope<T>;
      if (!parsed || typeof parsed.updatedAt !== 'number') {
        window.localStorage.removeItem(fullKey);
        return null;
      }
      if (Date.now() - parsed.updatedAt > MAX_LOCAL_AGE_MS) {
        this.memory.set(fullKey, { ...parsed, staleAt: 0 });
        return {
          data: parsed.data,
          isStale: true,
          updatedAt: parsed.updatedAt,
        };
      }
      this.memory.set(fullKey, parsed);
      return {
        data: parsed.data,
        isStale: Date.now() >= parsed.staleAt,
        updatedAt: parsed.updatedAt,
      };
    } catch {
      return null;
    }
  }

  set<T>(key: string, data: T, staleTtlMs = DEFAULT_LIST_STALE_MS): void {
    const now = Date.now();
    const envelope: CacheEnvelope<T> = {
      data,
      updatedAt: now,
      staleAt: now + staleTtlMs,
    };
    const fullKey = this.storageKey(key);
    this.memory.set(fullKey, envelope);

    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(fullKey, JSON.stringify(envelope));
    } catch {
      // Fail open on storage quota errors
    }
  }

  remove(key: string): void {
    const fullKey = this.storageKey(key);
    this.memory.delete(fullKey);
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(fullKey);
    } catch {
      // Fail open
    }
  }

  /**
   * Mark matching cached entries stale without deleting their payload so UI
   * renders immediately on return and revalidates silently in background.
   */
  markStalePrefix(prefix: string): void {
    const scopedPrefix = this.storageKey(prefix);
    this.memory.forEach((env, k) => {
      if (k.startsWith(scopedPrefix)) {
        this.memory.set(k, { ...env, staleAt: 0 });
      }
    });
    if (typeof window === 'undefined') return;
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(scopedPrefix)) {
          const raw = window.localStorage.getItem(k);
          if (!raw) continue;
          try {
            const parsed = JSON.parse(raw) as CacheEnvelope<unknown>;
            window.localStorage.setItem(k, JSON.stringify({ ...parsed, staleAt: 0 }));
          } catch {
            window.localStorage.removeItem(k);
          }
        }
      }
    } catch {
      // Fail open
    }
  }

  clearCurrentScope(): void {
    const scopedPrefix = `${STORAGE_PREFIX}${this.scope}:`;
    for (const k of Array.from(this.memory.keys())) {
      if (k.startsWith(scopedPrefix)) {
        this.memory.delete(k);
      }
    }
    if (typeof window === 'undefined') return;
    try {
      const toDelete: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(scopedPrefix)) {
          toDelete.push(k);
        }
      }
      for (const k of toDelete) {
        window.localStorage.removeItem(k);
      }
    } catch {
      // Fail open
    }
  }
}

export const clientCache = new ClientCacheStore();

