import type { ReactNode } from 'react';

import { ImpactLeaderboard } from '@/components/impact/ImpactLeaderboard';
import { EnablePushButton } from '@/components/push/EnablePushButton';
import { Panel } from '@/components/ui/panel';

export default function ImpactPage(): ReactNode {
  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">
          Impact
        </h1>
        <p className="mt-2 max-w-xl text-sm text-muted">
          Track kilograms diverted and value recovered across orgs and harvesters.
        </p>
      </div>
      <ImpactLeaderboard />
      <Panel className="space-y-3 p-5">
        <h2 className="text-lg font-semibold text-foreground">Alerts</h2>
        <p className="text-sm text-muted">
          Wishlist owners should enable push before the matching demo.
        </p>
        <EnablePushButton />
      </Panel>
    </section>
  );
}
