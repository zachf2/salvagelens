'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { NAV_ITEMS } from '@/components/layout/nav-items';
import { Island } from '@/components/ui/island';
import { cn } from '@/lib/cn';

export function TopBar() {
  const pathname = usePathname();

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-40 hidden px-4 pt-4 md:block">
      <Island className="pointer-events-auto mx-auto flex max-w-app items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="text-lg font-semibold tracking-tight text-ink">
          SalvageLens
        </Link>
        <nav className="flex items-center gap-1" aria-label="Primary">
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
                  'rounded-xl px-3 py-2 text-sm font-medium transition-colors duration-200 ease-out-soft',
                  active
                    ? 'bg-accent-soft text-ink'
                    : 'text-ink-muted hover:bg-white/5 hover:text-ink',
                )}
              >
                {item.label}
              </Link>
            );
          })}
          <Link
            href="/login"
            className="ml-2 rounded-xl bg-accent px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-accent-hover"
          >
            Sign in
          </Link>
        </nav>
      </Island>
    </div>
  );
}
