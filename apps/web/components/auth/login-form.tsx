'use client';

import { Button, Input, Label, TextField } from '@heroui/react';
import Link from 'next/link';
import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import {
  signInWithPassword,
  signUpWithPassword,
} from '@/app/login/actions';
import { Panel } from '@/components/ui/panel';

type Mode = 'signin' | 'signup';

function loginErrorMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : '';
  if (/invalid login credentials/i.test(message)) {
    return 'Email or password is incorrect.';
  }
  if (/user already registered/i.test(message)) {
    return 'That email already has an account. Sign in instead.';
  }
  if (/email rate|rate limit/i.test(message)) {
    return 'Too many attempts. Wait a bit, then try again.';
  }
  return message || 'Could not sign in';
}

function safeNext(value: string | null): string {
  if (value && value.startsWith('/') && !value.startsWith('//')) {
    return value;
  }
  return '/catalog';
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeNext(searchParams.get('next'));
  const callbackFailed = searchParams.get('error') === 'auth';
  const devFailed = searchParams.get('error') === 'dev';
  const resetOk = searchParams.get('reset') === 'ok';

  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [status, setStatus] = useState<
    'idle' | 'working' | 'confirm' | 'error' | 'success'
  >(callbackFailed || devFailed ? 'error' : resetOk ? 'success' : 'idle');
  const [message, setMessage] = useState<string | null>(
    callbackFailed
      ? 'That confirmation link is invalid or expired. Sign in or create an account.'
      : devFailed
        ? 'Dev sign-in failed. Check DEV_DUMMY_EMAIL / DEV_DUMMY_PASSWORD.'
        : resetOk
          ? 'Password updated. Sign in with your new password.'
          : null,
  );

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('working');
    setMessage(null);

    try {
      const result =
        mode === 'signin'
          ? await signInWithPassword(email, password, next)
          : await signUpWithPassword(email, password, next, displayName);

      if (result.error) {
        throw new Error(result.error);
      }

      if (result.needsConfirmation) {
        setStatus('confirm');
        setMessage(
          'Check your email to confirm the account, then sign in. (Or turn off Confirm email in Supabase Auth for instant access.)',
        );
        return;
      }

      router.replace(next);
      router.refresh();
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
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {mode === 'signin' ? 'Sign in' : 'Create account'}
        </h1>
        <p className="mt-2 text-sm text-muted">
          Use the email and password for your account.
        </p>
      </div>

      <Panel className="p-5" variant="secondary">
        <div className="mb-4 flex gap-2">
          <Button
            size="sm"
            variant={mode === 'signin' ? undefined : 'secondary'}
            className="min-h-11 flex-1"
            onPress={() => {
              setMode('signin');
              setStatus('idle');
              setMessage(null);
            }}
          >
            Sign in
          </Button>
          <Button
            size="sm"
            variant={mode === 'signup' ? undefined : 'secondary'}
            className="min-h-11 flex-1"
            onPress={() => {
              setMode('signup');
              setStatus('idle');
              setMessage(null);
            }}
          >
            Create account
          </Button>
        </div>

        <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
          {mode === 'signup' ? (
            <TextField
              name="displayName"
              type="text"
              fullWidth
              value={displayName}
              onChange={setDisplayName}
              variant="secondary"
            >
              <Label>Display name</Label>
              <Input
                autoComplete="nickname"
                placeholder="Optional"
                className="w-full"
              />
            </TextField>
          ) : null}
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
          <TextField
            name="password"
            type="password"
            isRequired
            fullWidth
            value={password}
            onChange={setPassword}
            variant="secondary"
          >
            <Label>Password</Label>
            <Input
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              placeholder="At least 6 characters"
              className="w-full"
            />
          </TextField>
          {mode === 'signin' ? (
            <p className="text-sm text-muted">
              <Link
                href="/forgot-password"
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                Forgot password?
              </Link>
            </p>
          ) : null}
          <Button
            type="submit"
            fullWidth
            className="min-h-12"
            isDisabled={status === 'working'}
            isPending={status === 'working'}
          >
            {status === 'working'
              ? mode === 'signin'
                ? 'Signing in…'
                : 'Creating…'
              : mode === 'signin'
                ? 'Sign in'
                : 'Create account'}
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
