'use client';

import { Button, Input, Label, TextField } from '@heroui/react';
import Link from 'next/link';
import { useState } from 'react';

import { requestPasswordReset } from '@/app/login/actions';
import { Panel } from '@/components/ui/panel';

function resetRequestErrorMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : '';
  if (/email rate|rate limit/i.test(message)) {
    return 'Too many attempts. Wait a bit, then try again.';
  }
  return message || 'Could not send a reset email.';
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'working' | 'sent' | 'error'>(
    'idle',
  );
  const [message, setMessage] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('working');
    setMessage(null);

    try {
      const result = await requestPasswordReset(email);
      if (result.error) {
        throw new Error(result.error);
      }
      setStatus('sent');
      setMessage(
        'If an account exists for that email, we sent a reset link. Check your inbox and spam folder.',
      );
    } catch (err) {
      setStatus('error');
      setMessage(resetRequestErrorMessage(err));
    }
  }

  return (
    <section className="mx-auto max-w-md space-y-6 pt-4">
      <div>
        <p className="text-sm font-semibold tracking-[0.08em] text-accent">
          SalvageLens
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Forgot password
        </h1>
        <p className="mt-2 text-sm text-muted">
          Enter your account email and we will send a reset link if it matches
          an account.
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
            isDisabled={status === 'sent'}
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
            className="min-h-12"
            isDisabled={status === 'working' || status === 'sent'}
            isPending={status === 'working'}
          >
            {status === 'working'
              ? 'Sending…'
              : status === 'sent'
                ? 'Email sent'
                : 'Send reset link'}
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
        <p className="mt-4 text-sm text-muted">
          <Link
            href="/login"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Back to sign in
          </Link>
        </p>
      </Panel>
    </section>
  );
}
