'use client';

import dynamic from 'next/dynamic';
import type { ReactNode } from 'react';

import { Panel } from '@/components/ui/panel';

const HarvesterMapFeed = dynamic(
  () =>
    import('@/components/map/HarvesterMapFeed').then((mod) => mod.HarvesterMapFeed),
  {
    ssr: false,
    loading: () => (
      <Panel className="p-5 text-sm text-muted">Loading map…</Panel>
    ),
  },
);

export default function MapPage(): ReactNode {
  return <HarvesterMapFeed />;
}
