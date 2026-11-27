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

export async function sendMagicLink(
  email: string,
  nextPath: string,
): Promise<{ error: string | null }> {
  const origin = originFrom(await headers());
  if (!origin) {
    return { error: 'Could not determine the app URL.' };
  }

  const supabase = await createClient();
  const next = safeNext(nextPath);
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
      shouldCreateUser: true,
    },
  });

  if (error) {
    return { error: error.message };
  }
  return { error: null };
}
