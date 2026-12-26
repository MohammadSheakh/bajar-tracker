'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Globe, LogOut, Pencil, Plus, Search, Share2, Trash2, X } from 'lucide-react';
import { GoogleSignInButton } from '@/components/google-sign-in-button';
import { ExploreView } from '@/components/explore-view';
import { InfiniteScrollDock } from '@/components/infinite-scroll-dock';
import { StarRatingSummary } from '@/components/star-rating';
import { YoutubeRecipeField } from '@/components/youtube-recipe-field';
import { YoutubeRecipePreview } from '@/components/youtube-recipe-preview';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { ApiError, api, getStoredToken } from '@/lib/api';
import { formatPrice } from '@/lib/format';
import type { AuthUser, BajarList, BajarTaxonomy, FoodItem, IngredientItem, TaxonomyType } from '@/lib/types';

type DrawerMode =
  | null
  | 'list'
  | 'editList'
  | 'ingredient'
  | 'taxonomy'
  | 'food'
  | 'editFood'
  | 'assignFood'
  | 'shareFood'
  | 'itemDetail';

const MY_PAGE_SIZE = 10;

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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [viewMode, setViewMode] = useState<'my' | 'explore'>('my');
  const [query, setQuery] = useState('');
  const [exploreQuery, setExploreQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('ALL');
  const [myStartPage, setMyStartPage] = useState(1);
  const [myEndPage, setMyEndPage] = useState(1);
  const [drawerMode, setDrawerMode] = useState<DrawerMode>(null);
  const [selectedItem, setSelectedItem] = useState<IngredientItem | null>(null);
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [selectedList, setSelectedList] = useState<BajarList | null>(null);

  // List create / edit form state
  const [listName, setListName] = useState('');
  const [listDescription, setListDescription] = useState('');
  const [listIsPublic, setListIsPublic] = useState(false);

  // Create ingredient form state
  const [ingName, setIngName] = useState('');
  const [ingBrand, setIngBrand] = useState('');
  const [ingNote, setIngNote] = useState('');
  const [ingQty, setIngQty] = useState('');
  const [ingUnit, setIngUnit] = useState('');
  const [ingPrice, setIngPrice] = useState('');
  const [ingGeneral, setIngGeneral] = useState(true);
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
  const [editIngGeneral, setEditIngGeneral] = useState(true);
  const [editIngTaxIds, setEditIngTaxIds] = useState<string[]>([]);
  const [editIngFoodIds, setEditIngFoodIds] = useState<string[]>([]);

  const handleSessionReset = useCallback((err?: unknown) => {
    if (err instanceof ApiError && err.status === 401) {
      setUser(null);
      setTaxonomies([]);
      setFoods([]);
      setItems([]);
      setDrawerMode(null);
      return true;
    }
    return false;
  }, []);

  const loadAll = useCallback(
    async (preferredListId?: string) => {
      setLoading(true);
      setError(null);
      try {
        const listData = await api.getLists();
        setLists(listData);
        const currentId =
          preferredListId && listData.some((l) => l.id === preferredListId)
            ? preferredListId
            : activeListId && listData.some((l) => l.id === activeListId)
              ? activeListId
              : listData.find((l) => l.isDefault)?.id || listData[0]?.id || '';

        setActiveListId(currentId);
        if (!currentId) {
          setTaxonomies([]);
          setFoods([]);
          setItems([]);
          return;
        }

        const [taxData, foodData, ingData] = await Promise.all([
          api.getTaxonomies(currentId),
          api.getFoods(currentId),
          api.getIngredients(currentId),
        ]);
        setTaxonomies(taxData);
        setFoods(foodData);
        setItems(ingData);
      } catch (err: any) {
        if (!handleSessionReset(err)) {
          setError(err?.message || 'Unable to load your items. Check your connection and retry.');
        }
      } finally {
        setLoading(false);
      }
    },
    [activeListId, handleSessionReset],
  );

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }
    api
      .getMe()
      .then((me) => {
        setUser(me);
        return loadAll();
      })
      .catch(() => {
        api.logout();
        setUser(null);
      })
      .finally(() => {
        setAuthChecking(false);
      });
  }, [loadAll]);

  const handleGoogleCredential = async (idToken: string) => {
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const res = await api.loginWithGoogle(idToken);
      setUser(res.user);
      await loadAll();
    } catch (err: any) {
      setAuthError(err?.message || 'Google sign-in failed. Try again.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = () => {
    api.logout();
    setUser(null);
    setLists([]);
    setActiveListId('');
    setTaxonomies([]);
    setFoods([]);
    setItems([]);
    setDrawerMode(null);
    setSelectedItem(null);
    setSelectedFood(null);
    setSelectedList(null);
    setError(null);
  };

  const activeList = useMemo(() => lists.find((l) => l.id === activeListId) || null, [lists, activeListId]);
  const activeFood = useMemo(() => foods.find((f) => f.id === activeFilter) || null, [foods, activeFilter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesFilter = activeFood
        ? item.foodIds.includes(activeFood.id) || item.scopedFoodId === activeFood.id
        : !item.scopedFoodId &&
          (activeFilter === 'ALL' ||
            (activeFilter === 'GENERAL' && item.isGeneral) ||
            item.taxonomyIds.includes(activeFilter));
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.brand?.toLowerCase().includes(q) ||
        item.qualityNote?.toLowerCase().includes(q);
      return matchesFilter && matchesQuery;
    });
  }, [items, activeFilter, activeFood, query]);

  useEffect(() => {
    setMyStartPage(1);
    setMyEndPage(1);
  }, [activeFilter, query, viewMode]);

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

  const openCreateIngredient = (preselectedFoodId?: string) => {
    setIngName('');
    setIngBrand('');
    setIngNote('');
    setIngQty('');
    setIngUnit('');
    setIngPrice('');
    setIngGeneral(true);
    setIngTaxIds([]);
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
    setSelectedItem(item);
    setItemTab('price');
    setNewPrice(item.lastPrice?.toString() || '');
    setNewMarketNote('');
    setEditIngName(item.name);
    setEditIngBrand(item.brand || '');
    setEditIngNote(item.qualityNote || '');
    setEditIngGeneral(item.isGeneral);
    setEditIngTaxIds(item.taxonomyIds);
    setEditIngFoodIds(item.foodIds);
    setDrawerMode('itemDetail');
  };

  const syncFoodLinksInItems = (foodId: string, ingredientIds: string[]) => {
    const idSet = new Set(ingredientIds);
    setItems((prev) =>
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
    setDrawerMode('list');
  };

  const openEditList = (list: BajarList) => {
    setSelectedList(list);
    setListName(list.name);
    setListDescription(list.description || '');
    setListIsPublic(Boolean(list.isPublic));
    setDrawerMode('editList');
  };

  const handleSelectList = async (listId: string) => {
    if (listId === activeListId) return;
    setActiveFilter('ALL');
    setQuery('');
    await loadAll(listId);
  };

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listName.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await api.createList({
        name: listName.trim(),
        description: listDescription.trim() || undefined,
        isPublic: listIsPublic,
      });
      setActiveFilter('ALL');
      setViewMode('my');
      setDrawerMode(null);
      await loadAll(created.id);
    } catch (err: any) {
      handleActionError(err, 'Could not create list. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedList || !listName.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await api.updateList(selectedList.id, {
        name: listName.trim(),
        description: listDescription.trim(),
        isPublic: listIsPublic,
      });
      setLists((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
      setDrawerMode(null);
    } catch (err: any) {
      handleActionError(err, 'Could not update list. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteList = async (listId: string) => {
    setSubmitting(true);
    setError(null);
    try {
      await api.deleteList(listId);
      setDrawerMode(null);
      setSelectedList(null);
      setActiveFilter('ALL');
      const fallback = lists.find((l) => l.isDefault)?.id || lists.find((l) => l.id !== listId)?.id;
      await loadAll(fallback);
    } catch (err: any) {
      handleActionError(err, 'Could not delete list. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ingName.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await api.createIngredient({
        name: ingName.trim(),
        brand: ingBrand.trim() || undefined,
        qualityNote: ingNote.trim() || undefined,
        defaultQty: ingQty ? Number(ingQty) : undefined,
        unit: ingUnit.trim() || undefined,
        lastPrice: ingPrice ? Number(ingPrice) : undefined,
        isGeneral: ingGeneral,
        taxonomyIds: ingTaxIds,
        foodIds: ingFoodIds,
        listId: activeListId || undefined,
      });
      setItems((prev) => [created, ...prev]);
      setDrawerMode(null);
    } catch (err: any) {
      handleActionError(err, 'Could not save ingredient. Check your input and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateTaxonomy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taxName.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await api.createTaxonomy({
        type: taxType,
        name: taxName.trim(),
        listId: activeListId || undefined,
      });
      setTaxonomies((prev) => [...prev, created]);
      setTaxName('');
      setDrawerMode(null);
    } catch (err: any) {
      handleActionError(err, 'Could not create group. Try another name.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateFood = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!foodName.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await api.createFood({
        name: foodName.trim(),
        notes: foodNotes.trim() || undefined,
        youtubeUrls: foodYoutubeUrls,
        taxonomyId: foodTaxId || undefined,
        isPublic: foodIsPublic,
        exploreCategory: foodIsPublic ? foodExploreCategory.trim() || undefined : undefined,
        ingredientIds: foodAssignIds,
        listId: activeListId || undefined,
      });
      setFoods((prev) => [...prev, created]);
      syncFoodLinksInItems(created.id, created.ingredientIds);
      setViewMode('my');
      setActiveFilter(created.id);
      setDrawerMode(null);
    } catch (err: any) {
      handleActionError(err, 'Could not save food. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateFood = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFood || !foodName.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await api.updateFood(selectedFood.id, {
        name: foodName.trim(),
        notes: foodNotes.trim(),
        youtubeUrls: foodYoutubeUrls,
        taxonomyId: foodTaxId ? foodTaxId : null,
        isPublic: foodIsPublic,
        exploreCategory: foodIsPublic ? foodExploreCategory.trim() || null : null,
      });
      setFoods((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      setDrawerMode(null);
    } catch (err: any) {
      handleActionError(err, 'Could not update food. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveFoodAssignments = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFood) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await api.updateFood(selectedFood.id, { ingredientIds: foodAssignIds });
      setFoods((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      syncFoodLinksInItems(updated.id, foodAssignIds);
      setDrawerMode(null);
    } catch (err: any) {
      handleActionError(err, 'Could not update food items. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteFood = async (foodId: string) => {
    setSubmitting(true);
    setError(null);
    try {
      await api.deleteFood(foodId);
      setFoods((prev) => prev.filter((f) => f.id !== foodId));
      setItems((prev) => prev.map((item) => ({ ...item, foodIds: item.foodIds.filter((id) => id !== foodId) })));
      if (activeFilter === foodId) setActiveFilter('ALL');
      setSelectedFood(null);
      setDrawerMode(null);
    } catch (err: any) {
      handleActionError(err, 'Could not delete food. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleShare = async (food: FoodItem, enable: boolean) => {
    setSubmitting(true);
    setError(null);
    try {
      const updated = enable ? await api.shareFood(food.id) : await api.unshareFood(food.id);
      setFoods((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      setSelectedFood(updated);
      setCopiedShare(false);
    } catch (err: any) {
      handleActionError(err, 'Could not update sharing state. Try again.');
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
    setSubmitting(true);
    setError(null);
    try {
      const updated = await api.updatePrice(selectedItem.id, {
        price: Number(newPrice),
        unit: selectedItem.unit || undefined,
        marketNote: newMarketNote.trim() || undefined,
      });
      setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setSelectedItem(null);
      setDrawerMode(null);
    } catch (err: any) {
      handleActionError(err, 'Could not log price. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateItemDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || !editIngName.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await api.updateIngredient(selectedItem.id, {
        name: editIngName.trim(),
        brand: editIngBrand.trim() || null,
        qualityNote: editIngNote.trim() || null,
        isGeneral: editIngGeneral,
        taxonomyIds: editIngTaxIds,
        foodIds: editIngFoodIds,
      });
      setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setSelectedItem(null);
      setDrawerMode(null);
    } catch (err: any) {
      handleActionError(err, 'Could not update item details. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteIngredient = async (id: string) => {
    setSubmitting(true);
    setError(null);
    try {
      await api.deleteIngredient(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      setSelectedItem(null);
      setDrawerMode(null);
    } catch (err: any) {
      handleActionError(err, 'Could not delete ingredient. Try again.');
    } finally {
      setSubmitting(false);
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
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight text-ink">Bajar Tracker</h1>
            <p className="truncate text-xs text-ink-secondary">{user.name}</p>
          </div>
          <div className="flex items-center gap-1.5">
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
              className={`rounded-full px-3 py-1.5 font-medium transition-colors ${
                viewMode === 'my' ? 'bg-ink text-white' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              My list
            </button>
            <button
              type="button"
              onClick={() => setViewMode('explore')}
              className={`rounded-full px-3 py-1.5 font-medium transition-colors ${
                viewMode === 'explore' ? 'bg-ink text-white' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Explore
            </button>
          </div>
        </div>

        {viewMode === 'my' && (
          <div className="mt-3 space-y-2.5">
            {lists.length > 0 && (
              <div className="flex items-center gap-2 border-b border-hairline pb-2.5">
                <span className="shrink-0 text-[11px] font-medium uppercase tracking-wider text-ink-secondary">
                  Lists
                </span>
                <nav className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto" aria-label="Lists">
                  {lists.map((l) => {
                    const active = l.id === activeListId;
                    return (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => handleSelectList(l.id)}
                        className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          active
                            ? 'border-ink bg-ink text-white'
                            : 'border-hairline bg-surface text-ink-secondary hover:text-ink'
                        }`}
                      >
                        {l.name}
                        {l.isPublic && <Globe className="h-3 w-3 opacity-80" strokeWidth={1.5} />}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={openCreateList}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-dashed border-hairline px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:border-ink hover:text-ink"
                  >
                    <Plus className="h-3 w-3" strokeWidth={1.5} />
                    List
                  </button>
                </nav>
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

            <nav className="flex gap-5 overflow-x-auto text-[15px]" aria-label="Groups">
              <button
                onClick={() => setActiveFilter('ALL')}
                className={`whitespace-nowrap pb-1 ${activeFilter === 'ALL' ? 'border-b-2 border-ink font-medium text-ink' : 'text-ink-secondary'}`}
              >
                All
              </button>
              <button
                onClick={() => setActiveFilter('GENERAL')}
                className={`whitespace-nowrap pb-1 ${activeFilter === 'GENERAL' ? 'border-b-2 border-ink font-medium text-ink' : 'text-ink-secondary'}`}
              >
                General
              </button>
              {taxonomies
                .filter((t) => !t.isGeneral)
                .map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setActiveFilter(t.id)}
                    className={`whitespace-nowrap pb-1 ${activeFilter === t.id ? 'border-b-2 border-ink font-medium text-ink' : 'text-ink-secondary'}`}
                  >
                    {t.name}
                  </button>
                ))}
            </nav>

            {foods.length > 0 && (
              <div className="flex items-center gap-2.5 border-t border-hairline pt-2.5">
                <span className="shrink-0 text-[11px] font-medium uppercase tracking-wider text-ink-secondary">
                  Foods
                </span>
                <nav className="flex gap-2 overflow-x-auto" aria-label="Foods">
                  {foods.map((f) => {
                    const active = activeFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setActiveFilter(f.id)}
                        className={`whitespace-nowrap rounded-full border px-3 py-1 text-sm font-medium transition-colors ${
                          active
                            ? 'border-ink bg-ink text-white'
                            : 'border-hairline bg-surface text-ink-secondary hover:text-ink'
                        }`}
                      >
                        {f.name}
                      </button>
                    );
                  })}
                </nav>
              </div>
            )}
          </div>
        )}
      </header>

      {viewMode === 'explore' ? (
        <ExploreView
          query={exploreQuery}
          activeListId={activeListId || undefined}
          onSavedFood={async (saved) => {
            await loadAll(saved.listId || activeListId);
            setActiveFilter(saved.id);
          }}
          onSavedList={async (saved) => {
            await loadAll(saved.id);
            setActiveFilter('ALL');
          }}
          onSessionError={handleSessionReset}
        />
      ) : (
        <>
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
                </div>
              </div>
              <YoutubeRecipePreview youtubeUrls={activeFood.youtubeUrls} foodName={activeFood.name} />
            </section>
          )}

      {error && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-ferio border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          <span>{error}</span>
          <div className="flex items-center gap-1">
            <Button variant="ghost" onClick={() => loadAll()}>Retry</Button>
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
              {activeFood ? `No items in ${activeFood.name} yet.` : 'No ingredients match this filter.'}
            </p>
            <div className="mt-4 flex justify-center gap-2">
              {activeFood && (
                <Button variant="secondary" onClick={() => openAssignFood(activeFood)}>
                  Assign existing items
                </Button>
              )}
              <Button onClick={() => openCreateIngredient(activeFood?.id)}>
                {activeFood ? 'Add new item' : 'Add ingredient'}
              </Button>
            </div>
          </div>
        ) : (
          visibleItems.map((item) => {
            const priceText = formatPrice(item);
            const qtyText = [item.defaultQty, item.unit].filter(Boolean).join(' ');
            return (
              <button
                key={item.id}
                onClick={() => openItemDetail(item)}
                className="flex w-full items-start justify-between gap-4 py-3.5 text-left transition-colors hover:bg-surface/60"
              >
                <div className="min-w-0">
                  <p className="text-base font-medium text-ink">{item.name}</p>
                  {(item.qualityNote || item.brand) && (
                    <p className="mt-0.5 text-sm text-ink-secondary">
                      {[item.qualityNote, item.brand].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  {priceText && <p className="text-base font-medium text-ink">{priceText}</p>}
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
        </>
      )}

      {drawerMode && (
        <div className="fixed inset-0 z-20 flex items-end justify-center bg-ink/20">
          <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-t-ferio border-t border-hairline bg-paper p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-ink">
                {drawerMode === 'list' && 'Create list'}
                {drawerMode === 'editList' && `Edit ${selectedList?.name || 'list'}`}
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
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={listIsPublic}
                    onChange={(e) => setListIsPublic(e.target.checked)}
                  />
                  Make list public (other logged-in users can view and save it in Explore)
                </label>

                {drawerMode === 'list' ? (
                  <Button type="submit" disabled={submitting} className="w-full py-2.5 text-sm">
                    {submitting ? 'Saving...' : 'Create list'}
                  </Button>
                ) : (
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <Button type="submit" disabled={submitting} className="flex-1 py-2.5 text-sm">
                        {submitting ? 'Saving...' : 'Update list'}
                      </Button>
                      {!selectedList?.isDefault && (
                        <Button
                          type="button"
                          variant="danger"
                          disabled={submitting}
                          onClick={() => selectedList && handleDeleteList(selectedList.id)}
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </Button>
                      )}
                    </div>
                    {selectedList?.isDefault && (
                      <p className="text-xs text-ink-secondary">
                        Your initial General List cannot be deleted, but you can rename or toggle public visibility.
                      </p>
                    )}
                  </div>
                )}
              </form>
            )}

            {drawerMode === 'ingredient' && (
              <form onSubmit={handleCreateIngredient} className="space-y-3">
                <Input required value={ingName} onChange={(e) => setIngName(e.target.value)} placeholder="Ingredient name (e.g. Dherosh)" />
                <Input value={ingNote} onChange={(e) => setIngNote(e.target.value)} placeholder="Buying note (e.g. boti na baccha dekhe)" />
                <div className="grid grid-cols-2 gap-3">
                  <Input value={ingBrand} onChange={(e) => setIngBrand(e.target.value)} placeholder="Brand (optional)" />
                  <Input value={ingPrice} onChange={(e) => setIngPrice(e.target.value)} type="number" placeholder="Price (BDT)" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input value={ingQty} onChange={(e) => setIngQty(e.target.value)} type="number" step="0.01" placeholder="Qty (e.g. 0.5)" />
                  <Input value={ingUnit} onChange={(e) => setIngUnit(e.target.value)} placeholder="Unit (e.g. kg, dojon)" />
                </div>
                <label className="flex items-center gap-2 text-xs text-ink">
                  <input type="checkbox" checked={ingGeneral} onChange={(e) => setIngGeneral(e.target.checked)} />
                  Show under General section
                </label>
                {taxonomies.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-ink-secondary">Groups</p>
                    <div className="flex flex-wrap gap-1.5">
                      {taxonomies.map((t) => (
                        <button type="button" key={t.id} onClick={() => toggleId(ingTaxIds, t.id, setIngTaxIds)}>
                          <Badge active={ingTaxIds.includes(t.id)}>{t.name}</Badge>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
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
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                checked ? 'border-ink bg-ink text-white' : 'border-hairline bg-paper'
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
                      onClick={() => selectedFood && handleDeleteFood(selectedFood.id)}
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
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              checked ? 'border-ink bg-ink text-white' : 'border-hairline bg-paper'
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
                    className={`flex-1 rounded-[7px] py-1.5 font-medium transition-colors ${
                      itemTab === 'price' ? 'bg-paper text-ink' : 'text-ink-secondary'
                    }`}
                  >
                    Price &amp; history
                  </button>
                  <button
                    type="button"
                    onClick={() => setItemTab('details')}
                    className={`flex-1 rounded-[7px] py-1.5 font-medium transition-colors ${
                      itemTab === 'details' ? 'bg-paper text-ink' : 'text-ink-secondary'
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
                      <Button type="button" variant="danger" disabled={submitting} onClick={() => handleDeleteIngredient(selectedItem.id)}>
                        <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                      </Button>
                    </div>
                    {selectedItem.priceHistory.length > 0 && (
                      <div className="mt-4 border-t border-hairline pt-3">
                        <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-ink-secondary">Price history</p>
                        <ul className="divide-y divide-hairline text-xs">
                          {selectedItem.priceHistory.map((log) => (
                            <li key={log.id} className="flex justify-between py-1.5 tabular-nums">
                              <span className="text-ink-secondary">{log.recordedAt}{log.marketNote ? ` · ${log.marketNote}` : ''}</span>
                              <span className="font-medium text-ink">৳{log.price}{log.unit ? `/${log.unit}` : ''}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </form>
                ) : (
                  <form onSubmit={handleUpdateItemDetails} className="space-y-3">
                    <Input required value={editIngName} onChange={(e) => setEditIngName(e.target.value)} placeholder="Ingredient name" />
                    <Input value={editIngNote} onChange={(e) => setEditIngNote(e.target.value)} placeholder="Buying note" />
                    <Input value={editIngBrand} onChange={(e) => setEditIngBrand(e.target.value)} placeholder="Brand" />
                    <label className="flex items-center gap-2 text-xs text-ink">
                      <input type="checkbox" checked={editIngGeneral} onChange={(e) => setEditIngGeneral(e.target.checked)} />
                      Show under General section
                    </label>
                    {selectedItem.scopedFoodId && (
                      <p className="text-[11px] text-ink-secondary">
                        Currently scoped to this food only. Enable above to also keep it in your general list.
                      </p>
                    )}
                    {taxonomies.length > 0 && (
                      <div>
                        <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-ink-secondary">Groups</p>
                        <div className="flex flex-wrap gap-1.5">
                          {taxonomies.map((t) => (
                            <button type="button" key={t.id} onClick={() => toggleId(editIngTaxIds, t.id, setEditIngTaxIds)}>
                              <Badge active={editIngTaxIds.includes(t.id)}>{t.name}</Badge>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {foods.length > 0 && (
                      <div>
                        <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-ink-secondary">Foods</p>
                        <div className="flex flex-wrap gap-1.5">
                          {foods.map((f) => (
                            <button type="button" key={f.id} onClick={() => toggleId(editIngFoodIds, f.id, setEditIngFoodIds)}>
                              <Badge active={editIngFoodIds.includes(f.id)}>{f.name}</Badge>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <Button type="submit" disabled={submitting} className="w-full py-2.5 text-sm">
                      {submitting ? 'Saving...' : 'Save changes'}
                    </Button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
