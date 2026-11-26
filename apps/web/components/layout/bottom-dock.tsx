'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { NAV_ITEMS } from '@/components/layout/nav-items';
import { Island } from '@/components/ui/island';
import { cn } from '@/lib/cn';

export function BottomDock() {
  const pathname = usePathname();

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
      <Island className="pointer-events-auto mx-auto flex max-w-md items-center justify-between gap-1 px-2 py-2">
        {NAV_ITEMS.map((item) => {
          const active =
            item.href === '/'
              ? pathname === '/'
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex min-w-0 flex-1 flex-col items-center rounded-xl px-1 py-2 text-[11px] font-medium transition-colors duration-200 ease-out-soft',
                active ? 'bg-accent-soft text-ink' : 'text-ink-muted',
              )}
            >
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
        <Link
          href="/login"
          className="flex min-w-0 flex-1 flex-col items-center rounded-xl bg-accent px-1 py-2 text-[11px] font-medium text-ink"
        >
          Sign in
        </Link>
      </Island>
    </div>
  );
}
