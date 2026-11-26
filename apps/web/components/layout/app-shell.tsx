import type { ReactNode } from 'react';

import { BottomDock } from '@/components/layout/bottom-dock';
import { TopBar } from '@/components/layout/top-bar';

type AppShellProps = {
  children: ReactNode;
  /** Full-bleed routes (scanner) manage their own chrome padding. */
  fullBleed?: boolean;
};

export function AppShell({ children, fullBleed = false }: AppShellProps) {
  return (
    <div className="app-atmosphere min-h-screen">
      <TopBar />
      <div
        className={
          fullBleed
            ? ''
            : 'mx-auto max-w-app px-4 pb-28 pt-6 md:pb-10 md:pt-24'
        }
      >
        {children}
      </div>
      <BottomDock />
    </div>
  );
}
