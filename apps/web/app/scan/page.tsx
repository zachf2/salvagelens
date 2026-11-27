import type { ReactNode } from 'react';

import { LiveScannerDrawer } from '@/components/scan/LiveScannerDrawer';

export default function ScanPage(): ReactNode {
  return (
    <div className="app-bleed">
      <LiveScannerDrawer />
    </div>
  );
}
