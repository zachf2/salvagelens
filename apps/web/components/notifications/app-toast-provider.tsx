'use client';

import { Toast } from '@heroui/react';
import type { ReactNode } from 'react';

import { InAppEventToasts } from '@/components/notifications/in-app-event-toasts';

type AppToastProviderProps = {
  children: ReactNode;
};

/** App-wide HeroUI toast region + realtime lifecycle listeners. */
export function AppToastProvider({ children }: AppToastProviderProps) {
  return (
    <>
      {children}
      <Toast.Provider placement="top end" maxVisibleToasts={3} width={320} />
      <InAppEventToasts />
    </>
  );
}
