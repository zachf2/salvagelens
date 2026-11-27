'use client';

import { ArrowLeftStartOnRectangleIcon, ArrowRightEndOnRectangleIcon } from '@heroicons/react/24/outline';
import { Button, Tooltip } from '@heroui/react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { createClient } from '@/lib/supabase/client';

export function AuthMenu() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) {
        return;
      }
      setEmail(data.session?.user.email ?? null);
      setReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user.email ?? null);
      setReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  if (!ready) {
    return <span className="inline-block h-8 w-16" aria-hidden />;
  }

  if (!email) {
    return (
      <Button size="sm" className="w-auto" onPress={() => router.push('/login')}>
        <ArrowRightEndOnRectangleIcon aria-hidden />
        Sign in
      </Button>
    );
  }

  const label = email.split('@')[0] ?? email;

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
  }

  return (
    <div className="flex items-center gap-1">
      <Tooltip delay={400}>
        <Button
          isIconOnly
          size="sm"
          variant="tertiary"
          className="nav-tertiary"
          aria-label="Sign out"
          onPress={() => void signOut()}
        >
          <ArrowLeftStartOnRectangleIcon aria-hidden />
        </Button>
        <Tooltip.Content>Sign out</Tooltip.Content>
      </Tooltip>
      <button
        type="button"
        className="hidden max-w-32 truncate text-xs text-muted sm:inline hover:text-foreground"
        title={email}
        aria-label={`Account, ${email}`}
        onClick={() => router.push('/account')}
      >
        {label}
      </button>
    </div>
  );
}
