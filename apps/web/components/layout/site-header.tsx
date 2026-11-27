'use client';

import { Button } from '@heroui/react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

import { NAV_ITEMS } from '@/components/layout/nav-items';
import { cn } from '@/lib/cn';

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface">
      <div className="app-frame flex h-14 items-center justify-between gap-4 md:h-16">
        <Link
          href="/"
          className="shrink-0 text-lg font-semibold tracking-tight text-foreground"
        >
          <span className="md:hidden">SL</span>
          <span className="hidden md:inline">SalvageLens</span>
        </Link>

        <nav
          className="hidden items-center gap-1 md:flex"
          aria-label="Primary"
        >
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
                  'rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-200 ease-out-soft',
                  active
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted hover:bg-surface-secondary hover:text-foreground',
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <Button size="sm" className="shrink-0" onPress={() => router.push('/login')}>
          Sign in
        </Button>
      </div>
    </header>
  );
}
