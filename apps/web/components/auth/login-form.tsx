'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { Island } from '@/components/ui/island';
import { createClient } from '@/lib/supabase/client';

export function LoginForm() {
  const searchParams = useSearchParams();
  const next = searchParams.get('next') ?? '/map';
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>(
    'idle',
  );
  const [message, setMessage] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('sending');
    setMessage(null);

    try {
      const supabase = createClient();
      const origin = window.location.origin;
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
        },
      });
      if (error) {
        throw error;
      }
      setStatus('sent');
      setMessage('Check your email for the magic link.');
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof Error ? err.message : 'Could not send link');
    }
  }

  return (
    <section className="mx-auto max-w-md space-y-6 pt-4">
      <div>
        <p className="text-sm font-semibold tracking-[0.08em] text-ink">
          SalvageLens
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink">
          Sign in
        </h1>
        <p className="mt-2 text-sm text-ink-muted">
          We email a magic link — no password.
        </p>
      </div>

      <Island className="p-5">
        <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
          <label className="block space-y-2 text-sm">
            <span className="text-ink-secondary">Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="h-11 w-full rounded-xl border border-island-border bg-black/30 px-3 text-ink outline-none ring-accent focus:ring-2"
              placeholder="you@example.com"
            />
          </label>
          <Button
            type="submit"
            className="w-full"
            disabled={status === 'sending' || status === 'sent'}
          >
            {status === 'sending'
              ? 'Sending…'
              : status === 'sent'
                ? 'Link sent'
                : 'Email magic link'}
          </Button>
        </form>
        {message ? (
          <p
            className={
              status === 'error'
                ? 'mt-4 text-sm text-hazard-lockout'
                : 'mt-4 text-sm text-ink-muted'
            }
            role="status"
          >
            {message}
          </p>
        ) : null}
      </Island>
    </section>
  );
}
