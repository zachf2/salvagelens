'use client';

import { Button, Checkbox } from '@heroui/react';
import type { DeviceScan, HazardTier } from '@salvagelens/shared';
import { useState } from 'react';

import { HazardChip } from '@/components/ui/hazard-chip';
import { Panel } from '@/components/ui/panel';

type TeardownSafetyGateProps = {
  scan: DeviceScan;
};

function StepCards({ steps }: { steps: string[] }) {
  if (steps.length === 0) {
    return <p className="text-sm text-muted">No teardown steps returned.</p>;
  }

  return (
    <ol className="space-y-3">
      {steps.map((step, index) => (
        <li key={`${index}-${step}`}>
          <Panel className="flex items-center gap-4 p-4 sm:gap-6 sm:p-6">
            <span
              className="w-14 shrink-0 text-4xl font-semibold tabular-nums leading-none tracking-tight text-accent sm:w-16 sm:text-5xl"
              aria-hidden
            >
              {String(index + 1).padStart(2, '0')}
            </span>
            <p className="min-w-0 text-base text-foreground sm:text-lg">{step}</p>
          </Panel>
        </li>
      ))}
    </ol>
  );
}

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
      <div className="space-y-4">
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
          {batteryAck ? null : (
            <Button isDisabled variant="secondary">
              Confirm caution to reveal steps
            </Button>
          )}
        </Panel>
        {batteryAck ? <StepCards steps={scan.teardown_steps} /> : null}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <HazardChip tier={tier} />
      <StepCards steps={scan.teardown_steps} />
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
    </div>
  );
}
