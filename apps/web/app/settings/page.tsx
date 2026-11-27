import type { ReactNode } from 'react';
import Link from 'next/link';

import { EnablePushButton } from '@/components/push/EnablePushButton';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Panel } from '@/components/ui/panel';

export default function SettingsPage(): ReactNode {
  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Settings</h1>
        <p className="mt-2 max-w-xl text-sm text-muted">
          Appearance and alerts for this browser. Profile and sign out live under{' '}
          <Link href="/account" className="text-accent">
            Account
          </Link>
          .
        </p>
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
        <h2 className="text-lg font-semibold text-foreground">Notifications</h2>
        <p className="text-sm text-muted">
          Wishlist owners should enable push before the matching demo.
        </p>
        <EnablePushButton />
      </Panel>
    </section>
  );
}
