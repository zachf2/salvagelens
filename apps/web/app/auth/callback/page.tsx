'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Panel } from '@/components/ui/panel';
import { createClient } from '@/lib/supabase/client';

function safeNext(value: string | null): string {
  if (value && value.startsWith('/') && !value.startsWith('//')) {
    return value;
  }
  return '/catalog';
}

export default function AuthCallbackPage() {
  const router = useRouter();
  const [message, setMessage] = useState('Signing you in…');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    const params = new URLSearchParams(window.location.search);
    const next = safeNext(params.get('next'));
    const code = params.get('code');
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const hasImplicitSession = hash.has('access_token');
    const description = params.get('error_description');

    async function finish() {
      if (description && !hasImplicitSession && !code) {
        setFailed(true);
        setMessage(description.replace(/\+/g, ' '));
        return;
      }

      if (code) {
        // Middleware exchanges the code when it can. This is only a fallback
        // for a request that reached the page with the verifier still stored.
        const flowId = params.get('sb_flow_id');
        const { error } = await supabase.auth.exchangeCodeForSession(
          code,
          flowId ? { flowId } : undefined,
        );
        if (error) {
          setFailed(true);
          setMessage(error.message);
          return;
        }
        router.replace(next);
        return;
      }

      const accessToken = hash.get('access_token');
      const refreshToken = hash.get('refresh_token');
      if (accessToken && refreshToken) {
        // Magic links return the session in the URL hash. The browser client
        // uses PKCE, so it will not store that hash on its own.
        const { error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (error) {
          setFailed(true);
          setMessage(error.message);
          return;
        }
        router.replace(next);
        return;
      }

      setFailed(true);
      setMessage('This magic link could not be used.');
    }

    void finish();
  }, [router]);

  return (
    <section className="mx-auto max-w-md pt-4">
      <Panel className="p-5" variant="secondary">
        <p
          className={failed ? 'text-sm text-danger' : 'text-sm text-muted'}
          role="status"
        >
          {message}
        </p>
        {failed ? (
          <Link
            href="/login"
            className="mt-4 inline-block text-sm font-medium text-foreground underline-offset-4 hover:underline"
          >
            Request a new link
          </Link>
        ) : null}
      </Panel>
    </section>
  );
}
