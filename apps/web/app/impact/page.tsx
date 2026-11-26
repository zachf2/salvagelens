import type { ReactNode } from 'react';

import { ImpactLeaderboard } from '@/components/impact/ImpactLeaderboard';
import { EnablePushButton } from '@/components/push/EnablePushButton';
import { Island } from '@/components/ui/island';

export default function ImpactPage(): ReactNode {
  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-ink">Impact</h1>
        <p className="mt-2 max-w-xl text-sm text-ink-muted">
          Track kilograms diverted and value recovered across orgs and harvesters.
        </p>
      </div>
      <ImpactLeaderboard />
      <Island className="space-y-3 p-5">
        <h2 className="text-lg font-semibold text-ink">Alerts</h2>
        <p className="text-sm text-ink-muted">
          Wishlist owners should enable push before the matching demo.
        </p>
        <EnablePushButton />
      </Island>
    </section>
  );
}
