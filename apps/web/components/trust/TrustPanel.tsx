'use client';

import { Button } from '@heroui/react';
import { useState } from 'react';

import { Panel } from '@/components/ui/panel';
import { formatScanTime } from '@/lib/devices';
import { HAZARD_LABEL } from '@/lib/hazard';
import type { HazardTier } from '@salvagelens/shared';

type TrustPanelProps = {
  ownerName: string;
  ownerRole?: string | null;
  scannedAt?: string;
  hazardTier: HazardTier;
  deviceId: string;
  /** False until we know whether the viewer owns this device. */
  reportReady?: boolean;
  /** False when the signed-in viewer owns this device. */
  canReport?: boolean;
};

export function TrustPanel({
  ownerName,
  ownerRole,
  scannedAt,
  hazardTier,
  deviceId,
  reportReady = true,
  canReport = true,
}: TrustPanelProps) {
  const [reported, setReported] = useState(false);

  return (
    <Panel className="space-y-3 p-5">
      <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
        Trust
      </h2>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted">Owner</dt>
          <dd className="mt-1 font-medium text-foreground">
            {ownerName}
            {ownerRole ? (
              <span className="ml-2 text-xs font-normal text-muted">({ownerRole})</span>
            ) : null}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Scanned</dt>
          <dd className="mt-1 font-medium text-foreground">{formatScanTime(scannedAt)}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-xs text-muted">Hazard</dt>
          <dd className="mt-1 font-medium text-foreground">{HAZARD_LABEL[hazardTier]}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-3">
        {reportReady && canReport ? (
          <>
            <Button
              size="sm"
              variant="secondary"
              isDisabled={reported}
              onPress={() => setReported(true)}
            >
              {reported ? 'Issue noted' : 'Report an issue'}
            </Button>
            {reported ? (
              <p className="text-xs text-muted" role="status">
                Thanks — report stub recorded for {deviceId.slice(0, 8)}.
              </p>
            ) : (
              <p className="text-xs text-muted">Flag wrong hazard, spoof, or unsafe listing.</p>
            )}
          </>
        ) : reportReady ? (
          <p className="text-xs text-muted">You can&apos;t report your own listing.</p>
        ) : (
          <p className="text-xs text-muted">Flag wrong hazard, spoof, or unsafe listing.</p>
        )}
      </div>
    </Panel>
  );
}
