'use client';

import React, { useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import type {
  ImportLibraryFood,
  ImportLibraryGroup,
  ImportLibraryItem,
  ImportLibraryList,
  TaxonomyType,
} from '@/lib/types';

type PickerTab = 'items' | 'foods' | 'groups';

interface ListImportPickerProps {
  library: ImportLibraryList[];
  loading?: boolean;
  selectedGroupIds: string[];
  selectedFoodIds: string[];
  selectedIngredientIds: string[];
  onChangeGroupIds: (ids: string[]) => void;
  onChangeFoodIds: (ids: string[]) => void;
  onChangeIngredientIds: (ids: string[]) => void;
  title?: string;
}

const TAXONOMY_TYPE_LABEL: Record<TaxonomyType, string> = {
  SEGMENT: 'Segment',
  CATEGORY: 'Category',
  MENU: 'Menu',
};

function toggleSelection(current: string[], id: string, onChange: (next: string[]) => void) {
  onChange(current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
}

export function ListImportPicker({
  library,
  loading = false,
  selectedGroupIds,
  selectedFoodIds,
  selectedIngredientIds,
  onChangeGroupIds,
  onChangeFoodIds,
  onChangeIngredientIds,
  title = 'Import from another list',
}: ListImportPickerProps) {
  const [sourceListFilter, setSourceListFilter] = useState<string>('ALL');
  const [activeTab, setActiveTab] = useState<PickerTab>('items');
  const [searchQuery, setSearchQuery] = useState('');

  const scopedLists = useMemo(() => {
    if (sourceListFilter === 'ALL') return library;
    return library.filter((l) => l.id === sourceListFilter);
  }, [library, sourceListFilter]);

  const allItems = useMemo(
    () =>
      scopedLists.flatMap((l) =>
        l.items.map((item) => ({ ...item, sourceListName: l.name, sourceListId: l.id })),
      ),
    [scopedLists],
  );

  const allFoods = useMemo(
    () =>
      scopedLists.flatMap((l) =>
        l.foods.map((food) => ({ ...food, sourceListName: l.name, sourceListId: l.id })),
      ),
    [scopedLists],
  );

  const allGroups = useMemo(
    () =>
      scopedLists.flatMap((l) =>
        l.groups.map((group) => ({ ...group, sourceListName: l.name, sourceListId: l.id })),
      ),
    [scopedLists],
  );

  const q = searchQuery.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    if (!q) return allItems;
    return allItems.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.brand?.toLowerCase().includes(q) ||
        item.qualityNote?.toLowerCase().includes(q) ||
        item.sourceListName.toLowerCase().includes(q),
    );
  }, [allItems, q]);

  const filteredFoods = useMemo(() => {
    if (!q) return allFoods;
    return allFoods.filter(
      (food) =>
        food.name.toLowerCase().includes(q) ||
        food.notes?.toLowerCase().includes(q) ||
        food.exploreCategory?.toLowerCase().includes(q) ||
        food.sourceListName.toLowerCase().includes(q),
    );
  }, [allFoods, q]);

  const filteredGroups = useMemo(() => {
    if (!q) return allGroups;
    return allGroups.filter(
      (group) =>
        group.name.toLowerCase().includes(q) || group.sourceListName.toLowerCase().includes(q),
    );
  }, [allGroups, q]);

  const activeConfig = useMemo(() => {
    if (activeTab === 'items') {
      return {
        visibleIds: filteredItems.map((i) => i.id),
        selectedIds: selectedIngredientIds,
        onChange: onChangeIngredientIds,
      };
    }
    if (activeTab === 'foods') {
      return {
        visibleIds: filteredFoods.map((f) => f.id),
        selectedIds: selectedFoodIds,
        onChange: onChangeFoodIds,
      };
    }
    return {
      visibleIds: filteredGroups.map((g) => g.id),
      selectedIds: selectedGroupIds,
      onChange: onChangeGroupIds,
    };
  }, [
    activeTab,
    filteredItems,
    filteredFoods,
    filteredGroups,
    selectedIngredientIds,
    selectedFoodIds,
    selectedGroupIds,
    onChangeIngredientIds,
    onChangeFoodIds,
    onChangeGroupIds,
  ]);

  const allVisibleSelected =
    activeConfig.visibleIds.length > 0 &&
    activeConfig.visibleIds.every((id) => activeConfig.selectedIds.includes(id));

  const handleToggleVisibleAll = () => {
    if (activeConfig.visibleIds.length === 0) return;
    if (allVisibleSelected) {
      const visibleSet = new Set(activeConfig.visibleIds);
      activeConfig.onChange(activeConfig.selectedIds.filter((id) => !visibleSet.has(id)));
    } else {
      activeConfig.onChange(Array.from(new Set([...activeConfig.selectedIds, ...activeConfig.visibleIds])));
    }
  };

  const totalSelected = selectedIngredientIds.length + selectedFoodIds.length + selectedGroupIds.length;
  const totalAvailable = library.reduce(
    (acc, l) => acc + l.items.length + l.foods.length + l.groups.length,
    0,
  );

  if (loading) {
    return (
      <div className="rounded-ferio border border-hairline bg-surface px-4 py-6 text-center text-sm text-ink-secondary">
        Loading items, foods, and groups from your lists...
      </div>
    );
  }

  if (library.length === 0 || totalAvailable === 0) {
    return (
      <div className="rounded-ferio border border-hairline bg-surface px-4 py-4 text-xs text-ink-secondary">
        No other lists with items, foods, or groups yet. You can create them directly after opening this list.
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-ferio border border-hairline bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">{title}</p>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Groups and foods also bring along their linked ingredients.
          </p>
        </div>
        {totalSelected > 0 && (
          <span className="shrink-0 rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-white">
            {totalSelected} selected
          </span>
        )}
      </div>

      {library.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setSourceListFilter('ALL')}
            className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
              sourceListFilter === 'ALL'
                ? 'border-ink bg-ink text-white'
                : 'border-hairline bg-paper text-ink-secondary hover:text-ink'
            }`}
          >
            All lists
          </button>
          {library.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setSourceListFilter(l.id)}
              className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                sourceListFilter === l.id
                  ? 'border-ink bg-ink text-white'
                  : 'border-hairline bg-paper text-ink-secondary hover:text-ink'
              }`}
            >
              {l.name}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-3 gap-1 rounded-ferio border border-hairline bg-paper p-1 text-xs">
        <button
          type="button"
          onClick={() => setActiveTab('items')}
          className={`rounded-md px-2 py-1.5 font-medium tabular-nums transition-colors ${
            activeTab === 'items' ? 'bg-ink text-white' : 'text-ink-secondary hover:text-ink'
          }`}
        >
          Items ({selectedIngredientIds.length > 0 ? `${selectedIngredientIds.length}/` : ''}
          {allItems.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('foods')}
          className={`rounded-md px-2 py-1.5 font-medium tabular-nums transition-colors ${
            activeTab === 'foods' ? 'bg-ink text-white' : 'text-ink-secondary hover:text-ink'
          }`}
        >
          Foods ({selectedFoodIds.length > 0 ? `${selectedFoodIds.length}/` : ''}
          {allFoods.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('groups')}
          className={`rounded-md px-2 py-1.5 font-medium tabular-nums transition-colors ${
            activeTab === 'groups' ? 'bg-ink text-white' : 'text-ink-secondary hover:text-ink'
          }`}
        >
          Groups ({selectedGroupIds.length > 0 ? `${selectedGroupIds.length}/` : ''}
          {allGroups.length})
        </button>
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-secondary"
            strokeWidth={1.5}
          />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Filter ${activeTab}...`}
            className="bg-paper py-1.5 pl-8 text-xs sm:text-xs"
          />
        </div>
        {activeConfig.visibleIds.length > 0 && (
          <button
            type="button"
            onClick={handleToggleVisibleAll}
            className="shrink-0 rounded-full border border-hairline bg-paper px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-ink"
          >
            {allVisibleSelected ? 'Clear' : 'Select all'}
          </button>
        )}
      </div>

      <div className="max-h-56 divide-y divide-hairline overflow-y-auto rounded-ferio border border-hairline bg-paper">
        {activeTab === 'items' &&
          (filteredItems.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-ink-secondary">No matching items found.</p>
          ) : (
            filteredItems.map((item) => (
              <SelectableRow
                key={item.id}
                checked={selectedIngredientIds.includes(item.id)}
                onToggle={() =>
                  toggleSelection(selectedIngredientIds, item.id, onChangeIngredientIds)
                }
                primary={item.name}
                secondary={formatItemMeta(item)}
                rightPrimary={item.lastPrice != null ? `৳${item.lastPrice}` : undefined}
                rightSecondary={
                  item.defaultQty != null || item.unit
                    ? [item.defaultQty, item.unit].filter(Boolean).join(' ')
                    : undefined
                }
              />
            ))
          ))}

        {activeTab === 'foods' &&
          (filteredFoods.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-ink-secondary">No matching foods found.</p>
          ) : (
            filteredFoods.map((food) => (
              <SelectableRow
                key={food.id}
                checked={selectedFoodIds.includes(food.id)}
                onToggle={() => toggleSelection(selectedFoodIds, food.id, onChangeFoodIds)}
                primary={food.name}
                secondary={formatFoodMeta(food)}
                rightPrimary={`${food.itemCount} ${food.itemCount === 1 ? 'item' : 'items'}`}
              />
            ))
          ))}

        {activeTab === 'groups' &&
          (filteredGroups.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-ink-secondary">No matching groups found.</p>
          ) : (
            filteredGroups.map((group) => (
              <SelectableRow
                key={group.id}
                checked={selectedGroupIds.includes(group.id)}
                onToggle={() => toggleSelection(selectedGroupIds, group.id, onChangeGroupIds)}
                primary={group.name}
                secondary={formatGroupMeta(group)}
                rightPrimary={`${group.itemCount} ${group.itemCount === 1 ? 'item' : 'items'}`}
              />
            ))
          ))}
      </div>
    </div>
  );
}

function formatItemMeta(item: ImportLibraryItem & { sourceListName: string }) {
  return [
    item.sourceListName,
    item.brand,
    item.qualityNote,
    item.groupNames.length > 0 ? item.groupNames.join(', ') : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function formatFoodMeta(food: ImportLibraryFood & { sourceListName: string }) {
  return [food.sourceListName, food.taxonomyName || food.exploreCategory, food.notes]
    .filter(Boolean)
    .join(' · ');
}

function formatGroupMeta(group: ImportLibraryGroup & { sourceListName: string }) {
  return [group.sourceListName, TAXONOMY_TYPE_LABEL[group.type] || 'Group'].join(' · ');
}

interface SelectableRowProps {
  checked: boolean;
  onToggle: () => void;
  primary: string;
  secondary?: string;
  rightPrimary?: string;
  rightSecondary?: string;
}

function SelectableRow({
  checked,
  onToggle,
  primary,
  secondary,
  rightPrimary,
  rightSecondary,
}: SelectableRowProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-surface"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
            checked ? 'border-ink bg-ink text-white' : 'border-hairline bg-paper text-transparent'
          }`}
          aria-hidden="true"
        >
          <Check className="h-3 w-3" strokeWidth={2} />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink">{primary}</p>
          {secondary && <p className="truncate text-xs text-ink-secondary">{secondary}</p>}
        </div>
      </div>
      {(rightPrimary || rightSecondary) && (
        <div className="shrink-0 text-right tabular-nums">
          {rightPrimary && <p className="text-xs font-medium text-ink">{rightPrimary}</p>}
          {rightSecondary && <p className="text-[11px] text-ink-secondary">{rightSecondary}</p>}
        </div>
      )}
    </button>
  );
}

