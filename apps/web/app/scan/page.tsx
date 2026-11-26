import type { ReactNode } from 'react';

import { LiveScannerDrawer } from '@/components/scan/LiveScannerDrawer';

export default function ScanPage(): ReactNode {
  return (
    <div className="fixed inset-0 z-30 md:left-0">
      <LiveScannerDrawer />
    </div>
  );
}
