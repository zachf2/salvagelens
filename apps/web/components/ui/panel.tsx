import type { HTMLAttributes } from 'react';

import { cn } from '@/lib/cn';

type PanelProps = HTMLAttributes<HTMLDivElement> & {
  variant?: 'default' | 'secondary' | 'tertiary' | 'transparent';
};

/** Solid surface panel matching HeroUI surface tokens (server-safe). */
export function Panel({
  className,
  variant = 'default',
  ...props
}: PanelProps) {
  return (
    <div
      className={cn(
        'rounded-app border border-border shadow-none',
        variant === 'default' && 'bg-surface',
        variant === 'secondary' && 'bg-surface-secondary',
        variant === 'tertiary' && 'bg-surface-tertiary',
        variant === 'transparent' && 'bg-transparent',
        className,
      )}
      {...props}
    />
  );
}
