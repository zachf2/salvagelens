'use client';

import dynamic from 'next/dynamic';
import type { ReactNode } from 'react';

import { Panel } from '@/components/ui/panel';

const DeviceCatalog = dynamic(
  () => import('@/components/catalog/DeviceCatalog').then((mod) => mod.DeviceCatalog),
  {
    ssr: false,
    loading: () => <Panel className="p-5 text-sm text-muted">Loading catalog…</Panel>,
  },
);

export default function CatalogPage(): ReactNode {
  return <DeviceCatalog />;
}
