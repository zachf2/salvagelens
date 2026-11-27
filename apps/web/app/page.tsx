'use client';

import { Button } from '@heroui/react';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';

export default function HomePage(): ReactNode {
  const router = useRouter();

  return (
    <section className="overflow-hidden rounded-app border border-border bg-surface">
      <div className="grid min-h-[calc(100dvh-8rem)] md:min-h-[calc(100dvh-7rem)] md:grid-cols-2">
        <div className="flex flex-col justify-center px-6 py-12 md:px-10 md:py-16">
          <p className="text-base font-semibold tracking-[0.04em] text-accent md:text-lg">
            SalvageLens
          </p>
          <h1 className="mt-3 max-w-xl text-4xl font-semibold tracking-tight text-foreground md:text-5xl">
            See salvage before the landfill.
          </h1>
          <p className="mt-4 max-w-md text-base text-muted md:text-lg">
            Scan discarded devices, surface safe teardown paths, and match parts
            to nearby builders.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" onPress={() => router.push('/scan')}>
              Scan device
            </Button>
            <Button
              size="lg"
              variant="secondary"
              onPress={() => router.push('/map')}
            >
              Open map
            </Button>
          </div>
        </div>

        <div
          aria-hidden
          className="relative min-h-[220px] border-t border-border bg-surface-secondary md:min-h-0 md:border-l md:border-t-0"
        >
          {/* Solid-color workshop diagram — no gradients */}
          <svg
            className="absolute inset-0 h-full w-full"
            viewBox="0 0 640 480"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            preserveAspectRatio="xMidYMid slice"
          >
            <rect width="640" height="480" fill="#F4F4F5" />
            <rect
              x="72"
              y="260"
              width="200"
              height="120"
              rx="8"
              stroke="#5B21B6"
              strokeWidth="2"
            />
            <rect
              x="100"
              y="288"
              width="64"
              height="48"
              rx="4"
              stroke="#5B21B6"
              strokeWidth="1.5"
            />
            <circle cx="248" cy="320" r="22" stroke="#5B21B6" strokeWidth="1.5" />
            <rect
              x="320"
              y="280"
              width="180"
              height="72"
              rx="6"
              stroke="#71717A"
              strokeWidth="1.5"
            />
            <path
              d="M360 300h28v28H360zM408 300h28v28H408zM456 300h28v28H456z"
              stroke="#71717A"
              strokeWidth="1.5"
            />
            <path
              d="M520 220l60-28 60 28v88l-60 28-60-28z"
              stroke="#5B21B6"
              strokeWidth="2"
            />
            <circle cx="140" cy="140" r="3" fill="#5B21B6" />
            <circle cx="500" cy="120" r="2.5" fill="#71717A" />
            <circle cx="560" cy="360" r="2.5" fill="#71717A" />
          </svg>
        </div>
      </div>
    </section>
  );
}
