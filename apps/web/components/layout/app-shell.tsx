import type { ReactNode } from 'react';

import { MobileTabBar } from '@/components/layout/mobile-tab-bar';
import { SiteHeader } from '@/components/layout/site-header';

type AppShellProps = {
  children: ReactNode;
  /** Full-bleed routes (scanner) manage their own chrome padding. */
  fullBleed?: boolean;
};

export function AppShell({ children, fullBleed = false }: AppShellProps) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <div
        className={
          fullBleed
            ? ''
            : 'app-frame pb-24 pt-6 md:pb-10 md:pt-20'
        }
      >
        {children}
      </div>
      <MobileTabBar />
    </div>
  );
}
