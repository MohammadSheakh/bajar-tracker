'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ListFilter, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { IngredientItem, ItemBadge } from '@/lib/types';

export function resolveItemBadges(
  item: Pick<IngredientItem, 'badgeIds' | 'badges'>,
  allBadges: ItemBadge[],
): ItemBadge[] {
  const byId = new Map((allBadges || []).map((b) => [b.id, b]));
  const result: ItemBadge[] = [];
  const seen = new Set<string>();
  const legacy = item as typeof item & { badgeId?: string | null; badge?: ItemBadge | null };
  const ids = Array.isArray(item.badgeIds)
    ? item.badgeIds
    : legacy.badgeId
      ? [legacy.badgeId]
      : [];
  const embedded = Array.isArray(item.badges)
    ? item.badges
    : legacy.badge
      ? [legacy.badge]
      : [];

  for (const id of ids) {
    const match = byId.get(id) || embedded.find((b) => b.id === id);
    if (match && !seen.has(match.id)) {
      seen.add(match.id);
      result.push(match);
    }
  }

  for (const b of embedded) {
    if (b && !seen.has(b.id)) {
      const fresh = byId.get(b.id) || b;
      seen.add(fresh.id);
      result.push(fresh);
    }
  }

  return result;
}

export function ItemBadgePill({
  badge,
  active = false,
  deleting = false,
  size = 'sm',
  className = '',
}: {
  badge: ItemBadge;
  active?: boolean;
  deleting?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const sizeClass =
    size === 'md'
      ? 'px-3 py-1 text-xs'
      : 'px-2 py-0.5 text-[11px] leading-4';

  const toneClass = deleting
    ? 'border-rose-300 bg-rose-50/70 text-rose-800 hover:border-rose-500'
    : active
      ? 'border-ink bg-ink text-white'
      : 'border-hairline bg-surface text-ink-secondary';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium transition-colors ${sizeClass} ${toneClass} ${className}`}
    >
      <span className="max-w-[140px] truncate">{badge.name}</span>
      {deleting && <Trash2 className="h-3 w-3 shrink-0 text-rose-700" strokeWidth={1.5} />}
    </span>
  );
}

export function BadgeFilterDropdown({
  badges,
  selectedBadgeId,
  items,
  onChange,
  align = 'right',
  className = '',
}: {
  badges: ItemBadge[];
  selectedBadgeId: string;
  items: IngredientItem[];
  onChange: (badgeId: string) => void;
  align?: 'left' | 'right';
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const { counts, noBadgeCount } = useMemo(() => {
    const map = new Map<string, number>();
    let emptyCount = 0;
    for (const item of items) {
      const assigned = resolveItemBadges(item, badges);
      if (assigned.length === 0) {
        emptyCount++;
        continue;
      }
      for (const b of assigned) {
        map.set(b.id, (map.get(b.id) || 0) + 1);
      }
    }
    return { counts: map, noBadgeCount: emptyCount };
  }, [items, badges]);

  const activeBadge =
    selectedBadgeId !== 'ALL' && selectedBadgeId !== 'NONE'
      ? badges.find((b) => b.id === selectedBadgeId) || null
      : null;

  const isFiltered = selectedBadgeId === 'NONE' || Boolean(activeBadge);
  const activeLabel =
    selectedBadgeId === 'NONE' ? 'No badge' : activeBadge ? activeBadge.name : 'Filter';

  return (
    <div ref={rootRef} className={`relative inline-flex items-center gap-1 ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
          isFiltered
            ? 'border-ink bg-ink text-paper'
            : 'border-hairline bg-paper text-ink-secondary hover:border-ink hover:text-ink'
        }`}
      >
        <ListFilter className="h-3.5 w-3.5" strokeWidth={1.5} />
        <span>{activeLabel}</span>
        <ChevronDown
          className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`}
          strokeWidth={1.5}
        />
      </button>

      {isFiltered && (
        <button
          type="button"
          onClick={() => onChange('ALL')}
          aria-label="Clear badge filter"
          title="Clear badge filter"
          className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-hairline bg-paper text-ink-secondary transition-colors hover:border-ink hover:text-ink"
        >
          <X className="h-3 w-3" strokeWidth={1.5} />
        </button>
      )}

      {open && (
        <div
          role="listbox"
          aria-label="Filter items by badge"
          className={`absolute top-full z-30 mt-1.5 w-56 max-w-[calc(100vw-2rem)] rounded-ferio border border-hairline bg-paper p-1 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <button
            type="button"
            role="option"
            aria-selected={selectedBadgeId === 'ALL'}
            onClick={() => {
              onChange('ALL');
              setOpen(false);
            }}
            className={`flex w-full items-center justify-between gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-xs transition-colors ${
              selectedBadgeId === 'ALL'
                ? 'bg-surface font-medium text-ink'
                : 'text-ink-secondary hover:bg-surface hover:text-ink'
            }`}
          >
            <span className="flex items-center gap-1.5">
              {selectedBadgeId === 'ALL' ? (
                <Check className="h-3.5 w-3.5 text-ink" strokeWidth={1.5} />
              ) : (
                <span className="h-3.5 w-3.5" />
              )}
              <span>All badges</span>
            </span>
            <span className="tabular-nums text-[11px] text-ink-secondary">{items.length}</span>
          </button>

          <button
            type="button"
            role="option"
            aria-selected={selectedBadgeId === 'NONE'}
            onClick={() => {
              onChange('NONE');
              setOpen(false);
            }}
            className={`flex w-full items-center justify-between gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-xs transition-colors ${
              selectedBadgeId === 'NONE'
                ? 'bg-surface font-medium text-ink'
                : 'text-ink-secondary hover:bg-surface hover:text-ink'
            }`}
          >
            <span className="flex items-center gap-1.5">
              {selectedBadgeId === 'NONE' ? (
                <Check className="h-3.5 w-3.5 text-ink" strokeWidth={1.5} />
              ) : (
                <span className="h-3.5 w-3.5" />
              )}
              <span>No badge</span>
            </span>
            <span className="tabular-nums text-[11px] text-ink-secondary">{noBadgeCount}</span>
          </button>

          {badges.length > 0 && <div className="my-1 border-t border-hairline" />}

          <div className="max-h-56 space-y-0.5 overflow-y-auto">
            {badges.map((badge) => {
              const selected = selectedBadgeId === badge.id;
              const count = counts.get(badge.id) || 0;
              return (
                <button
                  key={badge.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(badge.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-xs transition-colors ${
                    selected ? 'bg-surface font-medium text-ink' : 'hover:bg-surface'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    {selected ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-ink" strokeWidth={1.5} />
                    ) : (
                      <span className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <ItemBadgePill badge={badge} active={selected} />
                  </span>
                  <span className="shrink-0 tabular-nums text-[11px] text-ink-secondary">{count}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function ItemBadgeField({
  badges,
  value,
  onChange,
  onCreateBadge,
  onRequestDeleteBadge,
}: {
  badges: ItemBadge[];
  value: string[];
  onChange: (badgeIds: string[]) => void;
  onCreateBadge: (name: string) => Promise<ItemBadge | null>;
  onRequestDeleteBadge: (badge: ItemBadge) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (badges.length === 0 && deleting) {
      setDeleting(false);
    }
  }, [badges.length, deleting]);

  const toggleBadge = (id: string) => {
    if (value.includes(id)) {
      onChange(value.filter((x) => x !== id));
    } else {
      onChange([...value, id]);
    }
  };

  const submitNewBadge = async () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      setLocalError('Enter a badge name.');
      return;
    }
    setBusy(true);
    setLocalError(null);
    try {
      const created = await onCreateBadge(trimmed);
      if (created) {
        if (!value.includes(created.id)) {
          onChange([...value, created.id]);
        }
        setNewName('');
        setCreating(false);
      }
    } catch (err: any) {
      setLocalError(err?.message || 'Could not create badge.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="text-[11px] font-medium uppercase tracking-wide text-ink-secondary">
            Badges{value.length > 0 ? ` (${value.length})` : ''}
          </p>
          {value.length > 0 && !deleting && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-[11px] text-ink-secondary underline-offset-2 hover:text-ink hover:underline"
            >
              Clear
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {badges.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setDeleting((v) => !v);
                setCreating(false);
                setLocalError(null);
              }}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                deleting
                  ? 'border-rose-300 bg-rose-50 text-rose-800'
                  : 'border-hairline text-ink-secondary hover:border-rose-300 hover:text-rose-700'
              }`}
            >
              <Trash2 className="h-3 w-3" strokeWidth={1.5} />
              {deleting ? 'Done' : 'Delete badge'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setCreating((v) => !v);
              setDeleting(false);
              setLocalError(null);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-hairline px-2 py-0.5 text-[11px] font-medium text-ink-secondary transition-colors hover:border-ink hover:text-ink"
          >
            {creating ? (
              <>
                <X className="h-3 w-3" strokeWidth={1.5} />
                Cancel
              </>
            ) : (
              <>
                <Plus className="h-3 w-3" strokeWidth={1.5} />
                New badge
              </>
            )}
          </button>
        </div>
      </div>

      {deleting && (
        <p className="text-[11px] text-rose-700">
          Tap any badge below to delete it. Items keep their other details.
        </p>
      )}

      {badges.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {badges.map((badge) => {
            const active = !deleting && value.includes(badge.id);
            return (
              <button
                type="button"
                key={badge.id}
                onClick={() => (deleting ? onRequestDeleteBadge(badge) : toggleBadge(badge.id))}
                aria-pressed={active}
                aria-label={deleting ? `Delete badge ${badge.name}` : badge.name}
              >
                <ItemBadgePill badge={badge} size="md" active={active} deleting={deleting} />
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-ink-secondary">No badges yet. Add one if needed.</p>
      )}

      {creating && (
        <div className="space-y-2 rounded-ferio border border-hairline bg-surface p-2.5">
          <div className="flex gap-2">
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void submitNewBadge();
                }
              }}
              maxLength={40}
              placeholder="Badge name (e.g. Low stock, Top)"
              className="bg-paper text-xs"
            />
            <Button
              type="button"
              disabled={busy}
              onClick={() => void submitNewBadge()}
              className="shrink-0 px-3 py-1.5 text-xs"
            >
              {busy ? 'Adding...' : 'Add'}
            </Button>
          </div>
          {localError && <p className="text-[11px] text-rose-700">{localError}</p>}
        </div>
      )}
    </div>
  );
}
