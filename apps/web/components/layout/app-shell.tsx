'use client';

import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

import { AppSidebar } from '@/components/layout/app-sidebar';

const STORAGE_KEY = 'salvagelens.sidebar';

type AppShellProps = {
  children: ReactNode;
  /** Full-bleed routes (scanner) manage their own chrome padding. */
  fullBleed?: boolean;
};

export function AppShell({ children, fullBleed = false }: AppShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setCollapsed(localStorage.getItem(STORAGE_KEY) === 'collapsed');
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) {
      return;
    }
    localStorage.setItem(STORAGE_KEY, collapsed ? 'collapsed' : 'expanded');
  }, [collapsed, ready]);

  if (pathname === '/') {
    return (
      <div className="app-atmosphere min-h-screen bg-background text-foreground">{children}</div>
    );
  }

  return (
    <div
      className="app-atmosphere app-shell min-h-screen bg-background text-foreground"
      data-collapsed={collapsed ? 'true' : 'false'}
    >
      <AppSidebar collapsed={collapsed} onToggle={() => setCollapsed((value) => !value)} />
      <div className="app-main">
        <div className={fullBleed ? '' : 'px-4 py-6 md:px-8 md:py-8'}>{children}</div>
      </div>
    </div>
  );
}
