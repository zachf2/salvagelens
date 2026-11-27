'use client';

import { Button } from '@heroui/react';
import { useEffect, useState } from 'react';

import { postPushSubscribe } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

type PushStatus = 'checking' | 'idle' | 'loading' | 'success' | 'error';

async function existingSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return null;
  }
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) {
    return null;
  }
  return registration.pushManager.getSubscription();
}

export function EnablePushButton() {
  const [status, setStatus] = useState<PushStatus>('checking');
  const [message, setMessage] = useState<string | null>(null);
  const [justEnabled, setJustEnabled] = useState(false);

  async function enablePush(announce: boolean): Promise<void> {
    if (announce) {
      setStatus('loading');
      setMessage(null);
    }

    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      throw new Error('Web Push is not supported in this browser.');
    }

    const vapid = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapid) {
      throw new Error('NEXT_PUBLIC_VAPID_PUBLIC_KEY is not configured.');
    }

    const token = await getAccessToken();
    if (!token) {
      throw new Error('Sign in before enabling push.');
    }

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      throw new Error('Notification permission was not granted.');
    }

    const registration = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;

    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapid) as BufferSource,
    });

    const json = subscription.toJSON();
    const endpoint = json.endpoint;
    const p256dh = json.keys?.p256dh;
    const auth = json.keys?.auth;
    if (!endpoint || !p256dh || !auth) {
      throw new Error('Push subscription keys were incomplete.');
    }

    await postPushSubscribe(token, {
      endpoint,
      keys: { p256dh, auth },
    });

    if (announce) {
      setJustEnabled(true);
      setMessage('Push enabled — you will hear about nearby matches.');
    }
    setStatus('success');
  }

  useEffect(() => {
    let cancelled = false;

    async function restore() {
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
        if (!cancelled) {
          setStatus('idle');
        }
        return;
      }

      if (!cancelled) {
        setStatus('success');
      }

      try {
        const subscription = await existingSubscription();
        if (cancelled || subscription) {
          return;
        }
        await enablePush(false);
      } catch {
        if (!cancelled) {
          setStatus('success');
        }
      }
    }

    void restore();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-2">
      <Button
        className={justEnabled ? 'anim-push-success' : undefined}
        onPress={() => {
          void enablePush(true).catch((err: unknown) => {
            setStatus('error');
            setMessage(err instanceof Error ? err.message : 'Could not enable push');
          });
        }}
        isDisabled={status === 'checking' || status === 'loading' || status === 'success'}
        isPending={status === 'checking' || status === 'loading'}
        variant={status === 'success' ? 'secondary' : undefined}
      >
        {status === 'checking'
          ? 'Checking…'
          : status === 'loading'
            ? 'Enabling…'
            : status === 'success'
              ? 'Push enabled'
              : 'Enable push alerts'}
      </Button>
      {message ? (
        <p
          className={
            status === 'error' ? 'text-sm text-danger' : 'text-sm text-muted'
          }
          role="status"
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
