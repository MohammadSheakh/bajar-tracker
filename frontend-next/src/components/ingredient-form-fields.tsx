'use client';

import { ItemBadgeField } from '@/components/item-badge';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { BajarTaxonomy, ItemBadge } from '@/lib/types';

export interface IngredientFormFieldsProps {
  name: string;
  onChangeName: (v: string) => void;
  namePlaceholder?: string;
  buyingNote: string;
  onChangeBuyingNote: (v: string) => void;
  buyingNotePlaceholder?: string;
  brand: string;
  onChangeBrand: (v: string) => void;
  brandPlaceholder?: string;
  qty: string;
  onChangeQty: (v: string) => void;
  unit: string;
  onChangeUnit: (v: string) => void;
  askingPrice: string;
  onChangeAskingPrice: (v: string) => void;
  buyingPrice: string;
  onChangeBuyingPrice: (v: string) => void;
  additionalNote: string;
  onChangeAdditionalNote: (v: string) => void;
  badges: ItemBadge[];
  badgeIds: string[];
  onChangeBadgeIds: (ids: string[]) => void;
  onCreateBadge: (name: string) => Promise<ItemBadge | null>;
  onRequestDeleteBadge: (badge: ItemBadge) => void;
  isGeneral: boolean;
  onChangeGeneral: (v: boolean) => void;
  taxonomies: BajarTaxonomy[];
  taxonomyIds: string[];
  onChangeTaxonomyIds: (ids: string[]) => void;
  scopedFoodHint?: boolean;
}

export function IngredientFormFields({
  name,
  onChangeName,
  namePlaceholder = 'Ingredient name (e.g. Dherosh)',
  buyingNote,
  onChangeBuyingNote,
  buyingNotePlaceholder = 'Buying note (e.g. boti na baccha dekhe)',
  brand,
  onChangeBrand,
  brandPlaceholder = 'Brand (optional)',
  qty,
  onChangeQty,
  unit,
  onChangeUnit,
  askingPrice,
  onChangeAskingPrice,
  buyingPrice,
  onChangeBuyingPrice,
  additionalNote,
  onChangeAdditionalNote,
  badges,
  badgeIds,
  onChangeBadgeIds,
  onCreateBadge,
  onRequestDeleteBadge,
  isGeneral,
  onChangeGeneral,
  taxonomies,
  taxonomyIds,
  onChangeTaxonomyIds,
  scopedFoodHint = false,
}: IngredientFormFieldsProps) {
  return (
    <>
      <Input
        required
        value={name}
        onChange={(e) => onChangeName(e.target.value)}
        placeholder={namePlaceholder}
      />
      <Input
        value={buyingNote}
        onChange={(e) => onChangeBuyingNote(e.target.value)}
        placeholder={buyingNotePlaceholder}
      />
      <Input
        value={brand}
        onChange={(e) => onChangeBrand(e.target.value)}
        placeholder={brandPlaceholder}
      />

      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-secondary">Qty</p>
          <Input
            value={qty}
            onChange={(e) => onChangeQty(e.target.value)}
            type="number"
            step="0.01"
            min="0"
            placeholder="e.g. 2, 0.5"
          />
        </div>
        <div>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-secondary">Unit</p>
          <Input
            value={unit}
            onChange={(e) => onChangeUnit(e.target.value)}
            placeholder="e.g. kg, Ati, dojon"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-secondary">
            Asking price (BDT)
          </p>
          <Input
            value={askingPrice}
            onChange={(e) => onChangeAskingPrice(e.target.value)}
            type="number"
            step="0.01"
            min="0"
            placeholder="Seller asks (e.g. 50)"
          />
        </div>
        <div>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-secondary">
            Buying price (BDT)
          </p>
          <Input
            value={buyingPrice}
            onChange={(e) => onChangeBuyingPrice(e.target.value)}
            type="number"
            step="0.01"
            min="0"
            placeholder="Target / paid (e.g. 40)"
          />
        </div>
      </div>

      <div>
        <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-secondary">
          Additional note
        </p>
        <Textarea
          rows={2}
          value={additionalNote}
          onChange={(e) => onChangeAdditionalNote(e.target.value)}
          placeholder="Extra note (e.g. van theke, corner shop)"
        />
      </div>

      <ItemBadgeField
        badges={badges}
        value={badgeIds}
        onChange={onChangeBadgeIds}
        onCreateBadge={onCreateBadge}
        onRequestDeleteBadge={onRequestDeleteBadge}
      />

      <label className="flex items-center gap-2 text-xs text-ink">
        <input
          type="checkbox"
          checked={taxonomyIds.length > 0 ? false : isGeneral}
          disabled={taxonomyIds.length > 0}
          onChange={(e) => onChangeGeneral(e.target.checked)}
        />
        <span className={taxonomyIds.length > 0 ? 'text-ink-secondary' : undefined}>
          Show under General section{taxonomyIds.length > 0 ? ' (disabled when a group is selected)' : ''}
        </span>
      </label>

      {scopedFoodHint && (
        <p className="text-[11px] text-ink-secondary">
          Currently scoped to this food only. Enable above to also keep it in your general list.
        </p>
      )}

      {taxonomies.length > 0 && (
        <div>
          <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-ink-secondary">Groups</p>
          <div className="flex flex-wrap gap-1.5">
            {taxonomies.map((t) => (
              <button
                type="button"
                key={t.id}
                onClick={() => {
                  const next = taxonomyIds.includes(t.id)
                    ? taxonomyIds.filter((id) => id !== t.id)
                    : [...taxonomyIds, t.id];
                  onChangeTaxonomyIds(next);
                  onChangeGeneral(next.length === 0);
                }}
              >
                <Badge active={taxonomyIds.includes(t.id)}>{t.name}</Badge>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

