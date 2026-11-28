'use client';

import { Button } from '@heroui/react';
import { useEffect, useState } from 'react';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const media = window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone =
    'standalone' in navigator
    && Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return media || iosStandalone;
}

function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  const ua = navigator.userAgent;
  const iOS = /iPad|iPhone|iPod/.test(ua)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const webkit = /WebKit/.test(ua);
  const chromeIos = /CriOS|FxiOS|EdgiOS/.test(ua);
  return iOS && webkit && !chromeIos;
}

type InstallState =
  | 'checking'
  | 'available'
  | 'installed'
  | 'ios-tip'
  | 'unavailable';

export function InstallAppButton() {
  const [state, setState] = useState<InstallState>('checking');
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isStandaloneDisplay()) {
      setState('installed');
      return;
    }

    let cancelled = false;
    const onPrompt = (event: Event) => {
      event.preventDefault();
      if (cancelled) {
        return;
      }
      setDeferred(event as BeforeInstallPromptEvent);
      setState('available');
    };
    const onInstalled = () => {
      if (cancelled) {
        return;
      }
      setDeferred(null);
      setState('installed');
      setMessage('SalvageLens is installed on this device.');
    };

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);

    // Give Chromium a moment to fire beforeinstallprompt; then settle.
    const timer = window.setTimeout(() => {
      if (cancelled) {
        return;
      }
      setState((current) => {
        if (current !== 'checking') {
          return current;
        }
        if (isIosSafari()) {
          return 'ios-tip';
        }
        return 'unavailable';
      });
    }, 1200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function install() {
    if (!deferred) {
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      setDeferred(null);
      if (choice.outcome === 'accepted') {
        setState('installed');
        setMessage('SalvageLens is installed on this device.');
      } else {
        // Chromium typically will not re-fire beforeinstallprompt in this session.
        setState('unavailable');
        setMessage(
          'Install dismissed. Use the browser install menu, or reload later to try again.',
        );
      }
    } catch {
      setMessage('Could not open the install prompt.');
      setState('unavailable');
    } finally {
      setBusy(false);
    }
  }

  if (state === 'checking') {
    return (
      <p className="text-sm text-muted" role="status">
        Checking install status…
      </p>
    );
  }

  if (state === 'installed') {
    return (
      <div className="space-y-2">
        <Button variant="secondary" isDisabled>
          App installed
        </Button>
        {message ? <p className="text-sm text-muted">{message}</p> : null}
      </div>
    );
  }

  if (state === 'ios-tip') {
    return (
      <p className="text-sm text-muted">
        On iPhone or iPad: tap Share, then Add to Home Screen.
      </p>
    );
  }

  if (state === 'unavailable') {
    return (
      <p className="text-sm text-muted">
        Install is unavailable in this browser session. Open SalvageLens in
        Chrome or Edge on a secure origin, or use the browser’s install menu.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <Button
        className="w-auto"
        isPending={busy}
        isDisabled={busy}
        onPress={() => {
          void install();
        }}
      >
        Install app
      </Button>
      {message ? (
        <p className="text-sm text-muted" role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}
