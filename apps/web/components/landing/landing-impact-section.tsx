'use client';

import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { Button } from '@heroui/react';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { createClient } from '@/lib/supabase/client';

type CommunityTotals = {
  devices: number;
  kg: number;
  usd: number;
};

function formatUsd(value: number): string {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

export function LandingImpactSection({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const [totals, setTotals] = useState<CommunityTotals | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    void supabase.rpc('community_totals').then(({ data, error }) => {
      if (!active) {
        return;
      }
      if (error || data == null) {
        setTotals(null);
        setLoading(false);
        return;
      }
      const row = Array.isArray(data) ? data[0] : data;
      if (!row || typeof row !== 'object') {
        setTotals(null);
        setLoading(false);
        return;
      }
      const record = row as Record<string, unknown>;
      setTotals({
        devices: Number(record.devices) || 0,
        kg: Number(record.kg_diverted) || 0,
        usd: Number(record.value_saved_usd) || 0,
      });
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  const impactHref = signedIn ? '/impact' : '/login?next=/impact';

  const items = [
    {
      label: 'Devices scanned',
      value: loading ? '—' : totals ? totals.devices.toLocaleString() : '—',
    },
    {
      label: 'Diverted',
      value: loading ? '—' : totals ? `${totals.kg.toFixed(1)} kg` : '—',
    },
    {
      label: 'Value saved',
      value: loading ? '—' : totals ? formatUsd(totals.usd) : '—',
    },
  ];

  return (
    <section
      aria-labelledby="landing-impact-heading"
      className="landing-section anim-landing-section mx-auto w-full max-w-6xl px-4 sm:px-6 md:px-10"
      style={{ animationDelay: '160ms' }}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-xl">
          <h2
            id="landing-impact-heading"
            className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
          >
            Community impact
          </h2>
          <p className="mt-2 text-sm text-muted sm:text-base">
            Live totals across Greater Sudbury — scans, kilograms diverted, and
            value recovered.
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          className="group w-auto shrink-0 self-start sm:self-auto"
          onPress={() => router.push(impactHref)}
        >
          See impact
          <ArrowRightIcon className="hover-arrow" aria-hidden />
        </Button>
      </div>

      <dl className="mt-6 grid grid-cols-1 gap-6 border-y border-border px-2 py-8 text-center min-[400px]:grid-cols-3 min-[400px]:gap-2 sm:gap-6 sm:px-4 sm:py-10">
        {items.map((item) => (
          <div key={item.label} className="min-w-0">
            <dt className="text-xs text-muted sm:text-sm">{item.label}</dt>
            <dd className="mt-2 text-3xl font-semibold tabular-nums tracking-tight break-words text-foreground min-[400px]:text-xl sm:text-4xl md:text-5xl">
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
