'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Copy, Download, Globe, LogOut, Pencil, Plus, RefreshCw, Search, Share2, Trash2, Users, WifiOff, X } from 'lucide-react';
import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog';
import { FamilySettingsSection } from '@/components/family-settings-section';
import { GoogleSignInButton } from '@/components/google-sign-in-button';
import { ExploreView } from '@/components/explore-view';
import { InfiniteScrollDock } from '@/components/infinite-scroll-dock';
import { IngredientFormFields } from '@/components/ingredient-form-fields';
import {
  BadgeFilterDropdown,
  ItemBadgePill,
  resolveItemBadges,
} from '@/components/item-badge';
import {
  OptionStrip,
  type OptionsLayoutMode,
  readSavedOptionsLayout,
  saveOptionsLayout,
} from '@/components/option-strip';
import { PwaInstallButton } from '@/components/pwa-install-button';
import { StarRatingSummary } from '@/components/star-rating';
import { YoutubeRecipeField } from '@/components/youtube-recipe-field';
import { YoutubeRecipePreview } from '@/components/youtube-recipe-preview';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { ApiError, api, getStoredToken, getStoredUser, isOfflineOrServerDown } from '@/lib/api';
import {
  CACHE_KEYS,
  DEFAULT_LIBRARY_STALE_MS,
  DEFAULT_LIST_STALE_MS,
  clientCache,
} from '@/lib/client-cache';
import { formatPrice } from '@/lib/format';
import { type SyncSnapshot, isLocalId, makeLocalId, offlineSync } from '@/lib/offline-sync';
import { ListImportPicker } from '@/components/list-import-picker';
import { ListSharingFields } from '@/components/list-sharing-fields';
import type { AuthUser, BajarList, BajarTaxonomy, BadgeTone, FamilyMember, FamilyOverview, FoodItem, ImportLibraryList, IngredientItem, ItemBadge, ListFamilyShareScope, PriceLog, TaxonomyType } from '@/lib/types';

type DrawerMode =
  | null
  | 'list'
  | 'editList'
  | 'importToList'
  | 'ingredient'
  | 'taxonomy'
  | 'food'
  | 'editFood'
  | 'assignFood'
  | 'shareFood'
  | 'itemDetail';

type DeleteTarget =
  | { kind: 'list'; list: BajarList }
  | { kind: 'group'; group: BajarTaxonomy }
  | { kind: 'food'; food: FoodItem }
  | { kind: 'item'; item: IngredientItem }
  | { kind: 'priceLog'; item: IngredientItem; log: PriceLog }
  | { kind: 'badge'; badge: ItemBadge }
  | { kind: 'familyMember'; member: FamilyMember };

interface ListCacheBundle {
  taxonomies: BajarTaxonomy[];
  foods: FoodItem[];
  items: IngredientItem[];
}

const MY_PAGE_SIZE = 10;
const EMPTY_FAMILY: FamilyOverview = { members: [], incoming: [], outgoing: [] };

export default function BajarApp() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [lists, setLists] = useState<BajarList[]>([]);
  const [activeListId, setActiveListId] = useState<string>('');
  const [taxonomies, setTaxonomies] = useState<BajarTaxonomy[]>([]);
  const [foods, setFoods] = useState<FoodItem[]>([]);
  const [items, setItems] = useState<IngredientItem[]>([]);
  const [badges, setBadges] = useState<ItemBadge[]>([]);
  const [family, setFamily] = useState<FamilyOverview>(EMPTY_FAMILY);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [viewMode, setViewMode] = useState<'my' | 'explore' | 'settings'>('my');
  const [optionsLayout, setOptionsLayout] = useState<OptionsLayoutMode>('wrap');

  useEffect(() => {
    setOptionsLayout(readSavedOptionsLayout());
  }, []);
  const [query, setQuery] = useState('');
  const [exploreQuery, setExploreQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('ALL');
  const [badgeFilter, setBadgeFilter] = useState<string>('ALL');
  const [myStartPage, setMyStartPage] = useState(1);
  const [myEndPage, setMyEndPage] = useState(1);
  const [drawerMode, setDrawerMode] = useState<DrawerMode>(null);
  const [selectedItem, setSelectedItem] = useState<IngredientItem | null>(null);
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [selectedList, setSelectedList] = useState<BajarList | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [syncState, setSyncState] = useState<SyncSnapshot>({ pendingCount: 0, syncing: false });
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // List create / edit form state
  const [listName, setListName] = useState('');
  const [listDescription, setListDescription] = useState('');
  const [listIsPublic, setListIsPublic] = useState(false);
  const [listFamilyScope, setListFamilyScope] = useState<ListFamilyShareScope>('NONE');
  const [listSharedMemberIds, setListSharedMemberIds] = useState<string[]>([]);

  // Create ingredient form state
  const [ingName, setIngName] = useState('');
  const [ingBrand, setIngBrand] = useState('');
  const [ingNote, setIngNote] = useState('');
  const [ingAdditionalNote, setIngAdditionalNote] = useState('');
  const [ingQty, setIngQty] = useState('');
  const [ingUnit, setIngUnit] = useState('');
  const [ingAskingPrice, setIngAskingPrice] = useState('');
  const [ingPrice, setIngPrice] = useState('');
  const [ingGeneral, setIngGeneral] = useState(true);
  const [ingBadgeIds, setIngBadgeIds] = useState<string[]>([]);
  const [ingTaxIds, setIngTaxIds] = useState<string[]>([]);
  const [ingFoodIds, setIngFoodIds] = useState<string[]>([]);

  // Taxonomy form state
  const [taxType, setTaxType] = useState<TaxonomyType>('CATEGORY');
  const [taxName, setTaxName] = useState('');

  // Food create / edit / assign state
  const [foodName, setFoodName] = useState('');
  const [foodNotes, setFoodNotes] = useState('');
  const [foodYoutubeUrls, setFoodYoutubeUrls] = useState<string[]>([]);
  const [foodTaxId, setFoodTaxId] = useState('');
  const [foodIsPublic, setFoodIsPublic] = useState(false);
  const [foodExploreCategory, setFoodExploreCategory] = useState('');
  const [foodAssignIds, setFoodAssignIds] = useState<string[]>([]);
  const [assignQuery, setAssignQuery] = useState('');

  // Share state
  const [copiedShare, setCopiedShare] = useState(false);

  // Item detail / price update state
  const [itemTab, setItemTab] = useState<'price' | 'details'>('price');
  const [newPrice, setNewPrice] = useState('');
  const [newMarketNote, setNewMarketNote] = useState('');
  const [editIngName, setEditIngName] = useState('');
  const [editIngBrand, setEditIngBrand] = useState('');
  const [editIngNote, setEditIngNote] = useState('');
  const [editIngAdditionalNote, setEditIngAdditionalNote] = useState('');
  const [editIngQty, setEditIngQty] = useState('');
  const [editIngUnit, setEditIngUnit] = useState('');
  const [editIngAskingPrice, setEditIngAskingPrice] = useState('');
  const [editIngBuyingPrice, setEditIngBuyingPrice] = useState('');
  const [editIngGeneral, setEditIngGeneral] = useState(true);
  const [editIngBadgeIds, setEditIngBadgeIds] = useState<string[]>([]);
  const [editIngTaxIds, setEditIngTaxIds] = useState<string[]>([]);

  const activeListIdRef = useRef<string>('');
  const taxonomiesRef = useRef<BajarTaxonomy[]>([]);
  const foodsRef = useRef<FoodItem[]>([]);
  const itemsRef = useRef<IngredientItem[]>([]);
  const badgesRef = useRef<ItemBadge[]>([]);
  const filterByListRef = useRef<Record<string, string>>({});
  const loadSeqRef = useRef(0);

  const normalizeCachedItem = (raw: IngredientItem): IngredientItem => {
    const legacy = raw as IngredientItem & { badgeId?: string | null; badge?: ItemBadge | null };
    const badges = Array.isArray(raw.badges)
      ? raw.badges
      : legacy.badge
        ? [legacy.badge]
        : [];
    const badgeIds = Array.isArray(raw.badgeIds)
      ? raw.badgeIds
      : legacy.badgeId
        ? [legacy.badgeId]
        : badges.map((b) => b.id).filter(Boolean);
    return {
      ...raw,
      badgeIds,
      badges,
      taxonomyIds: Array.isArray(raw.taxonomyIds) ? raw.taxonomyIds : [],
      foodIds: Array.isArray(raw.foodIds) ? raw.foodIds : [],
      priceHistory: Array.isArray(raw.priceHistory) ? raw.priceHistory : [],
    };
  };

  const setListBundleState = useCallback((targetListId: string, bundle: ListCacheBundle, persist = true) => {
    const normalizedItems = (bundle.items || []).map(normalizeCachedItem);
    taxonomiesRef.current = bundle.taxonomies || [];
    foodsRef.current = bundle.foods || [];
    itemsRef.current = normalizedItems;
    setTaxonomies(taxonomiesRef.current);
    setFoods(foodsRef.current);
    setItems(normalizedItems);
    if (persist && targetListId) {
      clientCache.set(
        CACHE_KEYS.listBundle(targetListId),
        { taxonomies: taxonomiesRef.current, foods: foodsRef.current, items: normalizedItems },
        DEFAULT_LIST_STALE_MS,
      );
    }
  }, []);

  const mutateItems = useCallback((updater: (prev: IngredientItem[]) => IngredientItem[]) => {
    const next = updater(itemsRef.current);
    itemsRef.current = next;
    setItems(next);
    const listId = activeListIdRef.current;
    if (listId) {
      clientCache.set<ListCacheBundle>(
        CACHE_KEYS.listBundle(listId),
        { taxonomies: taxonomiesRef.current, foods: foodsRef.current, items: next },
        DEFAULT_LIST_STALE_MS,
      );
      clientCache.markStalePrefix('library:');
      clientCache.markStalePrefix('explore:');
      clientCache.markStalePrefix(CACHE_KEYS.lists);
    }
  }, []);

  const mutateFoods = useCallback((updater: (prev: FoodItem[]) => FoodItem[]) => {
    const next = updater(foodsRef.current);
    foodsRef.current = next;
    setFoods(next);
    const listId = activeListIdRef.current;
    if (listId) {
      clientCache.set<ListCacheBundle>(
        CACHE_KEYS.listBundle(listId),
        { taxonomies: taxonomiesRef.current, foods: next, items: itemsRef.current },
        DEFAULT_LIST_STALE_MS,
      );
      clientCache.markStalePrefix('library:');
      clientCache.markStalePrefix('explore:foods:');
      clientCache.markStalePrefix(CACHE_KEYS.lists);
    }
  }, []);

  const mutateTaxonomies = useCallback((updater: (prev: BajarTaxonomy[]) => BajarTaxonomy[]) => {
    const next = updater(taxonomiesRef.current);
    taxonomiesRef.current = next;
    setTaxonomies(next);
    const listId = activeListIdRef.current;
    if (listId) {
      clientCache.set<ListCacheBundle>(
        CACHE_KEYS.listBundle(listId),
        { taxonomies: next, foods: foodsRef.current, items: itemsRef.current },
        DEFAULT_LIST_STALE_MS,
      );
      clientCache.markStalePrefix('library:');
      clientCache.markStalePrefix('explore:lists:');
      clientCache.markStalePrefix(CACHE_KEYS.lists);
    }
  }, []);

  const setBadgesState = useCallback((next: ItemBadge[], persist = true) => {
    badgesRef.current = next;
    setBadges(next);
    if (persist) {
      clientCache.set(CACHE_KEYS.badges, next, DEFAULT_LIST_STALE_MS);
    }
  }, []);

  const mutateBadges = useCallback(
    (updater: (prev: ItemBadge[]) => ItemBadge[]) => {
      const next = updater(badgesRef.current);
      setBadgesState(next, true);
    },
    [setBadgesState],
  );

  const handleSessionReset = useCallback((err?: unknown) => {
    if (err instanceof ApiError && err.status === 401) {
      offlineSync.clearCurrentScope();
      offlineSync.setScope(null);
      clientCache.clearCurrentScope();
      clientCache.setScope(null);
      activeListIdRef.current = '';
      setUser(null);
      setLists([]);
      setActiveListId('');
      taxonomiesRef.current = [];
      foodsRef.current = [];
      itemsRef.current = [];
      badgesRef.current = [];
      setTaxonomies([]);
      setFoods([]);
      setItems([]);
      setBadges([]);
      setFamily(EMPTY_FAMILY);
      setBadgeFilter('ALL');
      setDrawerMode(null);
      return true;
    }
    return false;
  }, []);

  const resolveTargetListId = (listData: BajarList[], preferredListId?: string) => {
    if (preferredListId && listData.some((l) => l.id === preferredListId)) return preferredListId;
    if (activeListIdRef.current && listData.some((l) => l.id === activeListIdRef.current)) {
      return activeListIdRef.current;
    }
    return listData.find((l) => l.isDefault)?.id || listData[0]?.id || '';
  };

  const refreshFamily = useCallback(async (force = false) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const cached = force ? null : clientCache.get<FamilyOverview>(CACHE_KEYS.family);
    if (cached && !cached.isStale) {
      setFamily(cached.data);
      return;
    }
    try {
      const data = await api.getFamily();
      setFamily(data);
      clientCache.set(CACHE_KEYS.family, data, DEFAULT_LIST_STALE_MS);
    } catch {
      // Non-blocking: UI falls back gracefully to cached family state
    }
  }, []);

  const loadAll = useCallback(
    async (preferredListId?: string, options?: { force?: boolean; fromSync?: boolean }) => {
      const force = Boolean(options?.force);
      const hasPending = !options?.fromSync && offlineSync.getOutbox().length > 0;
      const reqSeq = ++loadSeqRef.current;
      setError(null);

      const cachedLists = force && !hasPending ? null : clientCache.get<BajarList[]>(CACHE_KEYS.lists);
      const cachedBadges = force && !hasPending ? null : clientCache.get<ItemBadge[]>(CACHE_KEYS.badges);
      const cachedFamily = force && !hasPending ? null : clientCache.get<FamilyOverview>(CACHE_KEYS.family);
      const cachedPrefId = preferredListId || activeListIdRef.current || clientCache.get<string>(CACHE_KEYS.activeListId)?.data || '';
      const warmListId = cachedLists?.data?.length
        ? resolveTargetListId(cachedLists.data, cachedPrefId)
        : cachedPrefId;
      const cachedBundle =
        (!force || hasPending) && warmListId
          ? clientCache.get<ListCacheBundle>(CACHE_KEYS.listBundle(warmListId))
          : null;

      if (cachedLists?.data?.length) {
        setLists(cachedLists.data);
      }
      if (cachedBadges?.data) {
        setBadgesState(cachedBadges.data, false);
      }
      if (cachedFamily?.data) {
        setFamily(cachedFamily.data);
      }

      if (cachedBundle && warmListId) {
        activeListIdRef.current = warmListId;
        setActiveListId(warmListId);
        setListBundleState(warmListId, cachedBundle.data, false);
        setLoading(false);
        if (
          hasPending ||
          ((!cachedLists || !cachedLists.isStale) &&
            !cachedBundle.isStale &&
            cachedBadges &&
            !cachedBadges.isStale &&
            cachedFamily &&
            !cachedFamily.isStale)
        ) {
          return;
        }
      } else if (hasPending) {
        if (warmListId) {
          activeListIdRef.current = warmListId;
          setActiveListId(warmListId);
          setListBundleState(warmListId, { taxonomies: [], foods: [], items: [] }, false);
        }
        setLoading(false);
        return;
      } else {
        setLoading(true);
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setIsOffline(true);
        setLoading(false);
        return;
      }

      void refreshFamily(force);

      try {
        const listData =
          cachedLists && !cachedLists.isStale && !force
            ? cachedLists.data
            : await api.getLists();
        if (reqSeq !== loadSeqRef.current) return;

        setIsOffline(false);
        setLists(listData);
        clientCache.set(CACHE_KEYS.lists, listData, DEFAULT_LIST_STALE_MS);

        const currentId = resolveTargetListId(listData, preferredListId);
        activeListIdRef.current = currentId;
        setActiveListId(currentId);
        if (currentId) {
          clientCache.set(CACHE_KEYS.activeListId, currentId, 1000 * 60 * 60 * 24);
        }

        if (!currentId) {
          setListBundleState('', { taxonomies: [], foods: [], items: [] }, false);
          return;
        }

        const freshBundleHit = force
          ? null
          : clientCache.get<ListCacheBundle>(CACHE_KEYS.listBundle(currentId));
        if (freshBundleHit) {
          setListBundleState(currentId, freshBundleHit.data, false);
          setLoading(false);
          if (!freshBundleHit.isStale && cachedBadges && !cachedBadges.isStale) return;
        }

        const [taxData, foodData, ingData, badgeData] = await Promise.all([
          api.getTaxonomies(currentId),
          api.getFoods(currentId),
          api.getIngredients(currentId),
          cachedBadges && !cachedBadges.isStale && !force
            ? Promise.resolve(cachedBadges.data)
            : api.getBadges(),
        ]);
        if (reqSeq !== loadSeqRef.current) return;

        setBadgesState(badgeData, true);
        setListBundleState(currentId, { taxonomies: taxData, foods: foodData, items: ingData });
      } catch (err: any) {
        if (reqSeq !== loadSeqRef.current) return;
        if (isOfflineOrServerDown(err)) {
          setIsOffline(true);
          if (!cachedBundle) {
            setError('Server unreachable and no offline data saved for this list yet.');
          }
          return;
        }
        if (!handleSessionReset(err) && !cachedBundle) {
          setError(err?.message || 'Unable to load your items. Check your connection and retry.');
        }
      } finally {
        if (reqSeq === loadSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [handleSessionReset, setBadgesState, setListBundleState],
  );

  const syncNow = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOffline(true);
      return;
    }
    try {
      const res = await offlineSync.flush();
      if (res.offlineHalted) {
        setIsOffline(true);
        return;
      }
      setIsOffline(false);
      if (res.syncedCount > 0 || res.failedCount > 0) {
        const resolvedActiveId = activeListIdRef.current
          ? offlineSync.resolveId(activeListIdRef.current)
          : undefined;
        setActiveFilter((prev) => offlineSync.resolveId(prev));
        await loadAll(resolvedActiveId, { force: true, fromSync: true });

        if (res.warnings.length > 0) {
          setSyncNotice(
            `Synced ${res.syncedCount} change(s); ${res.failedCount} skipped (${res.warnings[0]}).`,
          );
        } else if (res.syncedCount > 0) {
          setSyncNotice(
            `Synced ${res.syncedCount} offline ${res.syncedCount === 1 ? 'change' : 'changes'} to server.`,
          );
        }
      }
    } catch (err: any) {
      handleSessionReset(err);
    }
  }, [handleSessionReset, loadAll]);

  useEffect(() => {
    return offlineSync.subscribe(setSyncState);
  }, []);

  useEffect(() => {
    if (!user) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOffline(true);
    }

    const onOnline = () => {
      setIsOffline(false);
      void syncNow();
    };
    const onOffline = () => {
      setIsOffline(true);
    };
    const onResume = () => {
      if (document.visibilityState !== 'visible') return;
      if (offlineSync.getOutbox().length > 0) {
        void syncNow();
      } else if (navigator.onLine !== false) {
        void loadAll(activeListIdRef.current);
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('focus', onResume);
    document.addEventListener('visibilitychange', onResume);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('focus', onResume);
      document.removeEventListener('visibilitychange', onResume);
    };
  }, [user, syncNow]);

  useEffect(() => {
    if (!user || syncState.pendingCount === 0) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncNow();
      }
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [user, syncState.pendingCount, syncNow]);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }

    const cachedUser = getStoredUser();
    if (cachedUser) {
      clientCache.setScope(cachedUser.id);
      offlineSync.setScope(cachedUser.id);
      setUser(cachedUser);
      setAuthChecking(false);
      void loadAll();
    }

    api
      .getMe()
      .then(async (me) => {
        clientCache.setScope(me.id);
        offlineSync.setScope(me.id);
        setUser(me);
        setIsOffline(false);
        if (offlineSync.getOutbox().length > 0) {
          await syncNow();
        } else {
          await loadAll();
        }
      })
      .catch((err) => {
        if (isOfflineOrServerDown(err)) {
          setIsOffline(true);
          if (!cachedUser) {
            setAuthError('Server is offline. Connect once to initialize your offline session.');
          }
          return;
        }
        offlineSync.clearCurrentScope();
        offlineSync.setScope(null);
        clientCache.clearCurrentScope();
        clientCache.setScope(null);
        api.logout();
        setUser(null);
      })
      .finally(() => {
        setAuthChecking(false);
      });
  }, [loadAll, syncNow]);

  const handleGoogleCredential = async (idToken: string) => {
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const res = await api.loginWithGoogle(idToken);
      clientCache.setScope(res.user.id);
      offlineSync.setScope(res.user.id);
      setUser(res.user);
      setIsOffline(false);
      await loadAll(undefined, { force: true });
    } catch (err: any) {
      setAuthError(err?.message || 'Google sign-in failed. Try again.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = () => {
    offlineSync.clearCurrentScope();
    offlineSync.setScope(null);
    clientCache.clearCurrentScope();
    clientCache.setScope(null);
    api.logout();
    activeListIdRef.current = '';
    setUser(null);
    setIsOffline(false);
    setSyncNotice(null);
    setLists([]);
    setActiveListId('');
    taxonomiesRef.current = [];
    foodsRef.current = [];
    itemsRef.current = [];
    badgesRef.current = [];
    setTaxonomies([]);
    setFoods([]);
    setItems([]);
    setBadges([]);
    setFamily(EMPTY_FAMILY);
    setBadgeFilter('ALL');
    setDrawerMode(null);
    setSelectedItem(null);
    setSelectedFood(null);
    setSelectedList(null);
    setError(null);
  };

  const activeList = useMemo(() => lists.find((l) => l.id === activeListId) || null, [lists, activeListId]);
  const activeFood = useMemo(() => foods.find((f) => f.id === activeFilter) || null, [foods, activeFilter]);
  const activeGroup = useMemo(
    () => taxonomies.find((t) => !t.isGeneral && t.id === activeFilter) || null,
    [taxonomies, activeFilter],
  );

  const baseFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesFilter = activeFood
        ? item.foodIds.includes(activeFood.id) || item.scopedFoodId === activeFood.id
        : !item.scopedFoodId &&
        (activeFilter === 'ALL' ||
          (activeFilter === 'GENERAL' && item.isGeneral && item.taxonomyIds.length === 0) ||
          item.taxonomyIds.includes(activeFilter));
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.brand?.toLowerCase().includes(q) ||
        item.qualityNote?.toLowerCase().includes(q) ||
        item.additionalNote?.toLowerCase().includes(q);
      return matchesFilter && matchesQuery;
    });
  }, [items, activeFilter, activeFood, query]);

  const filtered = useMemo(() => {
    if (badgeFilter === 'ALL') return baseFiltered;
    if (badgeFilter === 'NONE') {
      return baseFiltered.filter((item) => resolveItemBadges(item, badges).length === 0);
    }
    return baseFiltered.filter((item) => resolveItemBadges(item, badges).some((b) => b.id === badgeFilter));
  }, [baseFiltered, badgeFilter, badges]);

  useEffect(() => {
    setMyStartPage(1);
    setMyEndPage(1);
  }, [activeFilter, badgeFilter, query, viewMode]);

  const myTotalPages = Math.max(1, Math.ceil(filtered.length / MY_PAGE_SIZE));
  const safeMyStart = Math.min(myStartPage, myTotalPages);
  const safeMyEnd = Math.min(Math.max(safeMyStart, myEndPage), myTotalPages);
  const visibleItems = useMemo(() => {
    const startIdx = (safeMyStart - 1) * MY_PAGE_SIZE;
    const endIdx = safeMyEnd * MY_PAGE_SIZE;
    return filtered.slice(startIdx, endIdx);
  }, [filtered, safeMyStart, safeMyEnd]);

  const assignableItems = useMemo(() => {
    const q = assignQuery.trim().toLowerCase();
    const globalItems = items.filter((i) => !i.scopedFoodId);
    if (!q) return globalItems;
    return globalItems.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.brand?.toLowerCase().includes(q) ||
        i.qualityNote?.toLowerCase().includes(q),
    );
  }, [items, assignQuery]);

  const toggleId = (list: string[], id: string, setter: (v: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handleActionError = useCallback(
    (err: any, fallback: string) => {
      if (!handleSessionReset(err)) {
        setError(err?.message || fallback);
      }
    },
    [handleSessionReset],
  );

  const [importLibrary, setImportLibrary] = useState<ImportLibraryList[]>([]);
  const [importLoading, setImportLoading] = useState(false);
  const [importGroupIds, setImportGroupIds] = useState<string[]>([]);
  const [importFoodIds, setImportFoodIds] = useState<string[]>([]);
  const [importIngredientIds, setImportIngredientIds] = useState<string[]>([]);
  const [importStatusMessage, setImportStatusMessage] = useState<string | null>(null);

  const loadImportLibrary = useCallback(
    async (excludeListId?: string) => {
      const cacheKey = CACHE_KEYS.library(excludeListId);
      const cached = clientCache.get<ImportLibraryList[]>(cacheKey);
      if (cached) {
        setImportLibrary(cached.data);
        setImportLoading(false);
        if (!cached.isStale || offlineSync.getOutbox().length > 0) return;
      } else {
        setImportLoading(true);
      }

      const buildOfflineLibrary = (): ImportLibraryList[] => {
        const cachedAllLib = clientCache.get<ImportLibraryList[]>(CACHE_KEYS.library());
        if (cachedAllLib?.data?.length) {
          return excludeListId ? cachedAllLib.data.filter((l) => l.id !== excludeListId) : cachedAllLib.data;
        }
        const cachedLists = clientCache.get<BajarList[]>(CACHE_KEYS.lists)?.data || [];
        return cachedLists
          .filter((l) => l.id !== excludeListId)
          .map((l) => {
            const bundle = clientCache.get<ListCacheBundle>(CACHE_KEYS.listBundle(l.id))?.data;
            return {
              id: l.id,
              name: l.name,
              isDefault: l.isDefault,
              groups: (bundle?.taxonomies || []).map((t) => ({
                id: t.id,
                type: t.type,
                name: t.name,
                slug: t.slug,
                isGeneral: Boolean(t.isGeneral),
                itemCount: 0,
              })),
              foods: (bundle?.foods || []).map((f) => ({
                id: f.id,
                name: f.name,
                notes: f.notes,
                exploreCategory: f.exploreCategory,
                taxonomyName: null,
                itemCount: f.ingredientIds.length,
              })),
              items: (bundle?.items || [])
                .filter((i) => !i.scopedFoodId)
                .map((i) => ({
                  id: i.id,
                  name: i.name,
                  brand: i.brand,
                  qualityNote: i.qualityNote,
                  defaultQty: i.defaultQty,
                  unit: i.unit,
                  lastPrice: i.lastPrice,
                  priceUnit: i.priceUnit,
                  isGeneral: i.isGeneral,
                  groupNames: [],
                  foodNames: [],
                })),
            };
          });
      };

      if (isOffline || (typeof navigator !== 'undefined' && navigator.onLine === false) || offlineSync.getOutbox().length > 0) {
        if (!cached) {
          setImportLibrary(buildOfflineLibrary());
        }
        setImportLoading(false);
        return;
      }

      try {
        const data = await api.getImportLibrary(excludeListId);
        const listData = data.lists || [];
        setImportLibrary(listData);
        clientCache.set(cacheKey, listData, DEFAULT_LIBRARY_STALE_MS);
      } catch (err: any) {
        if (isOfflineOrServerDown(err)) {
          setIsOffline(true);
          if (!cached) {
            setImportLibrary(buildOfflineLibrary());
          }
        } else if (!cached) {
          handleActionError(err, 'Could not load items from your other lists.');
        }
      } finally {
        setImportLoading(false);
      }
    },
    [handleActionError, isOffline],
  );

  const openCreateListWithImport = () => {
    setListName('');
    setListDescription('');
    setListIsPublic(false);
    setListFamilyScope('NONE');
    setListSharedMemberIds([]);
    setSelectedList(null);
    setImportGroupIds([]);
    setImportFoodIds([]);
    setImportIngredientIds([]);
    setDrawerMode('list');
    void loadImportLibrary();
    void refreshFamily();
  };

  const openImportToActiveList = () => {
    if (!activeListId) return;
    setImportGroupIds([]);
    setImportFoodIds([]);
    setImportIngredientIds([]);
    setDrawerMode('importToList');
    void loadImportLibrary(activeListId);
  };

  const formatImportSummary = (imported?: { groups: number; foods: number; items: number }) => {
    if (!imported) return null;
    const parts: string[] = [];
    if (imported.items > 0) parts.push(`${imported.items} ${imported.items === 1 ? 'item' : 'items'}`);
    if (imported.foods > 0) parts.push(`${imported.foods} ${imported.foods === 1 ? 'food' : 'foods'}`);
    if (imported.groups > 0) parts.push(`${imported.groups} ${imported.groups === 1 ? 'group' : 'groups'}`);
    return parts.length > 0 ? `Imported ${parts.join(', ')}.` : null;
  };

  const totalImportSelected = importGroupIds.length + importFoodIds.length + importIngredientIds.length;

  const openCreateIngredient = (preselectedFoodId?: string) => {
    setIngName('');
    setIngBrand('');
    setIngNote('');
    setIngAdditionalNote('');
    setIngQty('');
    setIngUnit('');
    setIngAskingPrice('');
    setIngPrice('');
    const preselectedTaxIds = !preselectedFoodId && activeGroup ? [activeGroup.id] : [];
    setIngTaxIds(preselectedTaxIds);
    setIngGeneral(preselectedTaxIds.length === 0);
    setIngBadgeIds([]);
    setIngFoodIds(preselectedFoodId ? [preselectedFoodId] : []);
    setDrawerMode('ingredient');
  };

  const openCreateFood = () => {
    setFoodName('');
    setFoodNotes('');
    setFoodYoutubeUrls([]);
    setFoodTaxId('');
    setFoodIsPublic(false);
    setFoodExploreCategory('');
    setFoodAssignIds([]);
    setAssignQuery('');
    setDrawerMode('food');
  };

  const openEditFood = (food: FoodItem) => {
    setSelectedFood(food);
    setFoodName(food.name);
    setFoodNotes(food.notes || '');
    setFoodYoutubeUrls(food.youtubeUrls || []);
    setFoodTaxId(food.taxonomyId || '');
    setFoodIsPublic(Boolean(food.isPublic));
    setFoodExploreCategory(food.exploreCategory || '');
    setDrawerMode('editFood');
  };

  const openAssignFood = (food: FoodItem) => {
    setSelectedFood(food);
    const linkedIds = items.filter((i) => i.foodIds.includes(food.id)).map((i) => i.id);
    setFoodAssignIds(linkedIds);
    setAssignQuery('');
    setDrawerMode('assignFood');
  };

  const openShareFood = async (food: FoodItem) => {
    setCopiedShare(false);
    setSelectedFood(food);
    setDrawerMode('shareFood');
    if (!food.isShared || !food.shareToken) {
      setSubmitting(true);
      try {
        const updated = await api.shareFood(food.id);
        setFoods((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
        setSelectedFood(updated);
      } catch (err: any) {
        handleActionError(err, 'Could not create share link. Try again.');
      } finally {
        setSubmitting(false);
      }
    }
  };

  const openItemDetail = (item: IngredientItem) => {
    const normalized = normalizeCachedItem(item);
    setSelectedItem(normalized);
    setItemTab('price');
    setNewPrice(normalized.lastPrice?.toString() || '');
    setNewMarketNote('');
    setEditIngName(normalized.name);
    setEditIngBrand(normalized.brand || '');
    setEditIngNote(normalized.qualityNote || '');
    setEditIngAdditionalNote(normalized.additionalNote || '');
    setEditIngQty(normalized.defaultQty != null ? String(normalized.defaultQty) : '');
    setEditIngUnit(normalized.unit || '');
    setEditIngAskingPrice(normalized.askingPrice != null ? String(normalized.askingPrice) : '');
    setEditIngBuyingPrice(normalized.lastPrice != null ? String(normalized.lastPrice) : '');
    setEditIngGeneral(normalized.isGeneral);
    setEditIngBadgeIds(normalized.badgeIds);
    setEditIngTaxIds(normalized.taxonomyIds);
    setDrawerMode('itemDetail');
  };

  const syncFoodLinksInItems = (foodId: string, ingredientIds: string[]) => {
    const idSet = new Set(ingredientIds);
    mutateItems((prev) =>
      prev.map((item) => {
        const hasFood = item.foodIds.includes(foodId);
        const shouldHave = idSet.has(item.id);
        if (hasFood === shouldHave) return item;
        return {
          ...item,
          foodIds: shouldHave ? [...item.foodIds, foodId] : item.foodIds.filter((id) => id !== foodId),
        };
      }),
    );
  };

  const openCreateList = () => {
    setListName('');
    setListDescription('');
    setListIsPublic(false);
    setListFamilyScope('NONE');
    setListSharedMemberIds([]);
    setDrawerMode('list');
    void refreshFamily();
  };

  const openEditList = (list: BajarList) => {
    setSelectedList(list);
    setListName(list.name);
    setListDescription(list.description || '');
    setListIsPublic(Boolean(list.isPublic));
    setListFamilyScope(list.familyShareScope || 'NONE');
    setListSharedMemberIds(Array.isArray(list.sharedMemberIds) ? list.sharedMemberIds : []);
    setDrawerMode('editList');
    void refreshFamily();
  };

  const handleSelectList = async (listId: string) => {
    if (listId === activeListId) return;
    if (activeListId) {
      filterByListRef.current[activeListId] = activeFilter;
    }
    setImportStatusMessage(null);
    setActiveFilter(filterByListRef.current[listId] || 'ALL');
    setQuery('');
    await loadAll(listId);
  };

  const shouldQueueOffline = (targetId?: string) =>
    isOffline ||
    (typeof navigator !== 'undefined' && navigator.onLine === false) ||
    offlineSync.getOutbox().length > 0 ||
    isLocalId(targetId);

  const applyOfflineImportIntoBundle = (
    targetListId: string,
    existingBundle: ListCacheBundle,
    groupIds: string[],
    foodIds: string[],
    ingredientIds: string[],
  ): ListCacheBundle => {
    const sourceLib = importLibrary.length > 0 ? importLibrary : clientCache.get<ImportLibraryList[]>(CACHE_KEYS.library())?.data || [];
    const nextTax = [...existingBundle.taxonomies];
    const nextFoods = [...existingBundle.foods];
    const nextItems = [...existingBundle.items];
    const taxIdSet = new Set(groupIds);
    const foodIdSet = new Set(foodIds);
    const ingIdSet = new Set(ingredientIds);

    for (const srcList of sourceLib) {
      for (const g of srcList.groups) {
        if (!taxIdSet.has(g.id)) continue;
        if (!nextTax.some((t) => t.slug === g.slug && t.type === g.type)) {
          nextTax.push({
            id: makeLocalId('tax'),
            listId: targetListId,
            type: g.type,
            name: g.name,
            slug: g.slug,
            isGeneral: g.isGeneral,
          });
        }
      }
      for (const f of srcList.foods) {
        if (!foodIdSet.has(f.id)) continue;
        if (!nextFoods.some((existing) => existing.name.toLowerCase() === f.name.toLowerCase())) {
          nextFoods.push({
            id: makeLocalId('food'),
            listId: targetListId,
            name: f.name,
            notes: f.notes,
            youtubeUrls: [],
            exploreCategory: f.exploreCategory,
            ingredientIds: [],
          });
        }
      }
      for (const item of srcList.items) {
        if (!ingIdSet.has(item.id)) continue;
        if (
          !nextItems.some(
            (existing) =>
              existing.name.toLowerCase() === item.name.toLowerCase() &&
              (existing.brand || null) === (item.brand || null),
          )
        ) {
          nextItems.unshift({
            id: makeLocalId('ing'),
            listId: targetListId,
            badgeIds: [],
            badges: [],
            name: item.name,
            brand: item.brand,
            qualityNote: item.qualityNote,
            additionalNote: item.additionalNote ?? null,
            defaultQty: item.defaultQty,
            unit: item.unit,
            askingPrice: item.askingPrice ?? null,
            lastPrice: item.lastPrice,
            priceUnit: item.priceUnit,
            isGeneral: item.isGeneral,
            taxonomyIds: [],
            foodIds: [],
            priceHistory: [],
          });
        }
      }
    }

    return { taxonomies: nextTax, foods: nextFoods, items: nextItems };
  };

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listName.trim()) return;
    const effectiveScope: ListFamilyShareScope =
      listFamilyScope === 'SELECTED' && listSharedMemberIds.length === 0 ? 'NONE' : listFamilyScope;
    const sharedIdsPayload = effectiveScope === 'SELECTED' ? listSharedMemberIds : [];
    const payload = {
      name: listName.trim(),
      description: listDescription.trim() || undefined,
      isPublic: listIsPublic,
      familyShareScope: effectiveScope,
      sharedMemberIds: sharedIdsPayload,
      importGroupIds: importGroupIds.length > 0 ? importGroupIds : undefined,
      importFoodIds: importFoodIds.length > 0 ? importFoodIds : undefined,
      importIngredientIds: importIngredientIds.length > 0 ? importIngredientIds : undefined,
    };

    const runOffline = () => {
      const tempId = makeLocalId('list');
      const localBundle = applyOfflineImportIntoBundle(
        tempId,
        { taxonomies: [], foods: [], items: [] },
        importGroupIds,
        importFoodIds,
        importIngredientIds,
      );
      const localList: BajarList = {
        id: tempId,
        name: payload.name,
        description: payload.description || null,
        isDefault: false,
        isPublic: Boolean(payload.isPublic),
        isOwner: true,
        familyShareScope: effectiveScope,
        sharedMemberIds: sharedIdsPayload,
        itemCount: localBundle.items.length,
        foodCount: localBundle.foods.length,
        groupCount: localBundle.taxonomies.length,
      };
      const nextLists = [...lists, localList];
      setLists(nextLists);
      clientCache.set(CACHE_KEYS.lists, nextLists, DEFAULT_LIST_STALE_MS);
      activeListIdRef.current = tempId;
      setActiveListId(tempId);
      clientCache.set(CACHE_KEYS.activeListId, tempId, 1000 * 60 * 60 * 24);
      setListBundleState(tempId, localBundle);
      offlineSync.enqueue({ kind: 'createList', tempId, payload });
      setImportStatusMessage('Created list locally. It will sync automatically when reconnected.');
      setActiveFilter('ALL');
      setViewMode('my');
      setDrawerMode(null);
    };

    setSubmitting(true);
    setError(null);
    try {
      if (shouldQueueOffline()) {
        runOffline();
        return;
      }
      const created = await api.createList(payload);
      setIsOffline(false);
      clientCache.markStalePrefix(CACHE_KEYS.lists);
      clientCache.markStalePrefix('library:');
      if (listIsPublic) clientCache.markStalePrefix('explore:lists:');
      setImportStatusMessage(formatImportSummary(created.imported));
      setActiveFilter('ALL');
      setViewMode('my');
      setDrawerMode(null);
      await loadAll(created.id, { force: true });
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        runOffline();
      } else {
        handleActionError(err, 'Could not create list. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleImportToList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeListId) return;
    if (importGroupIds.length === 0 && importFoodIds.length === 0 && importIngredientIds.length === 0) {
      return;
    }

    const payload = {
      groupIds: importGroupIds,
      foodIds: importFoodIds,
      ingredientIds: importIngredientIds,
    };

    const runOffline = () => {
      const updatedBundle = applyOfflineImportIntoBundle(
        activeListId,
        {
          taxonomies: taxonomiesRef.current,
          foods: foodsRef.current,
          items: itemsRef.current,
        },
        importGroupIds,
        importFoodIds,
        importIngredientIds,
      );
      setListBundleState(activeListId, updatedBundle);
      offlineSync.enqueue({ kind: 'importToList', listId: activeListId, payload });
      setImportStatusMessage('Imported locally. Full links will sync when reconnected.');
      setDrawerMode(null);
    };

    setSubmitting(true);
    setError(null);
    try {
      if (shouldQueueOffline(activeListId)) {
        runOffline();
        return;
      }
      const res = await api.importToList(activeListId, payload);
      setIsOffline(false);
      clientCache.markStalePrefix(`list:${activeListId}`);
      clientCache.markStalePrefix(CACHE_KEYS.lists);
      clientCache.markStalePrefix('library:');
      clientCache.markStalePrefix('explore:lists:');
      setImportStatusMessage(
        formatImportSummary(res.imported) ||
        'Selected items, foods, and groups are already present in this list.',
      );
      setDrawerMode(null);
      await loadAll(activeListId, { force: true });
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        runOffline();
      } else {
        handleActionError(err, 'Could not import selected entries into this list.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedList || !listName.trim()) return;
    const isOwner = selectedList.isOwner !== false;
    const effectiveScope: ListFamilyShareScope =
      listFamilyScope === 'SELECTED' && listSharedMemberIds.length === 0 ? 'NONE' : listFamilyScope;
    const sharedIdsPayload = effectiveScope === 'SELECTED' ? listSharedMemberIds : [];
    const payload = {
      name: listName.trim(),
      description: listDescription.trim(),
      ...(isOwner
        ? {
            isPublic: listIsPublic,
            familyShareScope: effectiveScope,
            sharedMemberIds: sharedIdsPayload,
          }
        : {}),
    };

    const runOffline = () => {
      setLists((prev) => {
        const next = prev.map((l) =>
          l.id === selectedList.id
            ? {
                ...l,
                name: payload.name,
                description: payload.description || null,
                ...(isOwner
                  ? {
                      isPublic: listIsPublic,
                      familyShareScope: effectiveScope,
                      sharedMemberIds: sharedIdsPayload,
                    }
                  : {}),
              }
            : l,
        );
        clientCache.set(CACHE_KEYS.lists, next, DEFAULT_LIST_STALE_MS);
        return next;
      });
      offlineSync.enqueue({ kind: 'updateList', listId: selectedList.id, payload });
      setDrawerMode(null);
    };

    setSubmitting(true);
    setError(null);
    try {
      if (shouldQueueOffline(selectedList.id)) {
        runOffline();
        return;
      }
      const updated = await api.updateList(selectedList.id, payload);
      setIsOffline(false);
      setLists((prev) => {
        const next = prev.map((l) => (l.id === updated.id ? updated : l));
        clientCache.set(CACHE_KEYS.lists, next, DEFAULT_LIST_STALE_MS);
        return next;
      });
      clientCache.markStalePrefix('library:');
      clientCache.markStalePrefix('explore:lists:');
      setDrawerMode(null);
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        runOffline();
      } else {
        handleActionError(err, 'Could not update list. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteList = async (listId: string) => {
    const runOffline = () => {
      const remaining = lists.filter((l) => l.id !== listId);
      setLists(remaining);
      clientCache.set(CACHE_KEYS.lists, remaining, DEFAULT_LIST_STALE_MS);
      clientCache.remove(CACHE_KEYS.listBundle(listId));
      delete filterByListRef.current[listId];
      offlineSync.enqueue({ kind: 'deleteList', listId });
      setDrawerMode(null);
      setSelectedList(null);
      setActiveFilter('ALL');
      const fallback =
        remaining.find((l) => l.isDefault)?.id || remaining[0]?.id || '';
      activeListIdRef.current = fallback;
      setActiveListId(fallback);
      if (fallback) {
        const cached = clientCache.get<ListCacheBundle>(CACHE_KEYS.listBundle(fallback));
        setListBundleState(fallback, cached?.data || { taxonomies: [], foods: [], items: [] }, false);
      } else {
        setListBundleState('', { taxonomies: [], foods: [], items: [] }, false);
      }
    };

    setSubmitting(true);
    setError(null);
    try {
      if (shouldQueueOffline(listId)) {
        runOffline();
        return;
      }
      await api.deleteList(listId);
      setIsOffline(false);
      clientCache.remove(CACHE_KEYS.listBundle(listId));
      clientCache.markStalePrefix(CACHE_KEYS.lists);
      clientCache.markStalePrefix('library:');
      clientCache.markStalePrefix('explore:lists:');
      delete filterByListRef.current[listId];
      setDrawerMode(null);
      setSelectedList(null);
      setActiveFilter('ALL');
      const fallback = lists.find((l) => l.isDefault)?.id || lists.find((l) => l.id !== listId)?.id;
      await loadAll(fallback, { force: true });
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        runOffline();
      } else {
        handleActionError(err, 'Could not delete list. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateBadge = async (name: string, tone: BadgeTone = 'NEUTRAL'): Promise<ItemBadge | null> => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const slug =
      trimmed
        .normalize('NFKC')
        .toLowerCase()
        .replace(new RegExp('[^\\p{L}\\p{N}]+', 'gu'), '-')
        .replace(/^-+|-+$/g, '') || `badge-${Date.now()}`;

    const duplicate = badges.find((b) => b.slug === slug);
    if (duplicate) return duplicate;

    const runOffline = () => {
      const tempId = makeLocalId('badge');
      const localBadge: ItemBadge = {
        id: tempId,
        name: trimmed,
        slug,
        tone,
        sortOrder: badges.length,
      };
      mutateBadges((prev) => [...prev, localBadge]);
      offlineSync.enqueue({ kind: 'createBadge', tempId, payload: { name: trimmed, tone } });
      return localBadge;
    };

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOffline(true);
      return runOffline();
    }

    try {
      const created = await api.createBadge({ name: trimmed, tone });
      setIsOffline(false);
      mutateBadges((prev) => (prev.some((b) => b.id === created.id) ? prev : [...prev, created]));
      return created;
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        return runOffline();
      }
      throw err;
    }
  };

  const handleDeleteBadge = async (badgeId: string) => {
    const applyLocalDelete = () => {
      mutateBadges((prev) => (prev || []).filter((b) => b.id !== badgeId));
      mutateItems((prev) =>
        (prev || []).map((item) => ({
          ...item,
          badgeIds: (item.badgeIds || []).filter((id) => id !== badgeId),
          badges: (item.badges || []).filter((b) => b.id !== badgeId),
        })),
      );
      setIngBadgeIds((prev) => (prev || []).filter((id) => id !== badgeId));
      setEditIngBadgeIds((prev) => (prev || []).filter((id) => id !== badgeId));
      setSelectedItem((prev) =>
        prev
          ? {
              ...prev,
              badgeIds: (prev.badgeIds || []).filter((id) => id !== badgeId),
              badges: (prev.badges || []).filter((b) => b.id !== badgeId),
            }
          : null,
      );
      if (badgeFilter === badgeId) setBadgeFilter('ALL');
    };

    const runOffline = () => {
      applyLocalDelete();
      offlineSync.enqueue({ kind: 'deleteBadge', badgeId });
    };

    setSubmitting(true);
    setError(null);
    try {
      if (shouldQueueOffline(badgeId)) {
        runOffline();
        return;
      }
      await api.deleteBadge(badgeId);
      setIsOffline(false);
      applyLocalDelete();
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        runOffline();
      } else {
        handleActionError(err, 'Could not delete badge. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ingName.trim()) return;
    const chosenBadges = ingBadgeIds
      .map((id) => badges.find((b) => b.id === id))
      .filter((b): b is ItemBadge => Boolean(b));
    const payload = {
      name: ingName.trim(),
      brand: ingBrand.trim() || undefined,
      qualityNote: ingNote.trim() || undefined,
      additionalNote: ingAdditionalNote.trim() || undefined,
      defaultQty: ingQty.trim() ? Number(ingQty) : undefined,
      unit: ingUnit.trim() || undefined,
      askingPrice: ingAskingPrice.trim() ? Number(ingAskingPrice) : undefined,
      lastPrice: ingPrice.trim() ? Number(ingPrice) : undefined,
      isGeneral: ingTaxIds.length > 0 ? false : ingGeneral,
      taxonomyIds: ingTaxIds,
      foodIds: ingFoodIds,
      listId: activeListId || undefined,
      badgeIds: ingBadgeIds,
    };

    const runOffline = () => {
      const tempId = makeLocalId('ing');
      const today = new Date().toISOString().slice(0, 10);
      const localItem: IngredientItem = {
        id: tempId,
        listId: payload.listId || null,
        scopedFoodId: null,
        badgeIds: ingBadgeIds,
        badges: chosenBadges,
        name: payload.name,
        brand: payload.brand || null,
        qualityNote: payload.qualityNote || null,
        additionalNote: payload.additionalNote || null,
        defaultQty: payload.defaultQty ?? null,
        unit: payload.unit || null,
        askingPrice: payload.askingPrice ?? null,
        lastPrice: payload.lastPrice ?? null,
        minPrice: null,
        maxPrice: null,
        priceUnit: payload.unit || null,
        isGeneral: payload.isGeneral,
        taxonomyIds: payload.taxonomyIds,
        foodIds: payload.foodIds,
        priceHistory:
          payload.lastPrice != null
            ? [{ id: `local_pl_${Date.now()}`, price: payload.lastPrice, unit: payload.unit || null, recordedAt: today }]
            : [],
      };
      mutateItems((prev) => [localItem, ...prev]);
      offlineSync.enqueue({ kind: 'createIngredient', tempId, payload });
      setDrawerMode(null);
    };

    setSubmitting(true);
    setError(null);
    try {
      if (
        shouldQueueOffline(activeListId) ||
        ingTaxIds.some(isLocalId) ||
        ingFoodIds.some(isLocalId) ||
        ingBadgeIds.some(isLocalId)
      ) {
        runOffline();
        return;
      }
      const created = await api.createIngredient(payload);
      setIsOffline(false);
      mutateItems((prev) => [created, ...prev]);
      setDrawerMode(null);
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        runOffline();
      } else {
        handleActionError(err, 'Could not save ingredient. Check your input and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateTaxonomy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taxName.trim()) return;
    const payload = {
      type: taxType,
      name: taxName.trim(),
      listId: activeListId || undefined,
    };

    const runOffline = () => {
      const tempId = makeLocalId('tax');
      const slug = payload.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `group-${Date.now()}`;
      const localTax: BajarTaxonomy = {
        id: tempId,
        listId: payload.listId || null,
        type: payload.type,
        name: payload.name,
        slug,
        isGeneral: false,
      };
      mutateTaxonomies((prev) => [...prev, localTax]);
      offlineSync.enqueue({ kind: 'createTaxonomy', tempId, payload });
      setTaxName('');
      setDrawerMode(null);
    };

    setSubmitting(true);
    setError(null);
    try {
      if (shouldQueueOffline(activeListId)) {
        runOffline();
        return;
      }
      const created = await api.createTaxonomy(payload);
      setIsOffline(false);
      mutateTaxonomies((prev) => [...prev, created]);
      setTaxName('');
      setDrawerMode(null);
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        runOffline();
      } else {
        handleActionError(err, 'Could not create group. Try another name.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateFood = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!foodName.trim()) return;
    const payload = {
      name: foodName.trim(),
      notes: foodNotes.trim() || undefined,
      youtubeUrls: foodYoutubeUrls,
      taxonomyId: foodTaxId || undefined,
      isPublic: foodIsPublic,
      exploreCategory: foodIsPublic ? foodExploreCategory.trim() || undefined : undefined,
      ingredientIds: foodAssignIds,
      listId: activeListId || undefined,
    };

    const runOffline = () => {
      const tempId = makeLocalId('food');
      const localFood: FoodItem = {
        id: tempId,
        listId: payload.listId || null,
        name: payload.name,
        notes: payload.notes || null,
        youtubeUrls: payload.youtubeUrls || [],
        taxonomyId: payload.taxonomyId || null,
        isPublic: Boolean(payload.isPublic),
        exploreCategory: payload.exploreCategory || null,
        ingredientIds: payload.ingredientIds || [],
      };
      mutateFoods((prev) => [...prev, localFood]);
      syncFoodLinksInItems(tempId, localFood.ingredientIds);
      offlineSync.enqueue({ kind: 'createFood', tempId, payload });
      setViewMode('my');
      setActiveFilter(tempId);
      setDrawerMode(null);
    };

    setSubmitting(true);
    setError(null);
    try {
      if (
        shouldQueueOffline(activeListId) ||
        isLocalId(foodTaxId) ||
        foodAssignIds.some(isLocalId)
      ) {
        runOffline();
        return;
      }
      const created = await api.createFood(payload);
      setIsOffline(false);
      mutateFoods((prev) => [...prev, created]);
      syncFoodLinksInItems(created.id, created.ingredientIds);
      setViewMode('my');
      setActiveFilter(created.id);
      setDrawerMode(null);
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        runOffline();
      } else {
        handleActionError(err, 'Could not save food. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateFood = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFood || !foodName.trim()) return;
    const payload = {
      name: foodName.trim(),
      notes: foodNotes.trim(),
      youtubeUrls: foodYoutubeUrls,
      taxonomyId: foodTaxId ? foodTaxId : null,
      isPublic: foodIsPublic,
      exploreCategory: foodIsPublic ? foodExploreCategory.trim() || null : null,
    };

    const runOffline = () => {
      mutateFoods((prev) =>
        prev.map((f) =>
          f.id === selectedFood.id
            ? {
              ...f,
              name: payload.name,
              notes: payload.notes || null,
              youtubeUrls: payload.youtubeUrls,
              taxonomyId: payload.taxonomyId,
              isPublic: payload.isPublic,
              exploreCategory: payload.exploreCategory,
            }
            : f,
        ),
      );
      offlineSync.enqueue({ kind: 'updateFood', foodId: selectedFood.id, payload });
      setDrawerMode(null);
    };

    setSubmitting(true);
    setError(null);
    try {
      if (shouldQueueOffline(selectedFood.id) || isLocalId(foodTaxId)) {
        runOffline();
        return;
      }
      const updated = await api.updateFood(selectedFood.id, payload);
      setIsOffline(false);
      mutateFoods((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      setDrawerMode(null);
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        runOffline();
      } else {
        handleActionError(err, 'Could not update food. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveFoodAssignments = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFood) return;
    const payload = { ingredientIds: foodAssignIds };

    const runOffline = () => {
      mutateFoods((prev) =>
        prev.map((f) => (f.id === selectedFood.id ? { ...f, ingredientIds: foodAssignIds } : f)),
      );
      syncFoodLinksInItems(selectedFood.id, foodAssignIds);
      offlineSync.enqueue({ kind: 'updateFood', foodId: selectedFood.id, payload });
      setDrawerMode(null);
    };

    setSubmitting(true);
    setError(null);
    try {
      if (shouldQueueOffline(selectedFood.id) || foodAssignIds.some(isLocalId)) {
        runOffline();
        return;
      }
      const updated = await api.updateFood(selectedFood.id, payload);
      setIsOffline(false);
      mutateFoods((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      syncFoodLinksInItems(updated.id, foodAssignIds);
      setDrawerMode(null);
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        runOffline();
      } else {
        handleActionError(err, 'Could not update food items. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteFood = async (foodId: string) => {
    const runOffline = () => {
      mutateFoods((prev) => prev.filter((f) => f.id !== foodId));
      mutateItems((prev) =>
        prev
          .filter((item) => item.scopedFoodId !== foodId)
          .map((item) => ({ ...item, foodIds: item.foodIds.filter((id) => id !== foodId) })),
      );
      if (activeFilter === foodId) setActiveFilter('ALL');
      offlineSync.enqueue({ kind: 'deleteFood', foodId });
      setSelectedFood(null);
      setDrawerMode(null);
    };

    setSubmitting(true);
    setError(null);
    try {
      if (shouldQueueOffline(foodId)) {
        runOffline();
        return;
      }
      await api.deleteFood(foodId);
      setIsOffline(false);
      mutateFoods((prev) => prev.filter((f) => f.id !== foodId));
      mutateItems((prev) =>
        prev
          .filter((item) => item.scopedFoodId !== foodId)
          .map((item) => ({ ...item, foodIds: item.foodIds.filter((id) => id !== foodId) })),
      );
      if (activeFilter === foodId) setActiveFilter('ALL');
      setSelectedFood(null);
      setDrawerMode(null);
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        runOffline();
      } else {
        handleActionError(err, 'Could not delete food. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleShare = async (food: FoodItem, enable: boolean) => {
    setSubmitting(true);
    setError(null);
    try {
      const updated = enable ? await api.shareFood(food.id) : await api.unshareFood(food.id);
      mutateFoods((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      setSelectedFood(updated);
      setCopiedShare(false);
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        setError('Sharing links require an active connection to the server.');
      } else {
        handleActionError(err, 'Could not update sharing state. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const shareUrl = useMemo(() => {
    if (!selectedFood?.shareToken || typeof window === 'undefined') return '';
    return `${window.location.origin}/share/${selectedFood.shareToken}`;
  }, [selectedFood?.shareToken]);

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
    } catch {
      setError('Copy failed. Select and copy the link manually.');
    }
  };

  const handleUpdatePrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || !newPrice) return;
    const payload = {
      price: Number(newPrice),
      unit: selectedItem.unit || undefined,
      marketNote: newMarketNote.trim() || undefined,
    };

    const runOffline = () => {
      const today = new Date().toISOString().slice(0, 10);
      const localLogId = `local_pl_${Date.now()}`;
      mutateItems((prev) =>
        prev.map((item) =>
          item.id === selectedItem.id
            ? {
              ...item,
              lastPrice: payload.price,
              priceUnit: payload.unit ?? item.priceUnit,
              priceHistory: [
                {
                  id: localLogId,
                  price: payload.price,
                  unit: payload.unit ?? item.unit,
                  marketNote: payload.marketNote,
                  recordedAt: today,
                },
                ...item.priceHistory,
              ],
            }
            : item,
        ),
      );
      offlineSync.enqueue({ kind: 'updatePrice', ingredientId: selectedItem.id, payload, localLogId });
      setSelectedItem(null);
      setDrawerMode(null);
    };

    setSubmitting(true);
    setError(null);
    try {
      if (shouldQueueOffline(selectedItem.id)) {
        runOffline();
        return;
      }
      const updated = await api.updatePrice(selectedItem.id, payload);
      setIsOffline(false);
      mutateItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setSelectedItem(null);
      setDrawerMode(null);
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        runOffline();
      } else {
        handleActionError(err, 'Could not log price. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateItemDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || !editIngName.trim()) return;
    const chosenBadges = editIngBadgeIds
      .map((id) => badges.find((b) => b.id === id))
      .filter((b): b is ItemBadge => Boolean(b));
    const payload = {
      name: editIngName.trim(),
      brand: editIngBrand.trim() || null,
      qualityNote: editIngNote.trim() || null,
      additionalNote: editIngAdditionalNote.trim() || null,
      defaultQty: editIngQty.trim() ? Number(editIngQty) : null,
      unit: editIngUnit.trim() || null,
      askingPrice: editIngAskingPrice.trim() ? Number(editIngAskingPrice) : null,
      lastPrice: editIngBuyingPrice.trim() ? Number(editIngBuyingPrice) : null,
      isGeneral: editIngTaxIds.length > 0 ? false : editIngGeneral,
      taxonomyIds: editIngTaxIds,
      badgeIds: editIngBadgeIds,
    };

    const runOffline = () => {
      mutateItems((prev) =>
        prev.map((item) =>
          item.id === selectedItem.id
            ? {
              ...item,
              name: payload.name,
              brand: payload.brand,
              qualityNote: payload.qualityNote,
              additionalNote: payload.additionalNote,
              defaultQty: payload.defaultQty,
              unit: payload.unit,
              askingPrice: payload.askingPrice,
              lastPrice: payload.lastPrice,
              badgeIds: editIngBadgeIds,
              badges: chosenBadges,
              isGeneral: payload.isGeneral,
              scopedFoodId: item.scopedFoodId && payload.isGeneral ? null : item.scopedFoodId,
              taxonomyIds: payload.taxonomyIds,
            }
            : item,
        ),
      );
      offlineSync.enqueue({ kind: 'updateIngredient', ingredientId: selectedItem.id, payload });
      setSelectedItem(null);
      setDrawerMode(null);
    };

    setSubmitting(true);
    setError(null);
    try {
      if (
        shouldQueueOffline(selectedItem.id) ||
        editIngTaxIds.some(isLocalId) ||
        editIngBadgeIds.some(isLocalId)
      ) {
        runOffline();
        return;
      }
      const updated = await api.updateIngredient(selectedItem.id, payload);
      setIsOffline(false);
      mutateItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setSelectedItem(null);
      setDrawerMode(null);
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        runOffline();
      } else {
        handleActionError(err, 'Could not update item details. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteIngredient = async (id: string) => {
    const runOffline = () => {
      mutateItems((prev) => prev.filter((item) => item.id !== id));
      offlineSync.enqueue({ kind: 'deleteIngredient', ingredientId: id });
      if (selectedItem?.id === id) {
        setSelectedItem(null);
        setDrawerMode(null);
      }
    };

    setSubmitting(true);
    setError(null);
    try {
      if (shouldQueueOffline(id)) {
        runOffline();
        return;
      }
      await api.deleteIngredient(id);
      setIsOffline(false);
      mutateItems((prev) => prev.filter((item) => item.id !== id));
      if (selectedItem?.id === id) {
        setSelectedItem(null);
        setDrawerMode(null);
      }
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        runOffline();
      } else {
        handleActionError(err, 'Could not delete ingredient. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePriceLog = async (ingredientId: string, logId: string) => {
    const applyLocalDelete = () => {
      let updatedItem: IngredientItem | null = null;
      mutateItems((prev) =>
        prev.map((item) => {
          if (item.id !== ingredientId) return item;
          const remaining = item.priceHistory.filter((entry) => entry.id !== logId);
          const nextLatest = remaining[0] || null;
          updatedItem = {
            ...item,
            lastPrice: nextLatest ? nextLatest.price : null,
            priceUnit: nextLatest ? nextLatest.unit ?? item.priceUnit : null,
            priceHistory: remaining,
          };
          return updatedItem;
        }),
      );
      if (updatedItem && selectedItem?.id === ingredientId) {
        setSelectedItem(updatedItem);
      }
      offlineSync.enqueue({ kind: 'deletePriceLog', ingredientId, logId });
    };

    setSubmitting(true);
    setError(null);
    try {
      if (shouldQueueOffline(ingredientId) || isLocalId(logId)) {
        applyLocalDelete();
        return;
      }
      const updated = await api.deletePriceLog(ingredientId, logId);
      setIsOffline(false);
      mutateItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      if (selectedItem?.id === ingredientId) {
        setSelectedItem(updated);
      }
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        applyLocalDelete();
      } else {
        handleActionError(err, 'Could not delete price history entry. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTaxonomy = async (groupId: string) => {
    const runOffline = () => {
      mutateTaxonomies((prev) => prev.filter((t) => t.id !== groupId));
      mutateFoods((prev) =>
        prev.map((f) => (f.taxonomyId === groupId ? { ...f, taxonomyId: null } : f)),
      );
      mutateItems((prev) =>
        prev.map((item) => ({ ...item, taxonomyIds: item.taxonomyIds.filter((id) => id !== groupId) })),
      );
      if (activeFilter === groupId) setActiveFilter('ALL');
      if (activeListId && filterByListRef.current[activeListId] === groupId) {
        filterByListRef.current[activeListId] = 'ALL';
      }
      offlineSync.enqueue({ kind: 'deleteTaxonomy', taxonomyId: groupId });
    };

    setSubmitting(true);
    setError(null);
    try {
      if (shouldQueueOffline(groupId)) {
        runOffline();
        return;
      }
      await api.deleteTaxonomy(groupId);
      setIsOffline(false);
      mutateTaxonomies((prev) => prev.filter((t) => t.id !== groupId));
      mutateFoods((prev) =>
        prev.map((f) => (f.taxonomyId === groupId ? { ...f, taxonomyId: null } : f)),
      );
      mutateItems((prev) =>
        prev.map((item) => ({ ...item, taxonomyIds: item.taxonomyIds.filter((id) => id !== groupId) })),
      );
      if (activeFilter === groupId) setActiveFilter('ALL');
      if (activeListId && filterByListRef.current[activeListId] === groupId) {
        filterByListRef.current[activeListId] = 'ALL';
      }
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        runOffline();
      } else {
        handleActionError(err, 'Could not delete group. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleMembershipRefresh = useCallback(async () => {
    clientCache.markStalePrefix(CACHE_KEYS.lists);
    clientCache.markStalePrefix('library:');
    await loadAll(activeListIdRef.current, { force: true });
  }, [loadAll]);

  const handleRemoveFamilyMember = async (connectionId: string) => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.removeFamilyMember(connectionId);
      setFamily(res.overview);
      clientCache.set(CACHE_KEYS.family, res.overview, DEFAULT_LIST_STALE_MS);
      await handleMembershipRefresh();
    } catch (err: any) {
      if (isOfflineOrServerDown(err)) {
        setIsOffline(true);
        setError('Server unreachable. Reconnect to remove a family member.');
      } else {
        handleActionError(err, 'Could not remove family member. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const deleteDialogMeta = useMemo(() => {
    if (!deleteTarget) return null;
    switch (deleteTarget.kind) {
      case 'list': {
        const isCurrent = deleteTarget.list.id === activeListId;
        const itemCount = isCurrent
          ? items.filter((i) => !i.scopedFoodId).length
          : deleteTarget.list.itemCount;
        const foodCount = isCurrent ? foods.length : deleteTarget.list.foodCount;
        const groupCount = isCurrent
          ? taxonomies.filter((t) => !t.isGeneral).length
          : deleteTarget.list.groupCount;
        return {
          title: `Delete list "${deleteTarget.list.name}"?`,
          description: `This permanently removes this list along with ${itemCount} ${itemCount === 1 ? 'item' : 'items'}, ${foodCount} ${foodCount === 1 ? 'food' : 'foods'}, and ${groupCount} ${groupCount === 1 ? 'group' : 'groups'} inside it. Other lists are not affected.`,
          confirmLabel: 'Delete list',
        };
      }
      case 'group':
        return {
          title: `Delete group "${deleteTarget.group.name}"?`,
          description:
            'Items and foods assigned to this group will stay in your list and simply become ungrouped.',
          confirmLabel: 'Delete group',
        };
      case 'food': {
        const scopedCount = items.filter((i) => i.scopedFoodId === deleteTarget.food.id).length;
        return {
          title: `Delete food "${deleteTarget.food.name}"?`,
          description:
            scopedCount > 0
              ? `Shared items remain in your list, while ${scopedCount} food-only ${scopedCount === 1 ? 'item' : 'items'} inside this dish will also be removed.`
              : 'This removes the dish from your list. Shared ingredients remain in your list.',
          confirmLabel: 'Delete food',
        };
      }
      case 'item': {
        const historyCount = deleteTarget.item.priceHistory?.length || 0;
        return {
          title: `Delete item "${deleteTarget.item.name}"?`,
          description:
            historyCount > 0
              ? `This permanently deletes this item along with ${historyCount} logged price ${historyCount === 1 ? 'entry' : 'entries'} from this list.`
              : 'This permanently deletes this item from this list.',
          confirmLabel: 'Delete item',
        };
      }
      case 'priceLog': {
        const unitLabel = deleteTarget.log.unit ? `/${deleteTarget.log.unit}` : '';
        return {
          title: `Delete price entry ৳${deleteTarget.log.price}${unitLabel}?`,
          description: `Logged on ${deleteTarget.log.recordedAt}${deleteTarget.log.marketNote ? ` (${deleteTarget.log.marketNote})` : ''}. If this is the most recent entry, the item's current price will roll back to the previous logged price.`,
          confirmLabel: 'Delete entry',
        };
      }
      case 'badge':
        return {
          title: `Delete badge "${deleteTarget.badge.name}"?`,
          description:
            'This removes this badge from all items that use it. Items themselves will remain in your lists.',
          confirmLabel: 'Delete badge',
        };
      case 'familyMember':
        return {
          title: `Remove "${deleteTarget.member.name}" from family?`,
          description: `${deleteTarget.member.email} will no longer see or edit your lists, and you will no longer see or edit theirs.`,
          confirmLabel: 'Remove member',
        };
    }
  }, [deleteTarget, activeListId, items, foods.length, taxonomies]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    try {
      if (target.kind === 'list') {
        await handleDeleteList(target.list.id);
      } else if (target.kind === 'group') {
        await handleDeleteTaxonomy(target.group.id);
      } else if (target.kind === 'food') {
        await handleDeleteFood(target.food.id);
      } else if (target.kind === 'item') {
        await handleDeleteIngredient(target.item.id);
      } else if (target.kind === 'priceLog') {
        await handleDeletePriceLog(target.item.id, target.log.id);
      } else if (target.kind === 'badge') {
        await handleDeleteBadge(target.badge.id);
      } else if (target.kind === 'familyMember') {
        await handleRemoveFamilyMember(target.member.connectionId);
      }
    } finally {
      setDeleteTarget(null);
    }
  };

  if (authChecking) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl items-center justify-center bg-paper px-4">
        <p className="text-sm text-ink-secondary">Checking session...</p>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center bg-paper px-4 py-12">
        <div className="rounded-ferio border border-hairline bg-surface p-6 text-center">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-secondary">Bajar Tracker</p>
          <h1 className="mt-2 text-xl font-semibold tracking-tight text-ink">Sign in to your bajar list</h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Save ingredient buying notes, brands, and price history to your personal account.
          </p>

          <div className="mt-6 flex flex-col items-center gap-3">
            <GoogleSignInButton onCredential={handleGoogleCredential} disabled={authSubmitting} />
            {authSubmitting && <p className="text-xs text-ink-secondary">Signing you in...</p>}
            {authError && (
              <p className="w-full rounded-ferio border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {authError}
              </p>
            )}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-xl bg-paper px-4 pb-28">
      <header className="sticky top-0 z-10 border-b border-hairline bg-paper py-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              const nextMode = viewMode === 'settings' ? 'my' : 'settings';
              setViewMode(nextMode);
              if (nextMode === 'settings') {
                void refreshFamily(true);
              }
            }}
            onCopy={(e) => e.preventDefault()}
            onContextMenu={(e) => e.preventDefault()}
            title="Open Settings"
            aria-label="Open Settings"
            style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
            className="min-w-0 select-none text-left transition-opacity hover:opacity-80"
          >
            <h1 className="text-xl font-semibold tracking-tight text-ink">বাজার ট্র্যাকার</h1>
            <div className="flex items-center gap-2">
              <p className="truncate text-xs text-ink-secondary">{user.name}</p>
              {family.incoming.length > 0 && (
                <span className="shrink-0 rounded-full border border-ink bg-ink px-2 py-0.5 text-[10px] font-medium text-white">
                  {family.incoming.length} family request
                </span>
              )}
            </div>
          </button>
          <div className="flex items-center gap-1.5">
            <PwaInstallButton />
            <Button variant="secondary" className="px-2.5 py-1.5 text-xs sm:px-3.5 sm:py-2 sm:text-sm" onClick={() => setDrawerMode('taxonomy')}>+ Group</Button>
            <Button variant="secondary" className="px-2.5 py-1.5 text-xs sm:px-3.5 sm:py-2 sm:text-sm" onClick={openCreateFood}>+ Food</Button>
            <Button className="px-3 py-1.5 text-xs sm:px-4 sm:py-2 sm:text-sm" onClick={() => openCreateIngredient(viewMode === 'my' ? activeFood?.id : undefined)}>
              <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
              Item
            </Button>
            <Button variant="ghost" onClick={handleLogout} title="Sign out" aria-label="Sign out">
              <LogOut className="h-4 w-4" strokeWidth={1.5} />
            </Button>
          </div>
        </div>

        {viewMode !== 'settings' && (
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-secondary" strokeWidth={1.5} />
              <Input
                value={viewMode === 'my' ? query : exploreQuery}
                onChange={(e) => (viewMode === 'my' ? setQuery(e.target.value) : setExploreQuery(e.target.value))}
                placeholder={viewMode === 'my' ? 'Search items, brands...' : 'Search community foods...'}
                className="pl-9"
              />
            </div>
            <div className="inline-flex shrink-0 items-center rounded-full border border-hairline bg-surface p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('my')}
                className={`rounded-full px-3 py-1.5 font-medium transition-colors ${viewMode === 'my' ? 'bg-ink text-white' : 'text-ink-secondary hover:text-ink'
                  }`}
              >
                My list
              </button>
              <button
                type="button"
                onClick={() => setViewMode('explore')}
                className={`rounded-full px-3 py-1.5 font-medium transition-colors ${viewMode === 'explore' ? 'bg-ink text-white' : 'text-ink-secondary hover:text-ink'
                  }`}
              >
                Explore
              </button>
            </div>
          </div>
        )}

        {(isOffline || syncState.pendingCount > 0 || syncState.syncing || syncNotice) && (
          <div
            className={`mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-ferio border px-3 py-2 text-xs ${isOffline || syncState.pendingCount > 0
                ? 'border-amber-200 bg-amber-50/80 text-amber-900'
                : 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
              }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              {syncState.syncing ? (
                <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" strokeWidth={1.5} />
              ) : isOffline ? (
                <WifiOff className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              ) : (
                <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              )}
              <span className="truncate">
                {syncState.syncing
                  ? `Syncing ${syncState.pendingCount} offline ${syncState.pendingCount === 1 ? 'change' : 'changes'}...`
                  : isOffline
                    ? syncState.pendingCount > 0
                      ? `Offline mode · Showing saved data · ${syncState.pendingCount} ${syncState.pendingCount === 1 ? 'change' : 'changes'} waiting to sync`
                      : 'Offline mode · Showing local data · New edits will sync when online'
                    : syncState.pendingCount > 0
                      ? `${syncState.pendingCount} offline ${syncState.pendingCount === 1 ? 'change' : 'changes'} waiting to sync`
                      : syncNotice}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {syncState.pendingCount > 0 && !syncState.syncing && (
                <button
                  type="button"
                  onClick={() => void syncNow()}
                  className="rounded-full border border-amber-300 bg-paper px-2.5 py-0.5 text-[11px] font-medium text-ink transition-colors hover:border-ink"
                >
                  Sync now
                </button>
              )}
              {!isOffline && syncState.pendingCount === 0 && syncNotice && (
                <button
                  type="button"
                  onClick={() => setSyncNotice(null)}
                  className="font-medium text-emerald-700 hover:underline"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        )}

        {viewMode === 'my' && (
          <div className="mt-3 space-y-2.5">
            {lists.length > 0 && (
              <div className="flex items-center gap-2 border-b border-hairline pb-2.5">
                <OptionStrip
                  layout={optionsLayout}
                  ariaLabel="Lists"
                  wrapClassName="flex min-w-0 flex-1 flex-wrap items-center gap-1.5"
                  carouselClassName="flex items-center gap-1.5"
                >
                  {lists.map((l) => {
                    const active = l.id === activeListId;
                    const isSharedWithFamily =
                      l.isOwner === false ||
                      (family.members.length > 0 &&
                        (l.familyShareScope === 'ALL' ||
                          (l.familyShareScope === 'SELECTED' && (l.sharedMemberIds?.length ?? 0) > 0)));
                    return (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => handleSelectList(l.id)}
                        className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors ${active
                            ? 'border-ink bg-ink text-white'
                            : 'border-hairline bg-surface text-ink-secondary hover:text-ink'
                          }`}
                      >
                        {isSharedWithFamily && <Users className="h-3 w-3 opacity-80" strokeWidth={1.5} />}
                        <span>
                          {l.name}
                          {l.isOwner === false && l.ownerName ? ` · ${l.ownerName.split(' ')[0]}` : ''}
                        </span>
                        {l.isPublic && <Globe className="h-3 w-3 opacity-80" strokeWidth={1.5} />}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={openCreateListWithImport}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-dashed border-hairline px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:border-ink hover:text-ink"
                  >
                    <Plus className="h-3 w-3" strokeWidth={1.5} />
                    List
                  </button>
                </OptionStrip>
                {activeList && (
                  <button
                    type="button"
                    onClick={() => openEditList(activeList)}
                    title="Edit active list"
                    aria-label="Edit active list"
                    className="shrink-0 rounded p-1 text-ink-secondary transition-colors hover:text-ink"
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <OptionStrip
                layout={optionsLayout}
                ariaLabel="Groups"
                wrapClassName="flex min-w-0 flex-1 flex-wrap items-center gap-x-5 gap-y-2 text-[15px]"
                carouselClassName="flex items-center gap-5 text-[15px]"
              >
                <button
                  type="button"
                  onClick={() => setActiveFilter('ALL')}
                  className={`shrink-0 whitespace-nowrap pb-1 ${activeFilter === 'ALL' ? 'border-b-2 border-ink font-medium text-ink' : 'text-ink-secondary'}`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFilter('GENERAL')}
                  className={`shrink-0 whitespace-nowrap pb-1 ${activeFilter === 'GENERAL' ? 'border-b-2 border-ink font-medium text-ink' : 'text-ink-secondary'}`}
                >
                  General
                </button>
                {taxonomies
                  .filter((t) => !t.isGeneral)
                  .map((t) => (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() => setActiveFilter(t.id)}
                      className={`shrink-0 whitespace-nowrap pb-1 ${activeFilter === t.id ? 'border-b-2 border-ink font-medium text-ink' : 'text-ink-secondary'}`}
                    >
                      {t.name}
                    </button>
                  ))}
              </OptionStrip>
              {lists.length > 1 && activeList && (
                <button
                  type="button"
                  onClick={openImportToActiveList}
                  title="Import items, foods, or groups from another list"
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-hairline bg-paper px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:border-ink"
                >
                  <Download className="h-3 w-3" strokeWidth={1.5} />
                  Import
                </button>
              )}
            </div>

            {foods.length > 0 && (
              <div className="flex items-center gap-2.5 border-t border-hairline pt-2.5">
                <span className="shrink-0 text-[11px] font-medium uppercase tracking-wider text-ink-secondary">
                  Foods
                </span>
                <OptionStrip
                  layout={optionsLayout}
                  ariaLabel="Foods"
                  wrapClassName="flex min-w-0 flex-1 flex-wrap items-center gap-2"
                  carouselClassName="flex items-center gap-2"
                >
                  {foods.map((f) => {
                    const active = activeFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setActiveFilter(f.id)}
                        className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-sm font-medium transition-colors ${active
                            ? 'border-ink bg-ink text-white'
                            : 'border-hairline bg-surface text-ink-secondary hover:text-ink'
                          }`}
                      >
                        {f.name}
                      </button>
                    );
                  })}
                </OptionStrip>
              </div>
            )}

            {importStatusMessage && (
              <div className="flex items-center justify-between rounded-ferio border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800">
                <span>{importStatusMessage}</span>
                <button
                  type="button"
                  onClick={() => setImportStatusMessage(null)}
                  className="ml-3 font-medium text-emerald-700 hover:underline"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      {viewMode === 'settings' && (
        <section className="space-y-6 py-5" aria-label="Settings">
          <div className="flex items-center justify-between border-b border-hairline pb-3">
            <div>
              <h2 className="text-lg font-semibold text-ink">Settings</h2>
              <p className="text-xs text-ink-secondary">Customize navigation layout and offline sync.</p>
            </div>
            <Button variant="secondary" onClick={() => setViewMode('my')}>
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
              Back
            </Button>
          </div>

          <div className="space-y-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                Options display layout
              </p>
              <p className="mt-0.5 text-sm text-ink-secondary">
                Choose how Lists, Groups, Foods, and Explore categories display when you have many options.
              </p>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setOptionsLayout('wrap');
                  saveOptionsLayout('wrap');
                }}
                className={`rounded-ferio border p-4 text-left transition-colors ${optionsLayout === 'wrap'
                    ? 'border-ink bg-surface'
                    : 'border-hairline bg-paper hover:border-ink/40'
                  }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">Flex wrap (Show all)</span>
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded-full border ${optionsLayout === 'wrap'
                        ? 'border-ink bg-ink text-white'
                        : 'border-hairline bg-paper text-transparent'
                      }`}
                  >
                    <Check className="h-2.5 w-2.5" strokeWidth={2} />
                  </span>
                </div>
                <p className="mt-1 text-xs text-ink-secondary">
                  Wraps options cleanly across multiple lines without horizontal scrolling.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOptionsLayout('carousel');
                  saveOptionsLayout('carousel');
                }}
                className={`rounded-ferio border p-4 text-left transition-colors ${optionsLayout === 'carousel'
                    ? 'border-ink bg-surface'
                    : 'border-hairline bg-paper hover:border-ink/40'
                  }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">Carousel (Arrow controls)</span>
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded-full border ${optionsLayout === 'carousel'
                        ? 'border-ink bg-ink text-white'
                        : 'border-hairline bg-paper text-transparent'
                      }`}
                  >
                    <Check className="h-2.5 w-2.5" strokeWidth={2} />
                  </span>
                </div>
                <p className="mt-1 text-xs text-ink-secondary">
                  Keeps options on a single clean row with left/right arrow buttons and no scrollbar.
                </p>
              </button>
            </div>
          </div>

          <div className="space-y-3 border-t border-hairline pt-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
              Account &amp; Offline Sync
            </p>
            <div className="divide-y divide-hairline rounded-ferio border border-hairline bg-surface text-sm">
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="text-ink-secondary">Signed in as</span>
                <span className="truncate font-medium text-ink">{user.email}</span>
              </div>
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="text-ink-secondary">Connection</span>
                <span className="font-medium text-ink">{isOffline ? 'Offline mode' : 'Connected'}</span>
              </div>
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="text-ink-secondary">Pending offline changes</span>
                <span className="font-medium tabular-nums text-ink">{syncState.pendingCount}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {syncState.pendingCount > 0 && (
                <Button
                  type="button"
                  disabled={syncState.syncing}
                  onClick={() => void syncNow()}
                >
                  {syncState.syncing ? 'Syncing...' : `Sync now (${syncState.pendingCount})`}
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                disabled={loading || isOffline}
                onClick={() => void loadAll(activeListId, { force: true })}
              >
                Refresh cached data
              </Button>
            </div>
          </div>

          <FamilySettingsSection
            overview={family}
            isOffline={isOffline}
            busy={submitting}
            onOverviewChange={(next) => {
              setFamily(next);
              clientCache.set(CACHE_KEYS.family, next, DEFAULT_LIST_STALE_MS);
            }}
            onMembershipChanged={handleMembershipRefresh}
            onRequestRemoveMember={(member) => setDeleteTarget({ kind: 'familyMember', member })}
            onSessionError={handleSessionReset}
          />
        </section>
      )}

      <div className={viewMode === 'explore' ? 'block' : 'hidden'}>
        <ExploreView
          active={viewMode === 'explore'}
          optionsLayout={optionsLayout}
          query={exploreQuery}
          activeListId={activeListId || undefined}
          onSavedFood={async (saved) => {
            const destListId = saved.listId || activeListId;
            if (destListId) clientCache.markStalePrefix(CACHE_KEYS.listBundle(destListId));
            clientCache.markStalePrefix(CACHE_KEYS.lists);
            clientCache.markStalePrefix('library:');
            await loadAll(destListId, { force: true });
            setActiveFilter(saved.id);
          }}
          onSavedList={async (saved) => {
            clientCache.markStalePrefix(CACHE_KEYS.lists);
            clientCache.markStalePrefix('library:');
            await loadAll(saved.id, { force: true });
            setActiveFilter('ALL');
          }}
          onSessionError={handleSessionReset}
        />
      </div>

      <div className={viewMode === 'my' ? 'block' : 'hidden'}>
        {!activeGroup && !activeFood && (baseFiltered.length > 0 || badgeFilter !== 'ALL') && (
          <section className="flex flex-wrap items-center gap-2.5 border-b border-hairline py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="truncate text-sm font-semibold text-ink">
                {activeFilter === 'GENERAL' ? 'General' : 'All items'}
              </h2>
              <span className="shrink-0 text-xs tabular-nums text-ink-secondary">
                {filtered.length} {filtered.length === 1 ? 'item' : 'items'}
              </span>
            </div>
            <BadgeFilterDropdown
              badges={badges}
              selectedBadgeId={badgeFilter}
              items={baseFiltered}
              onChange={setBadgeFilter}
              className="ml-auto"
            />
          </section>
        )}

        {activeGroup && (
          <section className="flex flex-wrap items-center gap-2.5 border-b border-hairline py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="truncate text-sm font-semibold text-ink">{activeGroup.name}</h2>
              <span className="shrink-0 text-xs tabular-nums text-ink-secondary">
                {filtered.length} {filtered.length === 1 ? 'item' : 'items'}
              </span>
            </div>
            <Button
              variant="ghost"
              onClick={() => setDeleteTarget({ kind: 'group', group: activeGroup })}
              aria-label={`Delete group ${activeGroup.name}`}
              className="px-2 py-1 text-xs text-rose-700 hover:bg-rose-50 hover:text-rose-800"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
              Delete group
            </Button>
            <BadgeFilterDropdown
              badges={badges}
              selectedBadgeId={badgeFilter}
              items={baseFiltered}
              onChange={setBadgeFilter}
              className="ml-auto"
            />
          </section>
        )}

        {activeFood && (
          <section className="border-b border-hairline py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-base font-semibold text-ink">{activeFood.name}</h2>
                  <span className="text-sm tabular-nums text-ink-secondary">
                    {filtered.length} {filtered.length === 1 ? 'item' : 'items'}
                  </span>
                  {activeFood.isPublic && (
                    <span className="rounded-full border border-hairline bg-surface px-2.5 py-0.5 text-xs font-medium text-ink-secondary">
                      Explore
                    </span>
                  )}
                  {activeFood.isShared && (
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                      Shared
                    </span>
                  )}
                  {(activeFood.ratingCount ?? 0) > 0 && (
                    <StarRatingSummary
                      averageRating={activeFood.averageRating}
                      ratingCount={activeFood.ratingCount}
                    />
                  )}
                </div>
                {activeFood.notes && (
                  <p className="mt-1 whitespace-pre-line text-sm text-ink-secondary">{activeFood.notes}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <BadgeFilterDropdown
                  badges={badges}
                  selectedBadgeId={badgeFilter}
                  items={baseFiltered}
                  onChange={setBadgeFilter}
                  align="left"
                />
                <Button variant="secondary" onClick={() => openAssignFood(activeFood)}>
                  Assign items
                </Button>
                <Button variant="secondary" onClick={() => openCreateIngredient(activeFood.id)}>
                  <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                  New item
                </Button>
                <Button variant="secondary" onClick={() => openShareFood(activeFood)}>
                  <Share2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Share
                </Button>
                <Button variant="ghost" onClick={() => openEditFood(activeFood)} title="Edit food" aria-label="Edit food">
                  <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => setDeleteTarget({ kind: 'food', food: activeFood })}
                  title="Delete food"
                  aria-label={`Delete food ${activeFood.name}`}
                  className="text-ink-secondary hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                </Button>
              </div>
            </div>
            <YoutubeRecipePreview youtubeUrls={activeFood.youtubeUrls} foodName={activeFood.name} />
          </section>
        )}

        {error && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-ferio border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            <span>{error}</span>
            <div className="flex items-center gap-1">
              <Button variant="ghost" onClick={() => loadAll(undefined, { force: true })}>Retry</Button>
              <button type="button" onClick={() => setError(null)} className="text-rose-700" aria-label="Dismiss error">
                <X className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        )}

        <section className="divide-y divide-hairline">
          {loading ? (
            <p className="py-12 text-center text-sm text-ink-secondary">Loading ingredients...</p>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm text-ink-secondary">
                {activeFood
                  ? `No items in ${activeFood.name} yet.`
                  : items.filter((i) => !i.scopedFoodId).length === 0 && foods.length === 0 && !query.trim()
                    ? `No items or foods in ${activeList?.name || 'this list'} yet.`
                    : 'No ingredients match this filter.'}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {activeFood && (
                  <Button variant="secondary" onClick={() => openAssignFood(activeFood)}>
                    Assign existing items
                  </Button>
                )}
                {!activeFood && lists.length > 1 && (
                  <Button variant="secondary" onClick={openImportToActiveList}>
                    Import from list
                  </Button>
                )}
                {!activeFood && (
                  <>
                    <Button variant="secondary" onClick={openCreateFood}>
                      Create food
                    </Button>
                    <Button variant="secondary" onClick={() => setDrawerMode('taxonomy')}>
                      Create group
                    </Button>
                  </>
                )}
                <Button onClick={() => openCreateIngredient(activeFood?.id)}>
                  {activeFood ? 'Add new item' : 'Add item'}
                </Button>
              </div>
            </div>
          ) : (
            visibleItems.map((item) => {
              const priceText = formatPrice(item);
              const qtyText = [item.defaultQty, item.unit].filter(Boolean).join(' ');
              const itemBadges = resolveItemBadges(item, badges);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openItemDetail(item)}
                  className="flex w-full items-start justify-between gap-4 py-3.5 text-left transition-colors hover:bg-surface/60"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-base font-medium text-ink">{item.name}</p>
                      {itemBadges.map((b) => (
                        <ItemBadgePill key={b.id} badge={b} />
                      ))}
                    </div>
                    {(item.qualityNote || item.brand) && (
                      <p className="mt-0.5 text-sm text-ink-secondary">
                        {[item.qualityNote, item.brand].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    {item.additionalNote && (
                      <p className="mt-0.5 whitespace-pre-line text-xs text-ink-secondary">
                        {item.additionalNote}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    {priceText && <p className="text-base font-medium text-ink">{priceText}</p>}
                    {item.askingPrice != null && (
                      <p className="text-xs text-ink-secondary">Ask ৳{item.askingPrice}</p>
                    )}
                    {qtyText && <p className="text-sm text-ink-secondary">{qtyText}</p>}
                  </div>
                </button>
              );
            })
          )}
        </section>

        {!loading && (
          <InfiniteScrollDock
            loadedCount={visibleItems.length}
            totalCount={filtered.length}
            startPage={safeMyStart}
            endPage={safeMyEnd}
            totalPages={myTotalPages}
            hasMore={safeMyEnd < myTotalPages}
            itemLabel="items"
            onLoadMore={() => setMyEndPage((p) => Math.min(myTotalPages, p + 1))}
            onJumpToPage={(page) => {
              setMyStartPage(page);
              setMyEndPage(page);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
      </div>

      {drawerMode && (
        <div className="fixed inset-0 z-20 flex items-end justify-center bg-ink/20">
          <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-t-ferio border-t border-hairline bg-paper p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-ink">
                {drawerMode === 'list' && 'Create list'}
                {drawerMode === 'editList' && `Edit ${selectedList?.name || 'list'}`}
                {drawerMode === 'importToList' && `Import into ${activeList?.name || 'list'}`}
                {drawerMode === 'ingredient' && 'Add ingredient'}
                {drawerMode === 'taxonomy' && 'Create group'}
                {drawerMode === 'food' && 'Create food'}
                {drawerMode === 'editFood' && `Edit ${selectedFood?.name || 'food'}`}
                {drawerMode === 'assignFood' && `Assign items to ${selectedFood?.name || 'food'}`}
                {drawerMode === 'shareFood' && `Share ${selectedFood?.name || 'food'}`}
                {drawerMode === 'itemDetail' && (selectedItem?.name || 'Item')}
              </h2>
              <button type="button" onClick={() => setDrawerMode(null)} className="text-ink-secondary" aria-label="Close">
                <X className="h-5 w-5" strokeWidth={1.5} />
              </button>
            </div>

            {(drawerMode === 'list' || (drawerMode === 'editList' && selectedList)) && (
              <form onSubmit={drawerMode === 'list' ? handleCreateList : handleUpdateList} className="space-y-3">
                <Input
                  required
                  value={listName}
                  onChange={(e) => setListName(e.target.value)}
                  placeholder="List name (e.g. Monthly Bazar, Hostel)"
                />
                <Textarea
                  rows={2}
                  value={listDescription}
                  onChange={(e) => setListDescription(e.target.value)}
                  placeholder="Description (optional)"
                />
                <ListSharingFields
                  isOwner={drawerMode === 'list' || selectedList?.isOwner !== false}
                  ownerName={selectedList?.ownerName}
                  isPublic={listIsPublic}
                  familyShareScope={listFamilyScope}
                  sharedMemberIds={listSharedMemberIds}
                  familyMembers={family.members}
                  onChangePublic={setListIsPublic}
                  onChangeFamilyScope={setListFamilyScope}
                  onChangeSharedMemberIds={setListSharedMemberIds}
                />

                {drawerMode === 'list' ? (
                  <>
                    <ListImportPicker
                      library={importLibrary}
                      loading={importLoading}
                      selectedGroupIds={importGroupIds}
                      selectedFoodIds={importFoodIds}
                      selectedIngredientIds={importIngredientIds}
                      onChangeGroupIds={setImportGroupIds}
                      onChangeFoodIds={setImportFoodIds}
                      onChangeIngredientIds={setImportIngredientIds}
                      title="Include items, foods, or groups from existing lists (optional)"
                    />
                    <Button type="submit" disabled={submitting} className="w-full py-2.5 text-sm">
                      {submitting
                        ? 'Saving...'
                        : totalImportSelected > 0
                          ? `Create list & import (${totalImportSelected})`
                          : 'Create list'}
                    </Button>
                  </>
                ) : (
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <Button type="submit" disabled={submitting} className="flex-1 py-2.5 text-sm">
                        {submitting ? 'Saving...' : 'Update list'}
                      </Button>
                      {!selectedList?.isDefault && selectedList?.isOwner !== false && (
                        <Button
                          type="button"
                          variant="danger"
                          disabled={submitting}
                          onClick={() => selectedList && setDeleteTarget({ kind: 'list', list: selectedList })}
                          aria-label="Delete list"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </Button>
                      )}
                    </div>
                    {selectedList?.isDefault && selectedList?.isOwner !== false && (
                      <p className="text-xs text-ink-secondary">
                        Your initial General List cannot be deleted, but you can rename or toggle public visibility.
                      </p>
                    )}
                  </div>
                )}
              </form>
            )}

            {drawerMode === 'importToList' && activeList && (
              <form onSubmit={handleImportToList} className="space-y-3">
                <ListImportPicker
                  library={importLibrary}
                  loading={importLoading}
                  selectedGroupIds={importGroupIds}
                  selectedFoodIds={importFoodIds}
                  selectedIngredientIds={importIngredientIds}
                  onChangeGroupIds={setImportGroupIds}
                  onChangeFoodIds={setImportFoodIds}
                  onChangeIngredientIds={setImportIngredientIds}
                  title="Select from your other lists"
                />
                <Button
                  type="submit"
                  disabled={submitting || totalImportSelected === 0}
                  className="w-full py-2.5 text-sm"
                >
                  {submitting
                    ? 'Importing...'
                    : totalImportSelected > 0
                      ? `Import into ${activeList.name} (${totalImportSelected})`
                      : 'Select items, foods, or groups to import'}
                </Button>
              </form>
            )}

            {drawerMode === 'ingredient' && (
              <form onSubmit={handleCreateIngredient} className="space-y-3">
                <IngredientFormFields
                  name={ingName}
                  onChangeName={setIngName}
                  buyingNote={ingNote}
                  onChangeBuyingNote={setIngNote}
                  brand={ingBrand}
                  onChangeBrand={setIngBrand}
                  qty={ingQty}
                  onChangeQty={setIngQty}
                  unit={ingUnit}
                  onChangeUnit={setIngUnit}
                  askingPrice={ingAskingPrice}
                  onChangeAskingPrice={setIngAskingPrice}
                  buyingPrice={ingPrice}
                  onChangeBuyingPrice={setIngPrice}
                  additionalNote={ingAdditionalNote}
                  onChangeAdditionalNote={setIngAdditionalNote}
                  badges={badges}
                  badgeIds={ingBadgeIds}
                  onChangeBadgeIds={setIngBadgeIds}
                  onCreateBadge={handleCreateBadge}
                  onRequestDeleteBadge={(badge) => setDeleteTarget({ kind: 'badge', badge })}
                  isGeneral={ingGeneral}
                  onChangeGeneral={setIngGeneral}
                  taxonomies={taxonomies}
                  taxonomyIds={ingTaxIds}
                  onChangeTaxonomyIds={setIngTaxIds}
                />
                {foods.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-ink-secondary">Foods</p>
                    <div className="flex flex-wrap gap-1.5">
                      {foods.map((f) => (
                        <button type="button" key={f.id} onClick={() => toggleId(ingFoodIds, f.id, setIngFoodIds)}>
                          <Badge active={ingFoodIds.includes(f.id)}>{f.name}</Badge>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <Button type="submit" disabled={submitting} className="mt-2 w-full py-2.5 text-sm">
                  {submitting ? 'Saving...' : 'Save ingredient'}
                </Button>
              </form>
            )}

            {drawerMode === 'taxonomy' && (
              <form onSubmit={handleCreateTaxonomy} className="space-y-3">
                <select
                  value={taxType}
                  onChange={(e) => setTaxType(e.target.value as TaxonomyType)}
                  className="w-full rounded-ferio border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
                >
                  <option value="SEGMENT">Segment</option>
                  <option value="CATEGORY">Category</option>
                  <option value="MENU">Menu</option>
                </select>
                <Input required value={taxName} onChange={(e) => setTaxName(e.target.value)} placeholder="Name (e.g. Friday Polao, Eid Bazar)" />
                <Button type="submit" disabled={submitting} className="w-full py-2.5 text-sm">
                  {submitting ? 'Saving...' : 'Save group'}
                </Button>
              </form>
            )}

            {(drawerMode === 'food' || (drawerMode === 'editFood' && selectedFood)) && (
              <form onSubmit={drawerMode === 'food' ? handleCreateFood : handleUpdateFood} className="space-y-3">
                <Input
                  required
                  value={foodName}
                  onChange={(e) => setFoodName(e.target.value)}
                  placeholder="Food name (e.g. Shuji, Khichuri)"
                />
                <Textarea
                  rows={3}
                  value={foodNotes}
                  onChange={(e) => setFoodNotes(e.target.value)}
                  placeholder="Description, cooking steps, or prep notes (optional)"
                />
                <select
                  value={foodTaxId}
                  onChange={(e) => setFoodTaxId(e.target.value)}
                  className="w-full rounded-ferio border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
                >
                  <option value="">No group (standalone food)</option>
                  {taxonomies.map((t) => (
                    <option key={t.id} value={t.id}>{t.type}: {t.name}</option>
                  ))}
                </select>

                <div className="space-y-2 border-t border-hairline pt-3">
                  <label className="flex items-center gap-2 text-xs text-ink">
                    <input
                      type="checkbox"
                      checked={foodIsPublic}
                      onChange={(e) => setFoodIsPublic(e.target.checked)}
                    />
                    Publish to Explore (let others view, rate, and save)
                  </label>
                  {foodIsPublic && (
                    <div className="space-y-2">
                      <Input
                        value={foodExploreCategory}
                        onChange={(e) => setFoodExploreCategory(e.target.value)}
                        placeholder="Explore category (e.g. Breakfast, Dinner, Snacks)"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {['Breakfast', 'Lunch', 'Dinner', 'Snacks', 'Dessert', 'Drinks', 'Eid & Feast'].map((cat) => (
                          <button
                            type="button"
                            key={cat}
                            onClick={() => setFoodExploreCategory(cat)}
                          >
                            <Badge active={foodExploreCategory.trim().toLowerCase() === cat.toLowerCase()}>
                              {cat}
                            </Badge>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <YoutubeRecipeField foodName={foodName} values={foodYoutubeUrls} onChange={setFoodYoutubeUrls} />

                {drawerMode === 'food' && items.length > 0 && (
                  <div className="border-t border-hairline pt-3">
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-ink-secondary">
                        Assign existing items
                      </p>
                      <span className="text-xs tabular-nums text-ink-secondary">{foodAssignIds.length} selected</span>
                    </div>
                    <Input
                      value={assignQuery}
                      onChange={(e) => setAssignQuery(e.target.value)}
                      placeholder="Filter existing items..."
                      className="mb-2"
                    />
                    <div className="max-h-44 divide-y divide-hairline overflow-y-auto rounded-ferio border border-hairline">
                      {assignableItems.map((item) => {
                        const checked = foodAssignIds.includes(item.id);
                        return (
                          <button
                            type="button"
                            key={item.id}
                            onClick={() => toggleId(foodAssignIds, item.id, setFoodAssignIds)}
                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-surface"
                          >
                            <span className="min-w-0 truncate text-ink">
                              {item.name}
                              {item.brand ? <span className="text-ink-secondary"> · {item.brand}</span> : null}
                            </span>
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${checked ? 'border-ink bg-ink text-white' : 'border-hairline bg-paper'
                                }`}
                            >
                              {checked && <Check className="h-3 w-3" strokeWidth={2} />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {drawerMode === 'food' ? (
                  <Button type="submit" disabled={submitting} className="w-full py-2.5 text-sm">
                    {submitting ? 'Saving...' : 'Save food'}
                  </Button>
                ) : (
                  <div className="flex gap-2">
                    <Button type="submit" disabled={submitting} className="flex-1 py-2.5 text-sm">
                      {submitting ? 'Saving...' : 'Update food'}
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      disabled={submitting}
                      onClick={() => selectedFood && setDeleteTarget({ kind: 'food', food: selectedFood })}
                      aria-label="Delete food"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                    </Button>
                  </div>
                )}
              </form>
            )}

            {drawerMode === 'assignFood' && selectedFood && (
              <form onSubmit={handleSaveFoodAssignments} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs tabular-nums text-ink-secondary">{foodAssignIds.length} items selected</span>
                  <Button type="button" variant="secondary" onClick={() => openCreateIngredient(selectedFood.id)}>
                    <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Create new item
                  </Button>
                </div>
                <Input
                  value={assignQuery}
                  onChange={(e) => setAssignQuery(e.target.value)}
                  placeholder="Search your items..."
                />
                {assignableItems.length === 0 ? (
                  <p className="py-6 text-center text-xs text-ink-secondary">No items found.</p>
                ) : (
                  <div className="max-h-64 divide-y divide-hairline overflow-y-auto rounded-ferio border border-hairline">
                    {assignableItems.map((item) => {
                      const checked = foodAssignIds.includes(item.id);
                      return (
                        <button
                          type="button"
                          key={item.id}
                          onClick={() => toggleId(foodAssignIds, item.id, setFoodAssignIds)}
                          className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-xs hover:bg-surface"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-ink">{item.name}</p>
                            {(item.qualityNote || item.brand) && (
                              <p className="truncate text-[11px] text-ink-secondary">
                                {[item.qualityNote, item.brand].filter(Boolean).join(' · ')}
                              </p>
                            )}
                          </div>
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${checked ? 'border-ink bg-ink text-white' : 'border-hairline bg-paper'
                              }`}
                          >
                            {checked && <Check className="h-3 w-3" strokeWidth={2} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <Button type="submit" disabled={submitting} className="w-full py-2.5 text-sm">
                  {submitting ? 'Saving...' : 'Save food items'}
                </Button>
              </form>
            )}

            {drawerMode === 'shareFood' && selectedFood && (
              <div className="space-y-4">
                <p className="text-xs text-ink-secondary">
                  Anyone with this link can view {selectedFood.name} and its items, and save a copy to their own Bajar Tracker account.
                </p>

                {selectedFood.isShared && shareUrl ? (
                  <>
                    <div className="flex items-center gap-2 rounded-ferio border border-hairline bg-surface p-2">
                      <input
                        readOnly
                        value={shareUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        className="min-w-0 flex-1 bg-transparent px-1 text-xs text-ink focus:outline-none"
                      />
                      <Button type="button" onClick={handleCopyShareUrl}>
                        {copiedShare ? <Check className="h-3.5 w-3.5" strokeWidth={1.5} /> : <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />}
                        {copiedShare ? 'Copied' : 'Copy link'}
                      </Button>
                    </div>
                    {copiedShare && (
                      <p className="text-xs text-emerald-700">Share link copied. Send it to anyone you want to share this food with.</p>
                    )}
                    <div className="flex justify-end border-t border-hairline pt-3">
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={submitting}
                        onClick={() => handleToggleShare(selectedFood, false)}
                      >
                        Stop sharing
                      </Button>
                    </div>
                  </>
                ) : (
                  <Button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleToggleShare(selectedFood, true)}
                    className="w-full py-2.5 text-sm"
                  >
                    {submitting ? 'Creating link...' : 'Enable share link'}
                  </Button>
                )}
              </div>
            )}

            {drawerMode === 'itemDetail' && selectedItem && (
              <div className="space-y-4">
                <div className="flex gap-1 rounded-ferio border border-hairline bg-surface p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setItemTab('price')}
                    className={`flex-1 rounded-[7px] py-1.5 font-medium transition-colors ${itemTab === 'price' ? 'bg-paper text-ink' : 'text-ink-secondary'
                      }`}
                  >
                    Price &amp; history
                  </button>
                  <button
                    type="button"
                    onClick={() => setItemTab('details')}
                    className={`flex-1 rounded-[7px] py-1.5 font-medium transition-colors ${itemTab === 'details' ? 'bg-paper text-ink' : 'text-ink-secondary'
                      }`}
                  >
                    Edit details
                  </button>
                </div>

                {itemTab === 'price' ? (
                  <form onSubmit={handleUpdatePrice} className="space-y-3">
                    <Input required type="number" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} placeholder="Current price (BDT)" />
                    <Input value={newMarketNote} onChange={(e) => setNewMarketNote(e.target.value)} placeholder="Market note (optional, e.g. Karwan Bazar)" />
                    <div className="flex gap-2">
                      <Button type="submit" disabled={submitting} className="flex-1 py-2.5 text-sm">
                        {submitting ? 'Saving...' : 'Log price'}
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        disabled={submitting}
                        onClick={() => setDeleteTarget({ kind: 'item', item: selectedItem })}
                        aria-label="Delete item"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                      </Button>
                    </div>
                    {selectedItem.priceHistory.length > 0 && (
                      <div className="mt-4 border-t border-hairline pt-3">
                        <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-ink-secondary">Price history</p>
                        <ul className="divide-y divide-hairline text-xs">
                          {selectedItem.priceHistory.map((log) => (
                            <li key={log.id} className="flex items-center justify-between gap-3 py-1.5 tabular-nums">
                              <span className="min-w-0 truncate text-ink-secondary">
                                {log.recordedAt}{log.marketNote ? ` · ${log.marketNote}` : ''}
                              </span>
                              <div className="flex shrink-0 items-center gap-2">
                                <span className="font-medium text-ink">৳{log.price}{log.unit ? `/${log.unit}` : ''}</span>
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => setDeleteTarget({ kind: 'priceLog', item: selectedItem, log })}
                                  title="Delete price entry"
                                  aria-label={`Delete price entry ৳${log.price}`}
                                  className="rounded p-1 text-ink-secondary/75 transition-colors hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </form>
                ) : (
                  <form onSubmit={handleUpdateItemDetails} className="space-y-3">
                    <IngredientFormFields
                      name={editIngName}
                      onChangeName={setEditIngName}
                      namePlaceholder="Ingredient name"
                      buyingNote={editIngNote}
                      onChangeBuyingNote={setEditIngNote}
                      buyingNotePlaceholder="Buying note"
                      brand={editIngBrand}
                      onChangeBrand={setEditIngBrand}
                      brandPlaceholder="Brand"
                      qty={editIngQty}
                      onChangeQty={setEditIngQty}
                      unit={editIngUnit}
                      onChangeUnit={setEditIngUnit}
                      askingPrice={editIngAskingPrice}
                      onChangeAskingPrice={setEditIngAskingPrice}
                      buyingPrice={editIngBuyingPrice}
                      onChangeBuyingPrice={setEditIngBuyingPrice}
                      additionalNote={editIngAdditionalNote}
                      onChangeAdditionalNote={setEditIngAdditionalNote}
                      badges={badges}
                      badgeIds={editIngBadgeIds}
                      onChangeBadgeIds={setEditIngBadgeIds}
                      onCreateBadge={handleCreateBadge}
                      onRequestDeleteBadge={(badge) => setDeleteTarget({ kind: 'badge', badge })}
                      isGeneral={editIngGeneral}
                      onChangeGeneral={setEditIngGeneral}
                      taxonomies={taxonomies}
                      taxonomyIds={editIngTaxIds}
                      onChangeTaxonomyIds={setEditIngTaxIds}
                      scopedFoodHint={Boolean(selectedItem.scopedFoodId)}
                    />
                    <div className="flex gap-2">
                      <Button type="submit" disabled={submitting} className="flex-1 py-2.5 text-sm">
                        {submitting ? 'Saving...' : 'Save changes'}
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        disabled={submitting}
                        onClick={() => setDeleteTarget({ kind: 'item', item: selectedItem })}
                        aria-label="Delete item"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget && deleteDialogMeta)}
        title={deleteDialogMeta?.title || ''}
        description={deleteDialogMeta?.description || ''}
        confirmLabel={deleteDialogMeta?.confirmLabel || 'Delete'}
        loading={submitting}
        onCancel={() => {
          if (!submitting) setDeleteTarget(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </main>
  );
}
