'use client';

import { Toast } from '@heroui/react';
import type { ReactNode } from 'react';

import { InAppEventToasts } from '@/components/notifications/in-app-event-toasts';
import { PresenceHeartbeat } from '@/components/notifications/presence-heartbeat';

type AppToastProviderProps = {
  children: ReactNode;
};

/** App-wide HeroUI toast region + realtime listeners + presence for away push. */
export function AppToastProvider({ children }: AppToastProviderProps) {
  return (
    <>
      {children}
      <Toast.Provider placement="top end" maxVisibleToasts={3} width={320} />
      <InAppEventToasts />
      <PresenceHeartbeat />
    </>
  );
}
