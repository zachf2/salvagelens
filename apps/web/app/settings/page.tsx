import type { ReactNode } from 'react';

import { EnablePushButton } from '@/components/push/EnablePushButton';
import { Panel } from '@/components/ui/panel';

export default function SettingsPage(): ReactNode {
  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">Settings</h1>
        <p className="mt-2 max-w-xl text-sm text-muted">
          Alerts for this browser.
        </p>
      </div>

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
