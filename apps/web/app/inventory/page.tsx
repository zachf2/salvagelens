import type { ReactNode } from 'react';
import { Suspense } from 'react';

import { MyInventory } from '@/components/inventory/MyInventory';
import { Panel } from '@/components/ui/panel';

export default function InventoryPage(): ReactNode {
  return (
    <Suspense fallback={<Panel className="p-5 text-sm text-muted">Loading inventory…</Panel>}>
      <MyInventory />
    </Suspense>
  );
}
