'use client';

const CLIENT_ID_KEY = 'salvagelens.presence.client_id';

/** Stable per-tab client id for presence heartbeats. */
export function getPresenceClientId(): string {
  if (typeof window === 'undefined') {
    return 'ssr';
  }
  try {
    const existing = sessionStorage.getItem(CLIENT_ID_KEY);
    if (existing && existing.length > 0 && existing.length <= 128) {
      return existing;
    }
    const next =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `c-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(CLIENT_ID_KEY, next);
    return next;
  } catch {
    return `c-${Date.now()}`;
  }
}

/** True when this tab can show in-app toasts (visible document). */
export function isAppVisible(): boolean {
  if (typeof document === 'undefined') {
    return true;
  }
  return document.visibilityState === 'visible';
}
