'use server';

import { headers } from 'next/headers';

import { createClient } from '@/lib/supabase/server';

function safeNext(value: string): string {
  if (value.startsWith('/') && !value.startsWith('//')) {
    return value;
  }
  return '/catalog';
}

function originFrom(headerStore: Headers): string | null {
  const origin = headerStore.get('origin');
  if (origin) {
    return origin;
  }
  const host = headerStore.get('x-forwarded-host') ?? headerStore.get('host');
  if (!host) {
    return null;
  }
  const proto = headerStore.get('x-forwarded-proto') ?? 'http';
  return `${proto}://${host}`;
}

export type AuthActionResult = {
  error: string | null;
  needsConfirmation?: boolean;
};

export async function signInWithPassword(
  email: string,
  password: string,
  _nextPath: string,
): Promise<AuthActionResult> {
  const trimmed = email.trim();
  if (!trimmed || !password) {
    return { error: 'Email and password are required.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: trimmed,
    password,
  });

  if (error) {
    return { error: error.message };
  }
  return { error: null };
}

export async function signUpWithPassword(
  email: string,
  password: string,
  nextPath: string,
  displayName?: string,
): Promise<AuthActionResult> {
  const trimmed = email.trim();
  if (!trimmed || !password) {
    return { error: 'Email and password are required.' };
  }
  if (password.length < 6) {
    return { error: 'Password must be at least 6 characters.' };
  }

  const origin = originFrom(await headers());
  if (!origin) {
    return { error: 'Could not determine the app URL.' };
  }

  const next = safeNext(nextPath);
  const supabase = await createClient();
  const name = displayName?.trim();
  const { data, error } = await supabase.auth.signUp({
    email: trimmed,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
      data: {
        display_name: name || trimmed.split('@')[0] || 'Member',
        role: 'harvester',
      },
    },
  });

  if (error) {
    return { error: error.message };
  }

  // Confirm-email projects return a user without a session until the link is clicked.
  if (!data.session) {
    return { error: null, needsConfirmation: true };
  }

  return { error: null };
}

export async function requestPasswordReset(
  email: string,
): Promise<AuthActionResult> {
  const trimmed = email.trim();
  if (!trimmed) {
    return { error: 'Email is required.' };
  }

  const origin = originFrom(await headers());
  if (!origin) {
    return { error: 'Could not determine the app URL.' };
  }

  const supabase = await createClient();
  // Always return a generic success to the client — Supabase does not reveal
  // whether the address is registered when the project uses default settings.
  const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
    redirectTo: `${origin}/auth/callback?next=${encodeURIComponent('/reset-password')}`,
  });

  if (error) {
    if (/rate limit|email rate/i.test(error.message)) {
      return { error: error.message };
    }
    // Avoid leaking account existence on unexpected provider errors.
    return { error: null };
  }

  return { error: null };
}

export async function updatePassword(
  password: string,
): Promise<AuthActionResult> {
  if (!password) {
    return { error: 'Password is required.' };
  }
  if (password.length < 6) {
    return { error: 'Password must be at least 6 characters.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      error:
        'This reset link is invalid or expired. Request a new password reset email.',
    };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return { error: error.message };
  }

  // End the recovery session so the user can sign in with the new password.
  await supabase.auth.signOut();

  return { error: null };
}
