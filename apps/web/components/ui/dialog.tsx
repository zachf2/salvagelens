'use client';

import type { ReactNode } from 'react';
import { useEffect } from 'react';

import { cn } from '@/lib/cn';
import { Island } from '@/components/ui/island';

type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
  animateClassName?: string;
};

export function Dialog({
  open,
  onClose,
  title,
  children,
  className,
  animateClassName = 'anim-claim-reveal',
}: DialogProps) {
  useEffect(() => {
    if (!open) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="presentation"
      onClick={onClose}
    >
      <Island
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'relative w-full max-w-md p-6',
          animateClassName,
          className,
        )}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 className="text-lg font-semibold tracking-tight text-ink">{title}</h2>
        <div className="mt-4">{children}</div>
      </Island>
    </div>
  );
}
