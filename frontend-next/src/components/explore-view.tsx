'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Play, X } from 'lucide-react';
import { InfiniteScrollDock } from '@/components/infinite-scroll-dock';
import { StarRatingInput, StarRatingSummary } from '@/components/star-rating';
import { YoutubeRecipePreview } from '@/components/youtube-recipe-preview';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { formatPrice } from '@/lib/format';
import type { BajarList, ExploreFoodItem, ExploreListEntry, FoodItem } from '@/lib/types';

interface ExploreViewProps {
  query: string;
  activeListId?: string;
  onSavedFood: (food: FoodItem) => Promise<void> | void;
  onSavedList: (list: BajarList) => Promise<void> | void;
  onSessionError: (err: unknown) => boolean;
}

const EXPLORE_PAGE_SIZE = 12;

export function ExploreView({ query, activeListId, onSavedFood, onSavedList, onSessionError }: ExploreViewProps) {
  const [exploreTab, setExploreTab] = useState<'foods' | 'lists'>('foods');

  // Foods state
  const [categories, setCategories] = useState<string[]>([]);
  const [items, setItems] = useState<ExploreFoodItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [startPage, setStartPage] = useState(1);
  const [endPage, setEndPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [selected, setSelected] = useState<ExploreFoodItem | null>(null);
  const [ratingSubmitting, setRatingSubmitting] = useState(false);

  // Lists state
  const [publicLists, setPublicLists] = useState<ExploreListEntry[]>([]);
  const [listTotalCount, setListTotalCount] = useState(0);
  const [listStartPage, setListStartPage] = useState(1);
  const [listEndPage, setListEndPage] = useState(1);
  const [listTotalPages, setListTotalPages] = useState(1);
  const [selectedList, setSelectedList] = useState<ExploreListEntry | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedFoodId, setSavedFoodId] = useState<string | null>(null);
  const [savedListId, setSavedListId] = useState<string | null>(null);

  const fetchFoodsPage = useCallback(
    async (page: number, mode: 'replace' | 'append') => {
      if (mode === 'replace') setLoading(true);
      else setLoadingMore(true);
      setError(null);
      try {
        const res = await api.getExploreFoods({
          category: categoryFilter,
          q: query,
          page,
          limit: EXPLORE_PAGE_SIZE,
        });
        setCategories(res.categories);
        setTotalCount(res.total);
        setTotalPages(res.totalPages);
        if (mode === 'append') {
          setItems((prev) => {
            const seen = new Set(prev.map((p) => p.id));
            return [...prev, ...res.items.filter((i) => !seen.has(i.id))];
          });
          setEndPage(res.page);
        } else {
          setItems(res.items);
          setStartPage(res.page);
          setEndPage(res.page);
        }
      } catch (err: any) {
        if (!onSessionError(err)) {
          setError(err?.message || 'Unable to load Explore foods. Try again.');
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [categoryFilter, query, onSessionError],
  );

  const fetchListsPage = useCallback(
    async (page: number, mode: 'replace' | 'append') => {
      if (mode === 'replace') setLoading(true);
      else setLoadingMore(true);
      setError(null);
      try {
        const res = await api.getExploreLists({
          q: query,
          page,
          limit: EXPLORE_PAGE_SIZE,
        });
        setListTotalCount(res.total);
        setListTotalPages(res.totalPages);
        if (mode === 'append') {
          setPublicLists((prev) => {
            const seen = new Set(prev.map((p) => p.id));
            return [...prev, ...res.items.filter((i) => !seen.has(i.id))];
          });
          setListEndPage(res.page);
        } else {
          setPublicLists(res.items);
          setListStartPage(res.page);
          setListEndPage(res.page);
        }
      } catch (err: any) {
        if (!onSessionError(err)) {
          setError(err?.message || 'Unable to load public lists. Try again.');
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [query, onSessionError],
  );

  useEffect(() => {
    if (exploreTab === 'foods') {
      fetchFoodsPage(1, 'replace');
    } else {
      fetchListsPage(1, 'replace');
    }
  }, [exploreTab, fetchFoodsPage, fetchListsPage]);

  const handleLoadMore = useCallback(() => {
    if (loadingMore) return;
    if (exploreTab === 'foods') {
      if (endPage < totalPages) fetchFoodsPage(endPage + 1, 'append');
    } else {
      if (listEndPage < listTotalPages) fetchListsPage(listEndPage + 1, 'append');
    }
  }, [exploreTab, loadingMore, endPage, totalPages, listEndPage, listTotalPages, fetchFoodsPage, fetchListsPage]);

  const handleJumpToPage = useCallback(
    (targetPage: number) => {
      if (loadingMore) return;
      if (exploreTab === 'foods') {
        fetchFoodsPage(targetPage, 'replace');
      } else {
        fetchListsPage(targetPage, 'replace');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [exploreTab, loadingMore, fetchFoodsPage, fetchListsPage],
  );

  const openFood = (item: ExploreFoodItem) => {
    setSelected(item);
    setSavedFoodId(null);
    setError(null);
  };

  const openPublicList = (list: ExploreListEntry) => {
    setSelectedList(list);
    setSavedListId(null);
    setError(null);
  };

  const handleRate = async (rating: number) => {
    if (!selected || selected.isOwner) return;
    setRatingSubmitting(true);
    setError(null);
    try {
      const summary = await api.rateExploreFood(selected.id, rating);
      const patch = (item: ExploreFoodItem) =>
        item.id === selected.id
          ? {
              ...item,
              averageRating: summary.averageRating,
              ratingCount: summary.ratingCount,
              myRating: summary.myRating,
            }
          : item;
      setSelected((prev) => (prev ? patch(prev) : null));
      setItems((prev) => prev.map(patch));
    } catch (err: any) {
      if (!onSessionError(err)) {
        setError(err?.message || 'Could not submit rating. Try again.');
      }
    } finally {
      setRatingSubmitting(false);
    }
  };

  const handleSaveFood = async () => {
    if (!selected || selected.isOwner || selected.isSaved) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await api.saveExploreFood(selected.id, activeListId);
      setSavedFoodId(saved.id);
      const patch = (item: ExploreFoodItem) => (item.id === selected.id ? { ...item, isSaved: true } : item);
      setSelected((prev) => (prev ? patch(prev) : null));
      setItems((prev) => prev.map(patch));
      await onSavedFood(saved);
    } catch (err: any) {
      if (!onSessionError(err)) {
        setError(err?.message || 'Could not save this food. Try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveList = async () => {
    if (!selectedList || selectedList.isOwner || selectedList.isSaved) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await api.saveExploreList(selectedList.id);
      setSavedListId(saved.id);
      const patch = (entry: ExploreListEntry) =>
        entry.id === selectedList.id ? { ...entry, isSaved: true } : entry;
      setSelectedList((prev) => (prev ? patch(prev) : null));
      setPublicLists((prev) => prev.map(patch));
      await onSavedList(saved);
    } catch (err: any) {
      if (!onSessionError(err)) {
        setError(err?.message || 'Could not save this list. Try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline py-2.5">
        <div className="inline-flex items-center rounded-full border border-hairline bg-surface p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setExploreTab('foods')}
            className={`rounded-full px-3 py-1 font-medium transition-colors ${
              exploreTab === 'foods' ? 'bg-ink text-white' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Foods
          </button>
          <button
            type="button"
            onClick={() => setExploreTab('lists')}
            className={`rounded-full px-3 py-1 font-medium transition-colors ${
              exploreTab === 'lists' ? 'bg-ink text-white' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Lists
          </button>
        </div>

        {exploreTab === 'foods' && (
          <nav className="flex min-w-0 flex-1 gap-4 overflow-x-auto text-[15px]">
            <button
              type="button"
              onClick={() => setCategoryFilter('ALL')}
              className={`whitespace-nowrap pb-1 ${
                categoryFilter === 'ALL' ? 'border-b-2 border-ink font-medium text-ink' : 'text-ink-secondary'
              }`}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                type="button"
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`whitespace-nowrap pb-1 ${
                  categoryFilter === cat ? 'border-b-2 border-ink font-medium text-ink' : 'text-ink-secondary'
                }`}
              >
                {cat}
              </button>
            ))}
          </nav>
        )}
      </div>

      {error && !selected && !selectedList && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-ferio border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          <span>{error}</span>
          <Button
            variant="ghost"
            onClick={() => (exploreTab === 'foods' ? fetchFoodsPage(1, 'replace') : fetchListsPage(1, 'replace'))}
          >
            Retry
          </Button>
        </div>
      )}

      {exploreTab === 'foods' ? (
        <>
          <section className="divide-y divide-hairline">
            {loading ? (
              <p className="py-12 text-center text-sm text-ink-secondary">Loading community foods...</p>
            ) : items.length === 0 ? (
              <div className="py-16 text-center">
                <p className="text-sm text-ink-secondary">
                  {totalCount === 0 && !query.trim() && categoryFilter === 'ALL'
                    ? 'No foods published to Explore yet. Enable "Publish to Explore" on any food to share it here.'
                    : 'No published foods match this category or search.'}
                </p>
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openFood(item)}
                  className="flex w-full items-start justify-between gap-4 py-3.5 text-left transition-colors hover:bg-surface/60"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-base font-medium text-ink">{item.name}</p>
                      <span className="rounded-full border border-hairline bg-surface px-2.5 py-0.5 text-xs font-medium text-ink-secondary">
                        {item.category}
                      </span>
                      {item.isOwner && (
                        <span className="rounded-full border border-hairline bg-paper px-2.5 py-0.5 text-xs text-ink-secondary">
                          Yours
                        </span>
                      )}
                      {!item.isOwner && item.isSaved && (
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                          Saved
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-sm tabular-nums text-ink-secondary">
                      by {item.ownerName} · {item.ingredients.length}{' '}
                      {item.ingredients.length === 1 ? 'item' : 'items'}
                      {item.youtubeUrls.length > 0 ? ` · ${item.youtubeUrls.length} video` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <StarRatingSummary averageRating={item.averageRating} ratingCount={item.ratingCount} />
                    {item.youtubeUrls.length > 0 && <Play className="h-3 w-3 text-ink-secondary" strokeWidth={1.5} />}
                  </div>
                </button>
              ))
            )}
          </section>

          <InfiniteScrollDock
            loadedCount={items.length}
            totalCount={totalCount}
            startPage={startPage}
            endPage={endPage}
            totalPages={totalPages}
            hasMore={endPage < totalPages}
            loadingMore={loadingMore}
            itemLabel="foods"
            onLoadMore={handleLoadMore}
            onJumpToPage={handleJumpToPage}
          />
        </>
      ) : (
        <>
          <section className="divide-y divide-hairline">
            {loading ? (
              <p className="py-12 text-center text-sm text-ink-secondary">Loading public lists...</p>
            ) : publicLists.length === 0 ? (
              <div className="py-16 text-center">
                <p className="text-sm text-ink-secondary">
                  {listTotalCount === 0 && !query.trim()
                    ? 'No public lists shared yet. Make any of your lists public to share it here.'
                    : 'No public lists match this search.'}
                </p>
              </div>
            ) : (
              publicLists.map((list) => (
                <button
                  key={list.id}
                  type="button"
                  onClick={() => openPublicList(list)}
                  className="flex w-full items-start justify-between gap-4 py-3.5 text-left transition-colors hover:bg-surface/60"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-base font-medium text-ink">{list.name}</p>
                      {list.isOwner && (
                        <span className="rounded-full border border-hairline bg-paper px-2.5 py-0.5 text-xs text-ink-secondary">
                          Yours
                        </span>
                      )}
                      {!list.isOwner && list.isSaved && (
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                          Saved
                        </span>
                      )}
                    </div>
                    {list.description && (
                      <p className="mt-0.5 line-clamp-1 text-sm text-ink-secondary">{list.description}</p>
                    )}
                    <p className="mt-0.5 text-xs tabular-nums text-ink-secondary">
                      by {list.ownerName}
                    </p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <p className="text-sm font-medium text-ink">
                      {list.items.length} {list.items.length === 1 ? 'item' : 'items'}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {list.groupCount} {list.groupCount === 1 ? 'group' : 'groups'}
                    </p>
                  </div>
                </button>
              ))
            )}
          </section>

          <InfiniteScrollDock
            loadedCount={publicLists.length}
            totalCount={listTotalCount}
            startPage={listStartPage}
            endPage={listEndPage}
            totalPages={listTotalPages}
            hasMore={listEndPage < listTotalPages}
            loadingMore={loadingMore}
            itemLabel="lists"
            onLoadMore={handleLoadMore}
            onJumpToPage={handleJumpToPage}
          />
        </>
      )}

      {selected && (
        <div className="fixed inset-0 z-20 flex items-end justify-center bg-ink/20">
          <div className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-t-ferio border-t border-hairline bg-paper p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wider text-ink-secondary">
                  {selected.category} · by {selected.ownerName}
                </p>
                <h2 className="mt-1 text-lg font-semibold text-ink">{selected.name}</h2>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="text-ink-secondary" aria-label="Close">
                <X className="h-5 w-5" strokeWidth={1.5} />
              </button>
            </div>

            {selected.notes && <p className="mt-2 whitespace-pre-line text-sm text-ink-secondary">{selected.notes}</p>}

            <YoutubeRecipePreview youtubeUrls={selected.youtubeUrls} foodName={selected.name} />

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-y border-hairline py-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-ink-secondary">Rating</p>
                <div className="mt-0.5">
                  <StarRatingSummary averageRating={selected.averageRating} ratingCount={selected.ratingCount} />
                </div>
              </div>

              {selected.isOwner ? (
                <span className="text-xs text-ink-secondary">Your published food</span>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-ink-secondary">
                    {selected.myRating ? `Your rating (${selected.myRating}/5)` : 'Rate this food'}
                  </span>
                  <StarRatingInput value={selected.myRating} disabled={ratingSubmitting} onSelect={handleRate} />
                </div>
              )}
            </div>

            {error && (
              <p className="mt-3 rounded-ferio border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {error}
              </p>
            )}

            <div className="mt-4">
              <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-secondary">
                Ingredients ({selected.ingredients.length})
              </p>
              {selected.ingredients.length === 0 ? (
                <p className="py-4 text-sm text-ink-secondary">No ingredients added to this food yet.</p>
              ) : (
                <ul className="divide-y divide-hairline">
                  {selected.ingredients.map((ing) => {
                    const priceText = formatPrice(ing);
                    const qtyText = [ing.defaultQty, ing.unit].filter(Boolean).join(' ');
                    return (
                      <li key={ing.id} className="flex items-start justify-between gap-4 py-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-ink">{ing.name}</p>
                          {(ing.qualityNote || ing.brand) && (
                            <p className="mt-0.5 text-xs text-ink-secondary">
                              {[ing.qualityNote, ing.brand].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          {priceText && <p className="text-sm font-medium text-ink">{priceText}</p>}
                          {qtyText && <p className="text-xs text-ink-secondary">{qtyText}</p>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="mt-4 border-t border-hairline pt-4">
              {selected.isOwner ? (
                <p className="text-xs text-ink-secondary">
                  This is your published food. Other users can save and rate it here.
                </p>
              ) : selected.isSaved || savedFoodId ? (
                <div className="flex items-center justify-between gap-2 rounded-ferio border border-emerald-200 bg-emerald-50 px-3 py-2.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800">
                    <Check className="h-3.5 w-3.5" strokeWidth={2} />
                    {savedFoodId ? 'Saved to your active list (items scoped to this food)' : 'Already saved in your foods'}
                  </span>
                  <Button type="button" variant="secondary" onClick={() => setSelected(null)}>
                    Done
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-ink-secondary">
                    Items stay scoped to this food and won&apos;t duplicate your general list.
                  </p>
                  <Button type="button" onClick={handleSaveFood} disabled={saving} className="w-full py-2.5 text-sm">
                    {saving ? 'Saving...' : 'Save food to my list'}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {selectedList && (
        <div className="fixed inset-0 z-20 flex items-end justify-center bg-ink/20">
          <div className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-t-ferio border-t border-hairline bg-paper p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wider text-ink-secondary">
                  Public list · by {selectedList.ownerName}
                </p>
                <h2 className="mt-1 text-lg font-semibold text-ink">{selectedList.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedList(null)}
                className="text-ink-secondary"
                aria-label="Close"
              >
                <X className="h-5 w-5" strokeWidth={1.5} />
              </button>
            </div>

            {selectedList.description && (
              <p className="mt-2 whitespace-pre-line text-sm text-ink-secondary">{selectedList.description}</p>
            )}

            {selectedList.groups.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {selectedList.groups.map((g) => (
                  <span
                    key={g.id}
                    className="rounded-full border border-hairline bg-surface px-2.5 py-0.5 text-xs text-ink-secondary"
                  >
                    {g.name}
                  </span>
                ))}
              </div>
            )}

            {error && (
              <p className="mt-3 rounded-ferio border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {error}
              </p>
            )}

            <div className="mt-4 border-t border-hairline pt-3">
              <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-secondary">
                Items ({selectedList.items.length})
              </p>
              {selectedList.items.length === 0 ? (
                <p className="py-4 text-sm text-ink-secondary">No items in this list yet.</p>
              ) : (
                <ul className="divide-y divide-hairline">
                  {selectedList.items.map((ing) => {
                    const priceText = formatPrice(ing);
                    const qtyText = [ing.defaultQty, ing.unit].filter(Boolean).join(' ');
                    return (
                      <li key={ing.id} className="flex items-start justify-between gap-4 py-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-ink">{ing.name}</p>
                          {(ing.qualityNote || ing.brand) && (
                            <p className="mt-0.5 text-xs text-ink-secondary">
                              {[ing.qualityNote, ing.brand].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          {priceText && <p className="text-sm font-medium text-ink">{priceText}</p>}
                          {qtyText && <p className="text-xs text-ink-secondary">{qtyText}</p>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="mt-4 border-t border-hairline pt-4">
              {selectedList.isOwner ? (
                <p className="text-xs text-ink-secondary">
                  This is your public list. Other users can view and save a copy to their own lists.
                </p>
              ) : selectedList.isSaved || savedListId ? (
                <div className="flex items-center justify-between gap-2 rounded-ferio border border-emerald-200 bg-emerald-50 px-3 py-2.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800">
                    <Check className="h-3.5 w-3.5" strokeWidth={2} />
                    {savedListId ? 'Saved as a new list in My list' : 'Already saved in your lists'}
                  </span>
                  <Button type="button" variant="secondary" onClick={() => setSelectedList(null)}>
                    Done
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-ink-secondary">
                    Saves as a separate list in your account without mixing into your General List.
                  </p>
                  <Button type="button" onClick={handleSaveList} disabled={saving} className="w-full py-2.5 text-sm">
                    {saving ? 'Saving...' : 'Save list to my lists'}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
