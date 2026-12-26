import * as React from 'react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', ...props }, ref) => (
    <button
      ref={ref}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-sm font-medium transition-opacity disabled:opacity-50',
        variant === 'primary' && 'bg-ink px-4 py-2 text-white hover:opacity-90',
        variant === 'secondary' && 'border border-hairline bg-paper px-3.5 py-2 text-ink hover:bg-surface',
        variant === 'ghost' && 'px-2.5 py-1.5 text-ink-secondary hover:text-ink',
        variant === 'danger' && 'border border-rose-200 bg-rose-50 px-3.5 py-2 text-rose-700 hover:bg-rose-100',
        className,
      )}
      {...props}
    />
  ),
);
Button.displayName = 'Button';
