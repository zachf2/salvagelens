'use client';

import Link from 'next/link';

import { Button } from '@/components/ui/button';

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
  return (
    <div
      className="anim-lockout fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[#0A0A0B]/95 p-6 text-center backdrop-blur-md"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="lockout-title"
      aria-describedby="lockout-body"
    >
      <p className="tag-pill hazard-lockout mb-4">High-voltage lockout</p>
      <h2
        id="lockout-title"
        className="max-w-lg text-3xl font-semibold tracking-tight text-ink md:text-4xl"
      >
        Do not open this chassis
      </h2>
      <p id="lockout-body" className="mt-4 max-w-md text-ink-secondary">
        {brand} {model} contains hazardous energy that SalvageLens will not
        expose as DIY teardown. Route it to a certified e-waste depot.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link href="/depots">
          <Button size="lg">Find certified depots</Button>
        </Link>
        {onAcknowledge ? (
          <Button variant="secondary" size="lg" onClick={onAcknowledge}>
            Acknowledge
          </Button>
        ) : null}
      </div>
    </div>
  );
}
