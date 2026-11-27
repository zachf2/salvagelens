import type { ReactNode } from 'react';

import { ImpactLeaderboard } from '@/components/impact/ImpactLeaderboard';

export default function ImpactPage(): ReactNode {
  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Impact
        </h1>
        <p className="mt-2 max-w-xl text-sm text-muted">
          Track kilograms diverted and value recovered across orgs and harvesters.
        </p>
      </div>
      <ImpactLeaderboard />
    </section>
  );
}
