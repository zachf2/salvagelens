import type { ReactNode } from 'react';
import { Suspense } from 'react';

import { MyClaims } from '@/components/claims/MyClaims';
import { Panel } from '@/components/ui/panel';

export default function ClaimsPage(): ReactNode {
  return (
    <Suspense fallback={<Panel className="p-5 text-sm text-muted">Loading claims…</Panel>}>
      <MyClaims />
    </Suspense>
  );
}
