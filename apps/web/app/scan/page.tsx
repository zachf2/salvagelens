import type { ReactNode } from 'react';

import { LiveScannerDrawer } from '@/components/scan/LiveScannerDrawer';

export default function ScanPage(): ReactNode {
  return (
    <div className="app-bleed fixed inset-y-0 right-0 z-30">
      <LiveScannerDrawer />
    </div>
  );
}
