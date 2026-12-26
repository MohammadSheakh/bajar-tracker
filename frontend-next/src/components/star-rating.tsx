'use client';

import { Star } from 'lucide-react';

export function StarRatingSummary({
  averageRating,
  ratingCount,
}: {
  averageRating?: number | null;
  ratingCount?: number;
}) {
  if (!ratingCount || averageRating == null) {
    return <span className="text-xs text-ink-secondary">No ratings</span>;
  }

  return (
    <span className="inline-flex items-center gap-1 text-sm font-medium tabular-nums text-ink">
      <Star className="h-3.5 w-3.5 fill-ink text-ink" strokeWidth={1.5} />
      {averageRating.toFixed(1)}
      <span className="font-normal text-ink-secondary">({ratingCount})</span>
    </span>
  );
}

export function StarRatingInput({
  value,
  disabled,
  onSelect,
}: {
  value: number | null;
  disabled?: boolean;
  onSelect: (rating: number) => void;
}) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Rate this food">
      {[1, 2, 3, 4, 5].map((star) => {
        const active = value != null && star <= value;
        return (
          <button
            key={star}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(star)}
            aria-label={`Rate ${star} out of 5`}
            className="rounded p-1 transition-opacity hover:opacity-80 disabled:opacity-50"
          >
            <Star
              className={`h-4 w-4 ${active ? 'fill-ink text-ink' : 'text-ink-secondary'}`}
              strokeWidth={1.5}
            />
          </button>
        );
      })}
    </div>
  );
}

