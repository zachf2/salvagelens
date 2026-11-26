'use client';

import type { DeviceScan, HazardTier } from '@salvagelens/shared';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Island } from '@/components/ui/island';
import { HAZARD_CLASS, HAZARD_LABEL } from '@/lib/hazard';
import { cn } from '@/lib/cn';

type TeardownSafetyGateProps = {
  scan: DeviceScan;
};

function trustedTier(scan: DeviceScan): HazardTier {
  // Never trust client-only mutation: lockout always wins if server said so.
  return scan.hazard_tier;
}

export function TeardownSafetyGate({ scan }: TeardownSafetyGateProps) {
  const tier = trustedTier(scan);
  const [batteryAck, setBatteryAck] = useState(false);

  if (tier === 'HIGH_VOLTAGE_LOCKOUT') {
    return (
      <Island className="p-5">
        <span className={cn('tag-pill', HAZARD_CLASS[tier])}>
          {HAZARD_LABEL[tier]}
        </span>
        <p className="mt-3 text-sm text-ink-secondary">
          Teardown steps are withheld for this device. Use depot routing instead.
        </p>
      </Island>
    );
  }

  if (tier === 'BATTERY_CAUTION') {
    return (
      <Island className="p-5 space-y-4">
        <span className={cn('tag-pill', HAZARD_CLASS[tier])}>
          {HAZARD_LABEL[tier]}
        </span>
        <p className="text-sm text-ink-secondary">
          Battery hazards require an explicit acknowledgment before steps are
          shown.
        </p>
        <label className="flex items-start gap-3 text-sm text-ink">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 rounded border-island-border bg-transparent accent-accent"
            checked={batteryAck}
            onChange={(event) => setBatteryAck(event.target.checked)}
          />
          <span>
            I understand swollen or damaged cells can ignite and I will follow
            battery-safe handling.
          </span>
        </label>
        {batteryAck ? (
          <ol className="list-decimal space-y-2 pl-5 text-sm text-ink-secondary">
            {scan.teardown_steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        ) : (
          <Button disabled variant="secondary">
            Confirm caution to reveal steps
          </Button>
        )}
      </Island>
    );
  }

  return (
    <Island className="p-5 space-y-4">
      <span className={cn('tag-pill', HAZARD_CLASS[tier])}>
        {HAZARD_LABEL[tier]}
      </span>
      {scan.teardown_steps.length === 0 ? (
        <p className="text-sm text-ink-muted">No teardown steps returned.</p>
      ) : (
        <ol className="list-decimal space-y-2 pl-5 text-sm text-ink-secondary">
          {scan.teardown_steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
      {scan.ifixit_guide_url ? (
        <a
          href={scan.ifixit_guide_url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex text-sm font-medium text-accent-hover underline-offset-4 hover:underline"
        >
          Open iFixit guide
        </a>
      ) : null}
    </Island>
  );
}
