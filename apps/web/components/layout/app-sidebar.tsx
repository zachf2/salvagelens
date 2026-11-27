'use client';

import {
  BuildingStorefrontIcon,
  ChartBarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Cog6ToothIcon,
  MapIcon,
  ViewfinderCircleIcon,
} from '@heroicons/react/24/outline';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ComponentType, SVGProps } from 'react';

import { AuthMenu } from '@/components/auth/auth-menu';
import { DevSignInLink } from '@/components/auth/dev-sign-in-link';
import { NAV_ITEMS } from '@/components/layout/nav-items';
import { cn } from '@/lib/cn';

const ICONS: Record<(typeof NAV_ITEMS)[number]['href'], ComponentType<SVGProps<SVGSVGElement>>> = {
  '/scan': ViewfinderCircleIcon,
  '/map': MapIcon,
  '/impact': ChartBarIcon,
  '/depots': BuildingStorefrontIcon,
};

type AppSidebarProps = {
  collapsed: boolean;
  onToggle: () => void;
};

export function AppSidebar({ collapsed, onToggle }: AppSidebarProps) {
  const pathname = usePathname();

  return (
    <aside className="app-sidebar fixed inset-y-0 left-0 z-40 flex flex-col overflow-hidden border-r border-border bg-surface">
      <div className={cn('flex h-14 items-center gap-1 md:h-16', collapsed ? 'justify-center px-2' : 'px-3')}>
        {collapsed ? null : (
          <Link
            href="/"
            className="font-display min-w-0 flex-1 truncate px-1 text-lg font-semibold tracking-tight text-foreground"
          >
            SalvageLens
          </Link>
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors duration-200 ease-out-soft hover:bg-surface-secondary hover:text-foreground"
        >
          {collapsed ? (
            <ChevronRightIcon className="h-5 w-5" aria-hidden />
          ) : (
            <ChevronLeftIcon className="h-5 w-5" aria-hidden />
          )}
        </button>
      </div>

      <nav className="flex flex-1 flex-col gap-1 px-2" aria-label="Primary">
        {NAV_ITEMS.map((item) => {
          const active = pathname.startsWith(item.href);
          const Icon = ICONS[item.href];
          return (
            <Link
              key={item.href}
              href={item.href}
              title={item.label}
              className={cn(
                'flex items-center gap-3 rounded-lg py-2.5 text-sm font-medium whitespace-nowrap transition-colors duration-200 ease-out-soft',
                collapsed ? 'justify-center px-2' : 'px-3',
                active
                  ? 'bg-accent text-accent-foreground'
                  : 'text-muted hover:bg-surface-secondary hover:text-foreground',
              )}
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden />
              <span className={cn(collapsed && 'sr-only')}>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-2 border-t border-border p-2">
        <Link
          href="/settings"
          title="Settings"
          className={cn(
            'flex items-center gap-3 rounded-lg py-2.5 text-sm font-medium whitespace-nowrap transition-colors duration-200 ease-out-soft',
            collapsed ? 'justify-center px-2' : 'px-3',
            pathname.startsWith('/settings')
              ? 'bg-accent text-accent-foreground'
              : 'text-muted hover:bg-surface-secondary hover:text-foreground',
          )}
        >
          <Cog6ToothIcon className="h-5 w-5 shrink-0" aria-hidden />
          <span className={cn(collapsed && 'sr-only')}>Settings</span>
        </Link>
        <AuthMenu collapsed={collapsed} />
        <DevSignInLink collapsed={collapsed} />
      </div>
    </aside>
  );
}
