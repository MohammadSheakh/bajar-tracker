'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Code2 } from 'lucide-react';

const DOCK_COLLAPSED_KEY = 'bajar_pref_dock_collapsed_v1';

interface InfiniteScrollDockProps {
  loadedCount: number;
  totalCount: number;
  startPage: number;
  endPage: number;
  totalPages: number;
  hasMore: boolean;
  loadingMore?: boolean;
  itemLabel?: string;
  onLoadMore: () => void;
  onJumpToPage: (page: number) => void;
}

function buildPageTokens(current: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const tokens: Array<number | 'ellipsis'> = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(totalPages - 1, current + 1);
  if (left > 2) tokens.push('ellipsis');
  for (let p = left; p <= right; p += 1) tokens.push(p);
  if (right < totalPages - 1) tokens.push('ellipsis');
  tokens.push(totalPages);
  return tokens;
}

export function InfiniteScrollDock({
  loadedCount,
  totalCount,
  startPage,
  endPage,
  totalPages,
  hasMore,
  loadingMore = false,
  itemLabel = 'items',
  onLoadMore,
  onJumpToPage,
}: InfiniteScrollDockProps) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(DOCK_COLLAPSED_KEY) === '1') {
        setCollapsed(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(DOCK_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || loadingMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          onLoadMore();
        }
      },
      { rootMargin: '160px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, onLoadMore]);

  const pageTokens = useMemo(() => buildPageTokens(endPage, totalPages), [endPage, totalPages]);

  if (totalCount === 0) {
    return null;
  }

  const pageRangeLabel = startPage === endPage ? `${startPage}` : `${startPage}–${endPage}`;

  return (
    <>
      <div ref={sentinelRef} className="h-4 w-full" aria-hidden="true" />

      {collapsed ? (
        <div className="fixed bottom-3 right-4 z-10 sm:right-6">
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Expand pagination dock"
            aria-expanded={false}
            title={`Show bar (${loadedCount} of ${totalCount} ${itemLabel})`}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-ink text-white transition-opacity hover:opacity-90"
          >
            <Code2 className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      ) : (
        <div className="fixed bottom-3 left-1/2 z-10 w-[calc(100%-1.5rem)] max-w-2xl -translate-x-1/2">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-2xl border border-ink bg-ink px-3.5 py-2.5 text-xs text-white sm:rounded-full sm:py-2">
            <div className="flex items-center gap-2 tabular-nums">
              <span className="text-white/80">
                Loaded <strong className="font-semibold text-emerald-400">{loadedCount}</strong> of{' '}
                <strong className="font-semibold text-white">{totalCount}</strong> {itemLabel}
              </span>
              <span className="text-white/35">·</span>
              <span className="text-white/80">
                Page {pageRangeLabel} of {totalPages}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {totalPages > 1 && (
                <div className="flex items-center gap-0.5 tabular-nums">
                  <button
                    type="button"
                    onClick={() => onJumpToPage(1)}
                    disabled={startPage <= 1 || loadingMore}
                    aria-label="First page"
                    className="hidden rounded p-1 text-white/60 transition-colors hover:text-white disabled:opacity-30 sm:inline-flex"
                  >
                    <ChevronsLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onJumpToPage(Math.max(1, startPage - 1))}
                    disabled={startPage <= 1 || loadingMore}
                    aria-label="Previous page"
                    className="inline-flex rounded p-1 text-white/70 transition-colors hover:text-white disabled:opacity-30"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>

                  {pageTokens.map((tok, idx) =>
                    tok === 'ellipsis' ? (
                      <span key={`e-${idx}`} className="px-1 text-white/40">
                        ..
                      </span>
                    ) : (
                      <button
                        key={tok}
                        type="button"
                        disabled={loadingMore}
                        onClick={() => onJumpToPage(tok)}
                        className={`min-w-[22px] rounded px-1.5 py-0.5 text-center font-medium transition-colors ${
                          tok === endPage
                            ? 'bg-emerald-500 text-ink'
                            : tok >= startPage && tok < endPage
                              ? 'border border-emerald-500/50 text-emerald-300'
                              : 'text-white/70 hover:text-white'
                        }`}
                      >
                        {tok}
                      </button>
                    ),
                  )}

                  <button
                    type="button"
                    onClick={() => onJumpToPage(Math.min(totalPages, endPage + 1))}
                    disabled={endPage >= totalPages || loadingMore}
                    aria-label="Next page"
                    className="inline-flex rounded p-1 text-white/70 transition-colors hover:text-white disabled:opacity-30"
                  >
                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onJumpToPage(totalPages)}
                    disabled={endPage >= totalPages || loadingMore}
                    aria-label="Last page"
                    className="hidden rounded p-1 text-white/60 transition-colors hover:text-white disabled:opacity-30 sm:inline-flex"
                  >
                    <ChevronsRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="inline-flex items-center gap-1 rounded-full border border-white/20 px-2.5 py-1 font-medium text-white transition-colors hover:bg-white/10"
              >
                <ArrowUp className="h-3 w-3" strokeWidth={1.5} />
                Top
              </button>

              {hasMore && (
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={onLoadMore}
                  className="inline-flex items-center rounded-full border border-emerald-500/60 bg-emerald-500/15 px-2.5 py-1 font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  {loadingMore ? 'Loading...' : 'Load More'}
                </button>
              )}

              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label="Collapse pagination dock"
                aria-expanded={true}
                title="Collapse bar"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20"
              >
                <Code2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

