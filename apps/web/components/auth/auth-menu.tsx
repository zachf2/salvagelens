'use client';

import { ArrowLeftStartOnRectangleIcon, ArrowRightEndOnRectangleIcon } from '@heroicons/react/24/outline';
import { Button } from '@heroui/react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/cn';

export function AuthMenu({ collapsed = false }: { collapsed?: boolean }) {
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
    return <span className="inline-block h-8 w-full" aria-hidden />;
  }

  if (!email) {
    return (
      <Button
        size="sm"
        className="w-full min-w-0"
        onPress={() => router.push('/login')}
      >
        <ArrowRightEndOnRectangleIcon className="h-5 w-5 shrink-0" aria-hidden />
        <span className={cn(collapsed && 'sr-only')}>Sign in</span>
      </Button>
    );
  }

  const label = email.split('@')[0] ?? email;

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
  }

  return (
    <div className="flex flex-col gap-2">
      <span className={cn('truncate px-1 text-xs text-muted', collapsed && 'sr-only')} title={email}>
        {label}
      </span>
      <Button
        size="sm"
        variant="secondary"
        className="w-full min-w-0"
        onPress={() => void signOut()}
      >
        <ArrowLeftStartOnRectangleIcon className="h-5 w-5 shrink-0" aria-hidden />
        <span className={cn(collapsed && 'sr-only')}>Sign out</span>
      </Button>
    </div>
  );
}
