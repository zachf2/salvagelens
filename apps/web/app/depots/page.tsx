'use client';

import dynamic from 'next/dynamic';
import { Suspense } from 'react';
import type { ReactNode } from 'react';

const DepotExplorer = dynamic(
  () => import('@/components/depots/DepotExplorer').then((mod) => mod.DepotExplorer),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center px-4 text-sm text-muted">Loading depots…</div>
    ),
  },
);

export default function DepotsPage(): ReactNode {
  return (
    <div className="app-bleed">
      <Suspense
        fallback={
          <div className="flex h-full items-center px-4 text-sm text-muted">Loading depots…</div>
        }
      >
        <DepotExplorer />
      </Suspense>
    </div>
  );
}
