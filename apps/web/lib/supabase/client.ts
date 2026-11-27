import { createBrowserClient } from '@supabase/ssr';

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    );
  }

  return createBrowserClient(url, key, {
    auth: {
      // The callback route exchanges the PKCE code. Leaving detection on makes
      // the sidebar client consume that code, and the page then reports a
      // missing verifier.
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  });
}
