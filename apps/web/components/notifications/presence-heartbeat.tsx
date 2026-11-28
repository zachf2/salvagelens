'use client';

import { useEffect } from 'react';

import { postPushPresence } from '@/lib/api';
import { getPresenceClientId, isAppVisible } from '@/lib/presence';
import { getAccessToken } from '@/lib/session';
import { createClient } from '@/lib/supabase/client';

const HEARTBEAT_MS = 25_000;

/**
 * Reports tab visibility to Nest so Web Push is skipped while in-app
 * (HeroUI toasts + Realtime cover the focused/visible case).
 *
 * Away = `document.visibilityState === 'hidden'` or no heartbeat within 60s
 * (closed tab / no live client). Immediate `visible: false` on hide/pagehide.
 */
export function PresenceHeartbeat() {
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    const clientId = getPresenceClientId();

    async function send(visible: boolean): Promise<void> {
      if (cancelled) {
        return;
      }
      try {
        const token = await getAccessToken();
        if (!token || cancelled) {
          return;
        }
        await postPushPresence(token, { client_id: clientId, visible });
      } catch {
        // Presence is best-effort; push may over-notify until the next beat.
      }
    }

    function pulse(): void {
      void send(isAppVisible());
    }

    function startTimer(): void {
      if (timer) {
        clearInterval(timer);
      }
      timer = setInterval(() => {
        if (isAppVisible()) {
          void send(true);
        }
      }, HEARTBEAT_MS);
    }

    void (async () => {
      const supabase = createClient();
      const { data } = await supabase.auth.getSession();
      if (!data.session || cancelled) {
        return;
      }
      pulse();
      startTimer();
    })();

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void send(false);
      } else {
        pulse();
        startTimer();
      }
    };

    const onPageHide = () => {
      void send(false);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);

    const { data: authListener } = createClient().auth.onAuthStateChange(
      (event) => {
        if (event === 'SIGNED_OUT') {
          return;
        }
        if (
          event === 'SIGNED_IN' ||
          event === 'TOKEN_REFRESHED' ||
          event === 'INITIAL_SESSION'
        ) {
          pulse();
          startTimer();
        }
      },
    );

    return () => {
      cancelled = true;
      if (timer) {
        clearInterval(timer);
      }
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      authListener.subscription.unsubscribe();
      // Do not mark away on unmount — React Strict Mode remounts would
      // briefly clear presence and allow duplicate push + toast.
    };
  }, []);

  return null;
}
