'use client';

import { Button, Input, Label, TextField } from '@heroui/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { updatePassword } from '@/app/login/actions';
import { Panel } from '@/components/ui/panel';
import { createClient } from '@/lib/supabase/client';

function passwordErrorMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : '';
  if (/at least|too short|weak|password/i.test(message) && message.length < 120) {
    return message;
  }
  if (/session|expired|invalid/i.test(message)) {
    return 'This reset link is invalid or expired. Request a new password reset email.';
  }
  return message || 'Could not update password.';
}

export function ResetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [ready, setReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [status, setStatus] = useState<'idle' | 'working' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();

    async function checkSession() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setHasSession(Boolean(user));
      setReady(true);
      if (!user) {
        setStatus('error');
        setMessage(
          'This reset link is invalid or expired. Request a new password reset email.',
        );
      }
    }

    void checkSession();
  }, []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hasSession) {
      return;
    }
    if (password !== confirm) {
      setStatus('error');
      setMessage('Passwords do not match.');
      return;
    }

    setStatus('working');
    setMessage(null);

    try {
      const result = await updatePassword(password);
      if (result.error) {
        throw new Error(result.error);
      }
      router.replace('/login?reset=ok');
      router.refresh();
    } catch (err) {
      setStatus('error');
      setMessage(passwordErrorMessage(err));
    }
  }

  return (
    <section className="mx-auto max-w-md space-y-6 pt-4">
      <div>
        <p className="text-sm font-semibold tracking-[0.08em] text-accent">
          SalvageLens
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Set new password
        </h1>
        <p className="mt-2 text-sm text-muted">
          Choose a new password for your SalvageLens account.
        </p>
      </div>

      <Panel className="p-5" variant="secondary">
        {!ready ? (
          <p className="text-sm text-muted" role="status">
            Checking reset link…
          </p>
        ) : hasSession ? (
          <form
            className="space-y-4"
            onSubmit={(event) => void onSubmit(event)}
          >
            <TextField
              name="password"
              type="password"
              isRequired
              fullWidth
              value={password}
              onChange={setPassword}
              variant="secondary"
            >
              <Label>New password</Label>
              <Input
                autoComplete="new-password"
                placeholder="At least 6 characters"
                className="w-full"
              />
            </TextField>
            <TextField
              name="confirm"
              type="password"
              isRequired
              fullWidth
              value={confirm}
              onChange={setConfirm}
              variant="secondary"
            >
              <Label>Confirm password</Label>
              <Input
                autoComplete="new-password"
                placeholder="Re-enter password"
                className="w-full"
              />
            </TextField>
            <Button
              type="submit"
              fullWidth
              className="min-h-12"
              isDisabled={status === 'working'}
              isPending={status === 'working'}
            >
              {status === 'working' ? 'Saving…' : 'Update password'}
            </Button>
          </form>
        ) : null}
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
        {!hasSession && ready ? (
          <div className="mt-4 flex flex-col gap-2 text-sm">
            <Link
              href="/forgot-password"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Request a new reset link
            </Link>
            <Link
              href="/login"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Back to sign in
            </Link>
          </div>
        ) : null}
      </Panel>
    </section>
  );
}
