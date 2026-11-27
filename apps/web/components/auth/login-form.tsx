'use client';

import { Button, Input, Label, TextField } from '@heroui/react';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';

import { Panel } from '@/components/ui/panel';
import { createClient } from '@/lib/supabase/client';

function loginErrorMessage(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const message = err instanceof Error ? err.message : '';
  if (
    code === 'over_email_send_rate_limit' ||
    /rate limit/i.test(message)
  ) {
    return 'The email sender is rate limited. Wait about an hour, then request another link. Sending again will not get through sooner.';
  }
  return message || 'Could not send link';
}

export function LoginForm() {
  const searchParams = useSearchParams();
  const next = searchParams.get('next') ?? '/map';
  const callbackFailed = searchParams.get('error') === 'auth';
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>(
    callbackFailed ? 'error' : 'idle',
  );
  const [message, setMessage] = useState<string | null>(
    callbackFailed
      ? 'That magic link is invalid or expired. Request a new one.'
      : null,
  );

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
      setMessage(loginErrorMessage(err));
    }
  }

  return (
    <section className="mx-auto max-w-md space-y-6 pt-4">
      <div>
        <p className="text-sm font-semibold tracking-[0.08em] text-accent">
          SalvageLens
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">
          Sign in
        </h1>
        <p className="mt-2 text-sm text-muted">
          We email a magic link — no password.
        </p>
      </div>

      <Panel className="p-5" variant="secondary">
        <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
          <TextField
            name="email"
            type="email"
            isRequired
            fullWidth
            value={email}
            onChange={setEmail}
            variant="secondary"
          >
            <Label>Email</Label>
            <Input
              autoComplete="email"
              placeholder="you@example.com"
              className="w-full"
            />
          </TextField>
          <Button
            type="submit"
            fullWidth
            isDisabled={status === 'sending' || status === 'sent'}
            isPending={status === 'sending'}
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
                ? 'mt-4 text-sm text-danger'
                : 'mt-4 text-sm text-muted'
            }
            role="status"
          >
            {message}
          </p>
        ) : null}
      </Panel>
    </section>
  );
}
