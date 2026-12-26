import * as React from 'react';
import { cn } from '@/lib/utils';

export function Badge({ className, active, ...props }: React.HTMLAttributes<HTMLSpanElement> & { active?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium transition-colors',
        active ? 'border-ink bg-ink text-white' : 'border-hairline bg-surface text-ink-secondary',
        className,
      )}
      {...props}
    />
  );
}
