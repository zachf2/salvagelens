'use client';

import { Button, Chip } from '@heroui/react';
import { useRouter } from 'next/navigation';

type HazardLockoutBannerProps = {
  brand: string;
  model: string;
  deviceId?: string;
  onAcknowledge?: () => void;
};

function depotHref(deviceId?: string): string {
  const params = new URLSearchParams({ from: 'lockout' });
  if (deviceId) {
    params.set('device', deviceId);
  }
  return `/depots?${params.toString()}`;
}

export function HazardLockoutBanner({
  brand,
  model,
  deviceId,
  onAcknowledge,
}: HazardLockoutBannerProps) {
  const router = useRouter();

  return (
    <div
      className="anim-lockout fixed inset-0 z-[60] flex flex-col items-center justify-center bg-background/95 px-4 py-6 text-center pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="lockout-title"
      aria-describedby="lockout-body"
    >
      <Chip color="danger" variant="soft" className="mb-4">
        High-voltage lockout
      </Chip>
      <h2
        id="lockout-title"
        className="max-w-lg text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl md:text-4xl"
      >
        Do not open this chassis
      </h2>
      <p id="lockout-body" className="mt-4 max-w-md text-muted">
        {brand} {model} contains hazardous energy that SalvageLens will not
        expose as DIY teardown. Route it to a certified e-waste depot.
      </p>
      <div className="mt-8 flex w-full max-w-sm flex-col items-stretch gap-3 sm:max-w-none sm:flex-row sm:flex-wrap sm:items-center sm:justify-center">
        <Button
          size="lg"
          className="min-h-12 w-full sm:w-auto"
          onPress={() => router.push(depotHref(deviceId))}
        >
          Find certified depots
        </Button>
        {onAcknowledge ? (
          <Button
            variant="secondary"
            size="lg"
            className="min-h-12 w-full sm:w-auto"
            onPress={onAcknowledge}
          >
            Acknowledge
          </Button>
        ) : null}
      </div>
    </div>
  );
}
