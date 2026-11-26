import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes } from 'react';

import { cn } from '@/lib/cn';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 font-medium transition-colors duration-200 ease-out-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'bg-accent text-ink hover:bg-accent-hover',
        secondary:
          'border border-island-border bg-white/5 text-ink hover:bg-white/10',
        ghost: 'text-ink-secondary hover:bg-white/5 hover:text-ink',
        danger: 'bg-hazard-lockout/90 text-ink hover:bg-hazard-lockout',
      },
      size: {
        default: 'h-11 rounded-xl px-4 text-sm',
        sm: 'h-8 rounded-full px-3 text-xs',
        lg: 'h-12 rounded-xl px-5 text-base',
        icon: 'h-10 w-10 rounded-xl',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>;

export function Button({
  className,
  variant,
  size,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
