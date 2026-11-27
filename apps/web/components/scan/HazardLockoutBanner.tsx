'use client';

import { Button, Chip } from '@heroui/react';
import { useRouter } from 'next/navigation';

type HazardLockoutBannerProps = {
  brand: string;
  model: string;
  onAcknowledge?: () => void;
};

export function HazardLockoutBanner({
  brand,
  model,
  onAcknowledge,
}: HazardLockoutBannerProps) {
  const router = useRouter();

  return (
    <div
      className="anim-lockout fixed inset-0 z-[60] flex flex-col items-center justify-center bg-background/95 p-6 text-center"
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
        className="max-w-lg text-3xl font-semibold tracking-tight text-foreground md:text-4xl"
      >
        Do not open this chassis
      </h2>
      <p id="lockout-body" className="mt-4 max-w-md text-muted">
        {brand} {model} contains hazardous energy that SalvageLens will not
        expose as DIY teardown. Route it to a certified e-waste depot.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Button size="lg" onPress={() => router.push('/depots')}>
          Find certified depots
        </Button>
        {onAcknowledge ? (
          <Button variant="secondary" size="lg" onPress={onAcknowledge}>
            Acknowledge
          </Button>
        ) : null}
      </div>
    </div>
  );
}
