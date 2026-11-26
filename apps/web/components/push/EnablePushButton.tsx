'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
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

export function EnablePushButton() {
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>(
    'idle',
  );
  const [message, setMessage] = useState<string | null>(null);

  async function enablePush() {
    setStatus('loading');
    setMessage(null);

    try {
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

      setStatus('success');
      setMessage('Push enabled — you will hear about nearby matches.');
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof Error ? err.message : 'Could not enable push');
    }
  }

  return (
    <div className="space-y-2">
      <Button
        className={status === 'success' ? 'anim-push-success' : undefined}
        onClick={() => void enablePush()}
        disabled={status === 'loading' || status === 'success'}
        variant={status === 'success' ? 'secondary' : 'primary'}
      >
        {status === 'loading'
          ? 'Enabling…'
          : status === 'success'
            ? 'Push enabled'
            : 'Enable push alerts'}
      </Button>
      {message ? (
        <p
          className={
            status === 'error'
              ? 'text-sm text-hazard-lockout'
              : 'text-sm text-ink-muted'
          }
          role="status"
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
