'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';

import { AppFooter } from '@/components/layout/app-footer';
import { AppNavbar } from '@/components/layout/app-navbar';

type AppShellProps = {
  children: ReactNode;
  /** Full-bleed routes manage their own chrome padding. */
  fullBleed?: boolean;
};

export function AppShell({ children, fullBleed = false }: AppShellProps) {
  const pathname = usePathname();
  const edgeToEdge = pathname === '/scan' || pathname === '/depots';
  const pinPage = pathname === '/catalog';

  if (pathname === '/') {
    return (
      <div className="app-atmosphere min-h-dvh bg-background text-foreground">{children}</div>
    );
  }

  return (
    <div
      className={`app-atmosphere app-shell min-h-dvh bg-background text-foreground${pinPage ? ' app-shell-pin' : ''}`}
    >
      <AppNavbar />
      <div className="app-main">
        <div
          className={
            fullBleed || edgeToEdge
              ? ''
              : 'app-content mx-auto flex w-full max-w-app flex-1 flex-col py-5 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] md:pl-[max(2rem,env(safe-area-inset-left))] md:pr-[max(2rem,env(safe-area-inset-right))] md:py-8'
          }
        >
          {children}
        </div>
      </div>
      {edgeToEdge ? null : <AppFooter />}
    </div>
  );
}
