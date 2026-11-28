'use client';

import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { Button, Chip } from '@heroui/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { InstallAppButton } from '@/components/pwa/install-app-button';
import { EnablePushButton } from '@/components/push/EnablePushButton';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Panel } from '@/components/ui/panel';
import { createClient } from '@/lib/supabase/client';

type ProfileState = {
  email: string | null;
  displayName: string | null;
  role: string | null;
};

export default function AccountPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileState>({
    email: null,
    displayName: null,
    role: null,
  });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      const supabase = createClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData.session?.user;
      if (!user) {
        if (active) {
          setReady(true);
        }
        return;
      }
      const { data } = await supabase
        .from('profiles')
        .select('display_name, role')
        .eq('id', user.id)
        .maybeSingle();
      if (!active) {
        return;
      }
      setProfile({
        email: user.email ?? null,
        displayName: data?.display_name ?? null,
        role: data?.role ?? null,
      });
      setReady(true);
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Account
        </h1>
        <p className="mt-2 max-w-xl text-sm text-muted">
          Profile, inventory, claims, and sign out.
        </p>
      </div>

      <Panel className="space-y-3 p-5">
        <h2 className="text-lg font-semibold text-foreground">Profile</h2>
        {!ready ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : profile.email ? (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted">Display name</dt>
              <dd className="mt-1 font-medium text-foreground">
                {profile.displayName ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Email</dt>
              <dd className="mt-1 break-all font-medium text-foreground">
                {profile.email}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Role</dt>
              <dd className="mt-1">
                {profile.role ? (
                  <Chip size="sm" variant="secondary">
                    {profile.role}
                  </Chip>
                ) : (
                  '—'
                )}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm text-muted">
            Not signed in.{' '}
            <Link href="/login" className="font-medium text-accent">
              Sign in
            </Link>
          </p>
        )}
        {profile.email ? (
          <Button variant="secondary" className="mt-2 w-auto" onPress={() => void signOut()}>
            Sign out
          </Button>
        ) : null}
      </Panel>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/inventory" className="block">
          <Panel className="flex h-full items-center justify-between gap-3 p-5">
            <div>
              <h2 className="text-lg font-semibold text-foreground">My devices</h2>
              <p className="mt-1 text-sm text-muted">Inventory and lockout depot routing.</p>
            </div>
            <ArrowRightIcon className="h-5 w-5 shrink-0 text-muted" aria-hidden />
          </Panel>
        </Link>
        <Link href="/claims" className="block">
          <Panel className="flex h-full items-center justify-between gap-3 p-5">
            <div>
              <h2 className="text-lg font-semibold text-foreground">My claims</h2>
              <p className="mt-1 text-sm text-muted">Active claims you are picking up.</p>
            </div>
            <ArrowRightIcon className="h-5 w-5 shrink-0 text-muted" aria-hidden />
          </Panel>
        </Link>
      </div>

      <Panel className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Appearance</h2>
          <p className="mt-1 text-sm text-muted">
            Starts from this browser’s theme until you choose one.
          </p>
        </div>
        <ThemeToggle />
      </Panel>

      <Panel className="space-y-3 p-5">
        <h2 className="text-lg font-semibold text-foreground">Install app</h2>
        <p className="text-sm text-muted">
          Add SalvageLens to your home screen for a standalone window. When you
          are signed in, relaunch opens Catalog; signed-out opens the landing
          page.
        </p>
        <InstallAppButton />
      </Panel>

      <Panel className="space-y-3 p-5">
        <h2 className="text-lg font-semibold text-foreground">Notifications</h2>
        <p className="text-sm text-muted">
          Match, claim, expiry, and depot reminders use Web Push when enabled.
        </p>
        <EnablePushButton />
      </Panel>
    </section>
  );
}
