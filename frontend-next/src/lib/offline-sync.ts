'use client';

import { ApiError, api, isOfflineOrServerDown } from '@/lib/api';
import { CACHE_KEYS, DEFAULT_LIST_STALE_MS, clientCache } from '@/lib/client-cache';
import type { BajarList, BajarTaxonomy, BadgeTone, FoodItem, IngredientItem, ItemBadge, ListFamilyShareScope, TaxonomyType } from '@/lib/types';

export type LocalIdKind = 'list' | 'tax' | 'food' | 'ing' | 'badge';

export function makeLocalId(kind: LocalIdKind): string {
  return `local_${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function isLocalId(id?: string | null): boolean {
  return Boolean(id && id.startsWith('local_'));
}

export type SyncOpPayload =
  | {
      kind: 'createBadge';
      tempId: string;
      payload: { name: string; tone?: BadgeTone };
    }
  | { kind: 'deleteBadge'; badgeId: string }
  | {
      kind: 'createList';
      tempId: string;
      payload: {
        name: string;
        description?: string;
        isPublic?: boolean;
        familyShareScope?: ListFamilyShareScope;
        sharedMemberIds?: string[];
        importGroupIds?: string[];
        importFoodIds?: string[];
        importIngredientIds?: string[];
      };
    }
  | {
      kind: 'updateList';
      listId: string;
      payload: {
        name?: string;
        description?: string;
        isPublic?: boolean;
        familyShareScope?: ListFamilyShareScope;
        sharedMemberIds?: string[];
      };
    }
  | { kind: 'deleteList'; listId: string }
  | {
      kind: 'importToList';
      listId: string;
      payload: { groupIds?: string[]; foodIds?: string[]; ingredientIds?: string[] };
    }
  | {
      kind: 'createTaxonomy';
      tempId: string;
      payload: { type: TaxonomyType; name: string; isGeneral?: boolean; listId?: string };
    }
  | { kind: 'deleteTaxonomy'; taxonomyId: string }
  | {
      kind: 'createFood';
      tempId: string;
      payload: {
        name: string;
        notes?: string;
        youtubeUrls?: string[];
        taxonomyId?: string;
        isPublic?: boolean;
        exploreCategory?: string;
        ingredientIds?: string[];
        listId?: string;
      };
    }
  | {
      kind: 'updateFood';
      foodId: string;
      payload: {
        name?: string;
        notes?: string;
        youtubeUrls?: string[];
        taxonomyId?: string | null;
        isPublic?: boolean;
        exploreCategory?: string | null;
        ingredientIds?: string[];
      };
    }
  | { kind: 'deleteFood'; foodId: string }
  | {
      kind: 'createIngredient';
      tempId: string;
      payload: {
        name: string;
        brand?: string;
        qualityNote?: string;
        additionalNote?: string;
        defaultQty?: number;
        unit?: string;
        askingPrice?: number;
        lastPrice?: number;
        isGeneral: boolean;
        taxonomyIds: string[];
        foodIds: string[];
        listId?: string;
        badgeIds?: string[];
      };
    }
  | {
      kind: 'updateIngredient';
      ingredientId: string;
      payload: {
        name?: string;
        brand?: string | null;
        qualityNote?: string | null;
        additionalNote?: string | null;
        defaultQty?: number | null;
        unit?: string | null;
        askingPrice?: number | null;
        lastPrice?: number | null;
        isGeneral?: boolean;
        taxonomyIds?: string[];
        foodIds?: string[];
        badgeIds?: string[];
      };
    }
  | {
      kind: 'updatePrice';
      ingredientId: string;
      payload: { price: number; unit?: string; marketNote?: string };
      localLogId?: string;
    }
  | { kind: 'deletePriceLog'; ingredientId: string; logId: string }
  | { kind: 'deleteIngredient'; ingredientId: string };

export type SyncOp = SyncOpPayload & {
  opId: string;
  createdAt: number;
};

export interface SyncFlushResult {
  syncedCount: number;
  failedCount: number;
  offlineHalted: boolean;
  warnings: string[];
}

export interface SyncSnapshot {
  pendingCount: number;
  syncing: boolean;
}

const OUTBOX_PREFIX = 'bajar_outbox_v1:';
const ID_MAP_PREFIX = 'bajar_id_map_v1:';

interface ListBundleShape {
  taxonomies: BajarTaxonomy[];
  foods: FoodItem[];
  items: IngredientItem[];
}

function makeOpId(): string {
  return `op_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

class OfflineSyncEngine {
  private scope = 'anon';
  private listeners = new Set<(snapshot: SyncSnapshot) => void>();
  private inFlightFlush: Promise<SyncFlushResult> | null = null;
  private syncing = false;

  setScope(userId: string | null) {
    const next = userId || 'anon';
    if (this.scope !== next) {
      this.scope = next;
      this.notify();
    }
  }

  private outboxKey() {
    return `${OUTBOX_PREFIX}${this.scope}`;
  }

  private idMapKey() {
    return `${ID_MAP_PREFIX}${this.scope}`;
  }

  getOutbox(): SyncOp[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(this.outboxKey());
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as SyncOp[]) : [];
    } catch {
      return [];
    }
  }

  private saveOutbox(ops: SyncOp[]) {
    if (typeof window === 'undefined') return;
    try {
      if (ops.length === 0) {
        window.localStorage.removeItem(this.outboxKey());
      } else {
        window.localStorage.setItem(this.outboxKey(), JSON.stringify(ops));
      }
    } catch {
      // Fail open on storage errors
    }
    this.notify();
  }

  getIdMap(): Record<string, string> {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem(this.idMapKey());
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
    } catch {
      return {};
    }
  }

  private saveIdMap(map: Record<string, string>) {
    if (typeof window === 'undefined') return;
    try {
      if (Object.keys(map).length === 0) {
        window.localStorage.removeItem(this.idMapKey());
      } else {
        window.localStorage.setItem(this.idMapKey(), JSON.stringify(map));
      }
    } catch {
      // Fail open
    }
  }

  resolveId(id: string): string {
    const map = this.getIdMap();
    let cur = id;
    let guard = 0;
    while (map[cur] && guard < 10) {
      cur = map[cur];
      guard++;
    }
    return cur;
  }

  getSnapshot(): SyncSnapshot {
    return {
      pendingCount: this.getOutbox().length,
      syncing: this.syncing,
    };
  }

  subscribe(listener: (snapshot: SyncSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  clearCurrentScope() {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(this.outboxKey());
      window.localStorage.removeItem(this.idMapKey());
    } catch {
      // Ignore
    }
    this.syncing = false;
    this.notify();
  }

  /**
   * Append an offline mutation with lossless queue compaction so local create->edit->delete
   * sequences stay clean, atomic, and minimal when replayed.
   */
  enqueue(input: SyncOpPayload): SyncOp | null {
    const op: SyncOp = {
      ...input,
      opId: makeOpId(),
      createdAt: Date.now(),
    };
    let ops = this.getOutbox();

    if (op.kind === 'deletePriceLog') {
      if (isLocalId(op.logId)) {
        const beforeLen = ops.length;
        ops = ops.filter(
          (existing) => !(existing.kind === 'updatePrice' && existing.localLogId === op.logId),
        );
        if (ops.length === beforeLen) {
          ops = ops.map((existing) =>
            existing.kind === 'createIngredient' && existing.tempId === op.ingredientId
              ? { ...existing, payload: { ...existing.payload, lastPrice: undefined } }
              : existing,
          );
        }
        this.saveOutbox(ops);
        return null;
      }
      ops.push(op);
      this.saveOutbox(ops);
      return op;
    }

    if (op.kind === 'deleteIngredient') {
      const targetId = op.ingredientId;
      ops = ops.map((existing) => {
        if (existing.kind === 'createFood' && existing.payload.ingredientIds) {
          return {
            ...existing,
            payload: {
              ...existing.payload,
              ingredientIds: existing.payload.ingredientIds.filter((id) => id !== targetId),
            },
          };
        }
        if (existing.kind === 'updateFood' && existing.payload.ingredientIds) {
          return {
            ...existing,
            payload: {
              ...existing.payload,
              ingredientIds: existing.payload.ingredientIds.filter((id) => id !== targetId),
            },
          };
        }
        return existing;
      });
      if (isLocalId(targetId)) {
        ops = ops.filter(
          (existing) =>
            !(existing.kind === 'createIngredient' && existing.tempId === targetId) &&
            !(existing.kind === 'updateIngredient' && existing.ingredientId === targetId) &&
            !(existing.kind === 'updatePrice' && existing.ingredientId === targetId),
        );
        this.saveOutbox(ops);
        return null;
      }
      ops = ops.filter(
        (existing) =>
          !(existing.kind === 'updateIngredient' && existing.ingredientId === targetId) &&
          !(existing.kind === 'updatePrice' && existing.ingredientId === targetId),
      );
      ops.push(op);
      this.saveOutbox(ops);
      return op;
    }

    if (op.kind === 'deleteFood') {
      const targetId = op.foodId;
      ops = ops.map((existing) => {
        if (existing.kind === 'createIngredient') {
          return {
            ...existing,
            payload: {
              ...existing.payload,
              foodIds: existing.payload.foodIds.filter((id) => id !== targetId),
            },
          };
        }
        if (existing.kind === 'updateIngredient' && existing.payload.foodIds) {
          return {
            ...existing,
            payload: {
              ...existing.payload,
              foodIds: existing.payload.foodIds.filter((id) => id !== targetId),
            },
          };
        }
        return existing;
      });
      if (isLocalId(targetId)) {
        ops = ops.filter(
          (existing) =>
            !(existing.kind === 'createFood' && existing.tempId === targetId) &&
            !(existing.kind === 'updateFood' && existing.foodId === targetId),
        );
        this.saveOutbox(ops);
        return null;
      }
      ops = ops.filter((existing) => !(existing.kind === 'updateFood' && existing.foodId === targetId));
      ops.push(op);
      this.saveOutbox(ops);
      return op;
    }

    if (op.kind === 'deleteTaxonomy') {
      const targetId = op.taxonomyId;
      ops = ops.map((existing) => {
        if (existing.kind === 'createFood' && existing.payload.taxonomyId === targetId) {
          return { ...existing, payload: { ...existing.payload, taxonomyId: undefined } };
        }
        if (existing.kind === 'updateFood' && existing.payload.taxonomyId === targetId) {
          return { ...existing, payload: { ...existing.payload, taxonomyId: null } };
        }
        if (existing.kind === 'createIngredient') {
          return {
            ...existing,
            payload: {
              ...existing.payload,
              taxonomyIds: existing.payload.taxonomyIds.filter((id) => id !== targetId),
            },
          };
        }
        if (existing.kind === 'updateIngredient' && existing.payload.taxonomyIds) {
          return {
            ...existing,
            payload: {
              ...existing.payload,
              taxonomyIds: existing.payload.taxonomyIds.filter((id) => id !== targetId),
            },
          };
        }
        return existing;
      });
      if (isLocalId(targetId)) {
        ops = ops.filter((existing) => !(existing.kind === 'createTaxonomy' && existing.tempId === targetId));
        this.saveOutbox(ops);
        return null;
      }
      ops.push(op);
      this.saveOutbox(ops);
      return op;
    }

    if (op.kind === 'deleteBadge') {
      const targetId = op.badgeId;
      ops = ops.map((existing) => {
        if (existing.kind === 'createIngredient' && existing.payload.badgeIds) {
          return {
            ...existing,
            payload: {
              ...existing.payload,
              badgeIds: existing.payload.badgeIds.filter((id) => id !== targetId),
            },
          };
        }
        if (existing.kind === 'updateIngredient' && existing.payload.badgeIds) {
          return {
            ...existing,
            payload: {
              ...existing.payload,
              badgeIds: existing.payload.badgeIds.filter((id) => id !== targetId),
            },
          };
        }
        return existing;
      });
      if (isLocalId(targetId)) {
        ops = ops.filter((existing) => !(existing.kind === 'createBadge' && existing.tempId === targetId));
        this.saveOutbox(ops);
        return null;
      }
      ops.push(op);
      this.saveOutbox(ops);
      return op;
    }

    if (op.kind === 'deleteList') {
      const targetId = op.listId;
      if (isLocalId(targetId)) {
        ops = ops.filter((existing) => {
          if (existing.kind === 'createList' && existing.tempId === targetId) return false;
          if ((existing.kind === 'updateList' || existing.kind === 'importToList') && existing.listId === targetId) {
            return false;
          }
          if (
            (existing.kind === 'createTaxonomy' ||
              existing.kind === 'createFood' ||
              existing.kind === 'createIngredient') &&
            existing.payload.listId === targetId
          ) {
            return false;
          }
          return true;
        });
        this.saveOutbox(ops);
        return null;
      }
      ops = ops.filter(
        (existing) =>
          !((existing.kind === 'updateList' || existing.kind === 'importToList') && existing.listId === targetId),
      );
      ops.push(op);
      this.saveOutbox(ops);
      return op;
    }

    if (op.kind === 'updateList') {
      const createIdx = ops.findIndex((e) => e.kind === 'createList' && e.tempId === op.listId);
      if (createIdx >= 0) {
        const existing = ops[createIdx];
        if (existing.kind === 'createList') {
          ops[createIdx] = {
            ...existing,
            payload: {
              ...existing.payload,
              ...(op.payload.name !== undefined ? { name: op.payload.name } : {}),
              ...(op.payload.description !== undefined ? { description: op.payload.description } : {}),
              ...(op.payload.isPublic !== undefined ? { isPublic: op.payload.isPublic } : {}),
              ...(op.payload.familyShareScope !== undefined
                ? { familyShareScope: op.payload.familyShareScope }
                : {}),
              ...(op.payload.sharedMemberIds !== undefined
                ? { sharedMemberIds: op.payload.sharedMemberIds }
                : {}),
            },
          };
          this.saveOutbox(ops);
          return ops[createIdx];
        }
      }
    }

    if (op.kind === 'updateFood') {
      const createIdx = ops.findIndex((e) => e.kind === 'createFood' && e.tempId === op.foodId);
      if (createIdx >= 0) {
        const existing = ops[createIdx];
        if (existing.kind === 'createFood') {
          ops[createIdx] = {
            ...existing,
            payload: {
              ...existing.payload,
              ...(op.payload.name !== undefined ? { name: op.payload.name } : {}),
              ...(op.payload.notes !== undefined ? { notes: op.payload.notes } : {}),
              ...(op.payload.youtubeUrls !== undefined ? { youtubeUrls: op.payload.youtubeUrls } : {}),
              ...(op.payload.taxonomyId !== undefined
                ? { taxonomyId: op.payload.taxonomyId || undefined }
                : {}),
              ...(op.payload.isPublic !== undefined ? { isPublic: op.payload.isPublic } : {}),
              ...(op.payload.exploreCategory !== undefined
                ? { exploreCategory: op.payload.exploreCategory || undefined }
                : {}),
              ...(op.payload.ingredientIds !== undefined
                ? { ingredientIds: op.payload.ingredientIds }
                : {}),
            },
          };
          this.saveOutbox(ops);
          return ops[createIdx];
        }
      }
    }

    if (op.kind === 'updateIngredient') {
      const createIdx = ops.findIndex(
        (e) => e.kind === 'createIngredient' && e.tempId === op.ingredientId,
      );
      if (createIdx >= 0) {
        const existing = ops[createIdx];
        if (existing.kind === 'createIngredient') {
          ops[createIdx] = {
            ...existing,
            payload: {
              ...existing.payload,
              ...(op.payload.name !== undefined ? { name: op.payload.name } : {}),
              ...(op.payload.brand !== undefined ? { brand: op.payload.brand || undefined } : {}),
              ...(op.payload.qualityNote !== undefined
                ? { qualityNote: op.payload.qualityNote || undefined }
                : {}),
              ...(op.payload.additionalNote !== undefined
                ? { additionalNote: op.payload.additionalNote || undefined }
                : {}),
              ...(op.payload.defaultQty !== undefined
                ? { defaultQty: op.payload.defaultQty ?? undefined }
                : {}),
              ...(op.payload.unit !== undefined
                ? { unit: op.payload.unit || undefined }
                : {}),
              ...(op.payload.askingPrice !== undefined
                ? { askingPrice: op.payload.askingPrice ?? undefined }
                : {}),
              ...(op.payload.lastPrice !== undefined
                ? { lastPrice: op.payload.lastPrice ?? undefined }
                : {}),
              ...(op.payload.isGeneral !== undefined ? { isGeneral: op.payload.isGeneral } : {}),
              ...(op.payload.taxonomyIds !== undefined ? { taxonomyIds: op.payload.taxonomyIds } : {}),
              ...(op.payload.foodIds !== undefined ? { foodIds: op.payload.foodIds } : {}),
              ...(op.payload.badgeIds !== undefined ? { badgeIds: op.payload.badgeIds } : {}),
            },
          };
          this.saveOutbox(ops);
          return ops[createIdx];
        }
      }
    }

    if (op.kind === 'updatePrice') {
      const createIdx = ops.findIndex(
        (e) => e.kind === 'createIngredient' && e.tempId === op.ingredientId,
      );
      if (createIdx >= 0) {
        const existing = ops[createIdx];
        if (existing.kind === 'createIngredient') {
          ops[createIdx] = {
            ...existing,
            payload: {
              ...existing.payload,
              lastPrice: op.payload.price,
              unit: op.payload.unit ?? existing.payload.unit,
            },
          };
          this.saveOutbox(ops);
          return ops[createIdx];
        }
      }
    }

    ops.push(op);
    this.saveOutbox(ops);
    return op;
  }

  private migrateCachedBadgeId(tempId: string, realBadge: ItemBadge) {
    const cachedBadges = clientCache.get<ItemBadge[]>(CACHE_KEYS.badges);
    if (cachedBadges?.data) {
      const next = cachedBadges.data.map((b) => (b.id === tempId ? realBadge : b));
      clientCache.set(CACHE_KEYS.badges, next, DEFAULT_LIST_STALE_MS);
    }
  }

  private migrateCachedListId(tempId: string, realId: string) {
    const cachedLists = clientCache.get<BajarList[]>(CACHE_KEYS.lists);
    if (cachedLists?.data) {
      clientCache.set(
        CACHE_KEYS.lists,
        cachedLists.data.map((l) => (l.id === tempId ? { ...l, id: realId } : l)),
        DEFAULT_LIST_STALE_MS,
      );
    }
    const cachedBundle = clientCache.get<ListBundleShape>(CACHE_KEYS.listBundle(tempId));
    if (cachedBundle?.data) {
      clientCache.set(CACHE_KEYS.listBundle(realId), cachedBundle.data, DEFAULT_LIST_STALE_MS);
      clientCache.remove(CACHE_KEYS.listBundle(tempId));
    }
    const activeCached = clientCache.get<string>(CACHE_KEYS.activeListId);
    if (activeCached?.data === tempId) {
      clientCache.set(CACHE_KEYS.activeListId, realId, 1000 * 60 * 60 * 24);
    }
  }

  private async executeOp(op: SyncOp, idMap: Record<string, string>): Promise<void> {
    const resId = (id: string) => {
      let cur = id;
      let guard = 0;
      while (idMap[cur] && guard < 10) {
        cur = idMap[cur];
        guard++;
      }
      return cur;
    };
    const resArr = (ids?: string[]) => (ids ? ids.map(resId).filter((id) => !isLocalId(id)) : undefined);

    switch (op.kind) {
      case 'createBadge': {
        const created = await api.createBadge(op.payload);
        idMap[op.tempId] = created.id;
        this.saveIdMap(idMap);
        this.migrateCachedBadgeId(op.tempId, created);
        return;
      }
      case 'deleteBadge': {
        await api.deleteBadge(resId(op.badgeId));
        return;
      }
      case 'createList': {
        const created = await api.createList({
          ...op.payload,
          importGroupIds: resArr(op.payload.importGroupIds),
          importFoodIds: resArr(op.payload.importFoodIds),
          importIngredientIds: resArr(op.payload.importIngredientIds),
        });
        idMap[op.tempId] = created.id;
        this.saveIdMap(idMap);
        this.migrateCachedListId(op.tempId, created.id);
        return;
      }
      case 'updateList': {
        await api.updateList(resId(op.listId), op.payload);
        return;
      }
      case 'deleteList': {
        await api.deleteList(resId(op.listId));
        return;
      }
      case 'importToList': {
        await api.importToList(resId(op.listId), {
          groupIds: resArr(op.payload.groupIds),
          foodIds: resArr(op.payload.foodIds),
          ingredientIds: resArr(op.payload.ingredientIds),
        });
        return;
      }
      case 'createTaxonomy': {
        const created = await api.createTaxonomy({
          ...op.payload,
          listId: op.payload.listId ? resId(op.payload.listId) : undefined,
        });
        idMap[op.tempId] = created.id;
        this.saveIdMap(idMap);
        return;
      }
      case 'deleteTaxonomy': {
        await api.deleteTaxonomy(resId(op.taxonomyId));
        return;
      }
      case 'createFood': {
        const taxId = op.payload.taxonomyId ? resId(op.payload.taxonomyId) : undefined;
        const created = await api.createFood({
          ...op.payload,
          taxonomyId: taxId && !isLocalId(taxId) ? taxId : undefined,
          listId: op.payload.listId ? resId(op.payload.listId) : undefined,
          ingredientIds: resArr(op.payload.ingredientIds),
        });
        idMap[op.tempId] = created.id;
        this.saveIdMap(idMap);
        return;
      }
      case 'updateFood': {
        const taxId =
          op.payload.taxonomyId === null
            ? null
            : op.payload.taxonomyId
              ? resId(op.payload.taxonomyId)
              : undefined;
        await api.updateFood(resId(op.foodId), {
          ...op.payload,
          taxonomyId: taxId && isLocalId(taxId) ? undefined : taxId,
          ingredientIds: resArr(op.payload.ingredientIds),
        });
        return;
      }
      case 'deleteFood': {
        await api.deleteFood(resId(op.foodId));
        return;
      }
      case 'createIngredient': {
        const created = await api.createIngredient({
          ...op.payload,
          listId: op.payload.listId ? resId(op.payload.listId) : undefined,
          badgeIds: resArr(op.payload.badgeIds) || [],
          taxonomyIds: resArr(op.payload.taxonomyIds) || [],
          foodIds: resArr(op.payload.foodIds) || [],
        });
        idMap[op.tempId] = created.id;
        this.saveIdMap(idMap);
        return;
      }
      case 'updateIngredient': {
        await api.updateIngredient(resId(op.ingredientId), {
          ...op.payload,
          badgeIds: resArr(op.payload.badgeIds),
          taxonomyIds: resArr(op.payload.taxonomyIds),
          foodIds: resArr(op.payload.foodIds),
        });
        return;
      }
      case 'updatePrice': {
        await api.updatePrice(resId(op.ingredientId), op.payload);
        return;
      }
      case 'deletePriceLog': {
        if (!isLocalId(op.logId)) {
          await api.deletePriceLog(resId(op.ingredientId), op.logId);
        }
        return;
      }
      case 'deleteIngredient': {
        await api.deleteIngredient(resId(op.ingredientId));
        return;
      }
    }
  }

  /**
   * Sequentially replay pending offline mutations with per-operation checkpoints.
   * Stops immediately without data loss if connection drops mid-sync.
   */
  flush(): Promise<SyncFlushResult> {
    if (this.inFlightFlush) {
      return this.inFlightFlush;
    }

    this.inFlightFlush = (async (): Promise<SyncFlushResult> => {
      const initialOps = this.getOutbox();
      if (initialOps.length === 0) {
        return { syncedCount: 0, failedCount: 0, offlineHalted: false, warnings: [] };
      }

      this.syncing = true;
      this.notify();

      let syncedCount = 0;
      let failedCount = 0;
      let offlineHalted = false;
      const warnings: string[] = [];
      const idMap = this.getIdMap();

      try {
        while (true) {
          const queue = this.getOutbox();
          if (queue.length === 0) break;
          const head = queue[0];

          try {
            await this.executeOp(head, idMap);
            const remaining = this.getOutbox().slice(1);
            this.saveOutbox(remaining);
            syncedCount++;
          } catch (err: any) {
            if (err instanceof ApiError && err.status === 401) {
              throw err;
            }
            if (isOfflineOrServerDown(err)) {
              offlineHalted = true;
              break;
            }
            // Non-retryable 4xx/validation conflict: skip poisoned entry so queue never deadlocks.
            const remaining = this.getOutbox().slice(1);
            this.saveOutbox(remaining);
            failedCount++;
            warnings.push(`Could not sync ${head.kind}: ${err?.message || 'rejected by server'}`);
          }
        }

        if (this.getOutbox().length === 0) {
          this.saveIdMap({});
          clientCache.markStalePrefix('list:');
          clientCache.markStalePrefix(CACHE_KEYS.lists);
          clientCache.markStalePrefix('library:');
          clientCache.markStalePrefix('explore:');
        }

        return { syncedCount, failedCount, offlineHalted, warnings };
      } finally {
        this.syncing = false;
        this.inFlightFlush = null;
        this.notify();
      }
    })();

    return this.inFlightFlush;
  }
}

export const offlineSync = new OfflineSyncEngine();

