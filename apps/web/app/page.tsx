'use client';

import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { Button } from '@heroui/react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { AppFooter } from '@/components/layout/app-footer';
import { createClient } from '@/lib/supabase/client';

function RecycleMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M7 19H4.815a1.83 1.83 0 0 1-1.57-.881 1.785 1.785 0 0 1-.004-1.784L7.196 9.5" />
      <path d="M11 19h8.203a1.83 1.83 0 0 0 1.556-.89 1.784 1.784 0 0 0 0-1.775l-1.226-2.12" />
      <path d="m14 16-3 3 3 3" />
      <path d="M8.293 13.596 7.196 9.5 3.1 10.598" />
      <path d="m9.344 5.811 1.093-1.892A1.83 1.83 0 0 1 11.985 3a1.784 1.784 0 0 1 1.546.888l3.943 6.843" />
      <path d="m13.378 9.633 4.096 1.098 1.097-4.096" />
    </svg>
  );
}

function CtaButton({
  label,
  size,
  onPress,
}: {
  label: string;
  size: 'sm' | 'lg';
  onPress: () => void;
}) {
  return (
    <span className="group inline-flex">
      <Button size={size} className="w-auto" onPress={onPress}>
        {label}
        <ArrowRightIcon className="hover-arrow" aria-hidden />
      </Button>
    </span>
  );
}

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

function TotalsRow() {
  const [totals, setTotals] = useState<CommunityTotals | null>(null);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    void supabase.rpc('community_totals').then(({ data, error }) => {
      if (!active || error || data == null) {
        return;
      }
      const row = Array.isArray(data) ? data[0] : data;
      if (!row || typeof row !== 'object') {
        return;
      }
      const record = row as Record<string, unknown>;
      setTotals({
        devices: Number(record.devices),
        kg: Number(record.kg_diverted),
        usd: Number(record.value_saved_usd),
      });
    });

    return () => {
      active = false;
    };
  }, []);

  const items = [
    {
      label: 'Devices scanned',
      value: totals ? totals.devices.toLocaleString() : '—',
    },
    {
      label: 'Diverted',
      value: totals ? `${totals.kg.toFixed(1)} kg` : '—',
    },
    {
      label: 'Value saved',
      value: totals ? formatUsd(totals.usd) : '—',
    },
  ];

  return (
    <section
      aria-label="Community totals"
      className="mx-auto w-full max-w-3xl px-4 pb-12 sm:px-6"
    >
      <dl className="grid grid-cols-3 gap-2 px-4 py-8 text-center sm:gap-6 sm:px-8 sm:py-10">
        {items.map((item) => (
          <div key={item.label} className="min-w-0">
            <dt className="text-xs text-muted sm:text-sm">{item.label}</dt>
            <dd className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-foreground sm:text-5xl">
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function HomePage(): ReactNode {
  const router = useRouter();
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (active) {
        setSignedIn(Boolean(data.session));
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        setSignedIn(Boolean(session));
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const label = signedIn ? 'Go to Dashboard' : null;
  const destination = signedIn ? '/catalog' : '/login';

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 md:px-10 md:py-4">
        <p className="font-display text-lg font-semibold tracking-tight text-foreground">
          SalvageLens
        </p>
        <CtaButton
          size="sm"
          label={label ?? 'Sign in'}
          onPress={() => router.push(destination)}
        />
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center gap-8 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between md:gap-16 md:px-10 md:py-10">
        <div className="w-full max-w-xl">
          <p className="text-base font-semibold text-accent md:text-lg">
            Parts worth pulling from discarded electronics.
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-balance text-foreground sm:text-4xl md:text-5xl">
            See salvage before the landfill.
          </h1>
          <p className="mt-4 max-w-md text-base text-muted md:text-lg">
            Scan discarded devices across Greater Sudbury, surface safe teardown
            paths, and match parts to nearby builders.
          </p>
          <div className="mt-8">
            <CtaButton
              size="lg"
              label={label ?? 'Join now'}
              onPress={() => router.push(destination)}
            />
          </div>
        </div>

        <RecycleMark className="h-36 w-36 shrink-0 text-accent min-[420px]:h-48 min-[420px]:w-48 sm:h-64 sm:w-64 md:h-[22rem] md:w-[22rem]" />
      </main>
      <TotalsRow />
      <AppFooter />
    </div>
  );
}
