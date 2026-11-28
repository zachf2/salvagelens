'use client';

import { useEffect } from 'react';

/** Registers the app service worker sitewide (installability + push). */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) {
      return;
    }
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      // Installability degrades quietly when registration fails (e.g. insecure origin).
    });
  }, []);

  return null;
}
