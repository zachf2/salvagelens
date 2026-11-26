'use client';

import dynamic from 'next/dynamic';
import type { ReactNode } from 'react';

import { Island } from '@/components/ui/island';

const HarvesterMapFeed = dynamic(
  () =>
    import('@/components/map/HarvesterMapFeed').then((mod) => mod.HarvesterMapFeed),
  {
    ssr: false,
    loading: () => (
      <Island className="p-5 text-sm text-ink-muted">Loading map…</Island>
    ),
  },
);

export default function MapPage(): ReactNode {
  return <HarvesterMapFeed />;
}
