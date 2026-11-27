'use client';

import { Button, Checkbox } from '@heroui/react';
import type { DeviceScan, HazardTier } from '@salvagelens/shared';
import { useState } from 'react';

import { HazardChip } from '@/components/ui/hazard-chip';
import { Panel } from '@/components/ui/panel';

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
      <Panel className="space-y-3 p-5">
        <HazardChip tier={tier} />
        <p className="text-sm text-muted">
          Teardown steps are withheld for this device. Use depot routing instead.
        </p>
      </Panel>
    );
  }

  if (tier === 'BATTERY_CAUTION') {
    return (
      <Panel className="space-y-4 p-5">
        <HazardChip tier={tier} />
        <p className="text-sm text-muted">
          Battery hazards require an explicit acknowledgment before steps are
          shown.
        </p>
        <Checkbox
          isSelected={batteryAck}
          onChange={setBatteryAck}
          name="battery-ack"
        >
          <Checkbox.Content>
            <Checkbox.Control>
              <Checkbox.Indicator />
            </Checkbox.Control>
            I understand swollen or damaged cells can ignite and I will follow
            battery-safe handling.
          </Checkbox.Content>
        </Checkbox>
        {batteryAck ? (
          <ol className="list-decimal space-y-2 pl-5 text-sm text-muted">
            {scan.teardown_steps.map((step: string) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        ) : (
          <Button isDisabled variant="secondary">
            Confirm caution to reveal steps
          </Button>
        )}
      </Panel>
    );
  }

  return (
    <Panel className="space-y-4 p-5">
      <HazardChip tier={tier} />
      {scan.teardown_steps.length === 0 ? (
        <p className="text-sm text-muted">No teardown steps returned.</p>
      ) : (
        <ol className="list-decimal space-y-2 pl-5 text-sm text-muted">
          {scan.teardown_steps.map((step: string) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
      {scan.ifixit_guide_url ? (
        <a
          href={scan.ifixit_guide_url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex text-sm font-medium text-accent underline-offset-4 hover:underline"
        >
          Open iFixit guide
        </a>
      ) : null}
    </Panel>
  );
}
