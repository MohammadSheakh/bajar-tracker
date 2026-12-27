'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Trash2, X } from 'lucide-react';
import HoldButton from '@/components/HoldButton';
import { Button } from '@/components/ui/button';

interface ConfirmDeleteDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void> | void;
}

export function ConfirmDeleteDialog({
  open,
  title,
  description,
  confirmLabel = 'Hold to delete',
  loading = false,
  onCancel,
  onConfirm,
}: ConfirmDeleteDialogProps) {
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const [tapHint, setTapHint] = useState(false);

  useEffect(() => {
    if (!open) {
      setTapHint(false);
      return;
    }
    cancelBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  const holdLabel = confirmLabel.toLowerCase().startsWith('hold')
    ? confirmLabel
    : `Hold to ${confirmLabel.toLowerCase()}`;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-ink/25 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-title"
      aria-describedby="confirm-delete-desc"
      onClick={() => {
        if (!loading) onCancel();
      }}
    >
      <div
        className="w-full max-w-sm rounded-ferio border border-hairline bg-paper p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-700"
              aria-hidden="true"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.5} />
            </span>
            <h3 id="confirm-delete-title" className="text-base font-semibold text-ink">
              {title}
            </h3>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="rounded p-1 text-ink-secondary transition-colors hover:text-ink disabled:opacity-50"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <p id="confirm-delete-desc" className="mt-3 text-sm leading-relaxed text-ink-secondary">
          {description}
        </p>

        {tapHint && (
          <p className="mt-2.5 text-xs font-medium text-rose-700">
            Press and hold the delete button until the red fill completes.
          </p>
        )}

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-hairline pt-4">
          <Button
            ref={cancelBtnRef}
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <HoldButton
            size="sm"
            radius={999}
            backgroundColor="#111114"
            fillColor="#dc3745"
            textColor="#f5f5f5"
            fillTextColor="#ffffff"
            fillDirection="right"
            holdTime={1500}
            releaseTime={200}
            pressScale={0.97}
            wave
            waveAmplitude={6}
            glow
            resetAfter={1200}
            disabled={loading}
            icon={<Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />}
            doneIcon={<Check className="h-3.5 w-3.5" strokeWidth={2} />}
            doneLabel={loading ? 'Deleting...' : 'Deleted'}
            onTap={() => setTapHint(true)}
            onHold={() => {
              setTapHint(false);
              void onConfirm();
            }}
          >
            {loading ? 'Deleting...' : holdLabel}
          </HoldButton>
        </div>
      </div>
    </div>
  );
}
