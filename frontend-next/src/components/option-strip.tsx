'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export type OptionsLayoutMode = 'wrap' | 'carousel';

export const OPTIONS_LAYOUT_STORAGE_KEY = 'bajar_pref_options_layout_v1';

export function readSavedOptionsLayout(): OptionsLayoutMode {
  if (typeof window === 'undefined') return 'wrap';
  try {
    const val = window.localStorage.getItem(OPTIONS_LAYOUT_STORAGE_KEY);
    return val === 'carousel' || val === 'wrap' ? val : 'wrap';
  } catch {
    return 'wrap';
  }
}

export function saveOptionsLayout(mode: OptionsLayoutMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OPTIONS_LAYOUT_STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota errors
  }
}

interface OptionStripProps {
  layout: OptionsLayoutMode;
  ariaLabel: string;
  children: React.ReactNode;
  className?: string;
  wrapClassName?: string;
  carouselClassName?: string;
}

/**
 * Renders option groups/lists/foods either in a multi-line flex-wrap layout
 * or a scrollbar-free horizontal carousel with Ferio left/right controls.
 */
export function OptionStrip({
  layout,
  ariaLabel,
  children,
  className,
  wrapClassName = 'flex flex-wrap items-center gap-2',
  carouselClassName = 'flex items-center gap-2',
}: OptionStripProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [overflows, setOverflows] = useState(false);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const syncScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el || layout !== 'carousel') {
      setOverflows(false);
      setCanPrev(false);
      setCanNext(false);
      return;
    }
    const maxScroll = el.scrollWidth - el.clientWidth;
    setOverflows(maxScroll > 4);
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft < maxScroll - 4);
  }, [layout]);

  useEffect(() => {
    syncScrollState();
    const el = trackRef.current;
    if (!el || layout !== 'carousel') return;

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncScrollState) : null;
    ro?.observe(el);
    window.addEventListener('resize', syncScrollState);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncScrollState);
    };
  }, [layout, syncScrollState, children]);

  const scrollByStep = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(140, Math.round(el.clientWidth * 0.65));
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  if (layout === 'wrap') {
    return (
      <nav className={cn(wrapClassName, className)} aria-label={ariaLabel}>
        {children}
      </nav>
    );
  }

  return (
    <div className={cn('flex min-w-0 flex-1 items-center gap-1.5', className)}>
      {overflows && (
        <button
          type="button"
          onClick={() => scrollByStep(-1)}
          disabled={!canPrev}
          aria-label={`Previous ${ariaLabel.toLowerCase()}`}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-hairline bg-paper text-ink transition-colors hover:border-ink disabled:opacity-30"
        >
          <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
      )}
      <nav
        ref={trackRef}
        onScroll={syncScrollState}
        aria-label={ariaLabel}
        className={cn('no-scrollbar min-w-0 flex-1 overflow-x-auto scroll-smooth', carouselClassName)}
      >
        {children}
      </nav>
      {overflows && (
        <button
          type="button"
          onClick={() => scrollByStep(1)}
          disabled={!canNext}
          aria-label={`Next ${ariaLabel.toLowerCase()}`}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-hairline bg-paper text-ink transition-colors hover:border-ink disabled:opacity-30"
        >
          <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
      )}
    </div>
  );
}

