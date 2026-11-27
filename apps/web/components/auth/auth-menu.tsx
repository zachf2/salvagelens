'use client';

import { Button } from '@heroui/react';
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
    return <span className="inline-block h-8 w-16 shrink-0" aria-hidden />;
  }

  if (!email) {
    return (
      <Button size="sm" className="shrink-0" onPress={() => router.push('/login')}>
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
    <div className="flex shrink-0 items-center gap-2">
      <span className="hidden max-w-[10rem] truncate text-sm text-muted sm:inline" title={email}>
        {label}
      </span>
      <Button size="sm" variant="secondary" onPress={() => void signOut()}>
        Sign out
      </Button>
    </div>
  );
}
