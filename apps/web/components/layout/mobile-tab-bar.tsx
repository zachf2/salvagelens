'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { NAV_ITEMS } from '@/components/layout/nav-items';
import { cn } from '@/lib/cn';

export function MobileTabBar() {
  const pathname = usePathname();

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      aria-label="Primary"
    >
      <ul className="mx-auto flex max-w-md items-stretch justify-between px-1">
        {NAV_ITEMS.map((item) => {
          const active =
            item.href === '/'
              ? pathname === '/'
              : pathname.startsWith(item.href);
          return (
            <li key={item.href} className="min-w-0 flex-1">
              <Link
                href={item.href}
                className={cn(
                  'flex flex-col items-center px-1 py-2.5 text-[11px] font-medium transition-colors duration-200 ease-out-soft',
                  active ? 'text-accent' : 'text-muted',
                )}
              >
                <span
                  className={cn(
                    'mb-1 h-1 w-6 rounded-full',
                    active ? 'bg-accent' : 'bg-transparent',
                  )}
                  aria-hidden
                />
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
