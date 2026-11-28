'use client';

import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { Button } from '@heroui/react';
import { HazardTierSchema } from '@salvagelens/shared';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';

import { DeviceThumbnail } from '@/components/ui/device-thumbnail';
import { HazardChip } from '@/components/ui/hazard-chip';
import { Panel } from '@/components/ui/panel';
import { resolveDeviceImage } from '@/lib/device-images';
import { createClient } from '@/lib/supabase/client';

const PreviewSchema = z.object({
  id: z.string().uuid(),
  brand: z.string(),
  model: z.string(),
  hazard_tier: HazardTierSchema,
  weight_kg: z.coerce.number(),
  value_usd: z.coerce.number(),
  image_url: z.string().nullable().optional(),
  owner_name: z.string(),
  created_at: z.string().nullable().optional(),
});

type PreviewDevice = z.infer<typeof PreviewSchema>;

function deviceTitle(device: PreviewDevice): string {
  return `${device.brand} ${device.model}`.trim();
}

export function LandingCatalogSection({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const [devices, setDevices] = useState<PreviewDevice[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    void supabase
      .rpc('landing_catalog_preview', { p_limit: 6 })
      .then(({ data, error }) => {
        if (!active) {
          return;
        }
        if (error || data == null) {
          setDevices([]);
          setLoading(false);
          return;
        }
        const parsed = z.array(PreviewSchema).safeParse(data);
        setDevices(parsed.success ? parsed.data : []);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const browseHref = signedIn ? '/catalog' : '/login?next=/catalog';

  return (
    <section
      aria-labelledby="landing-catalog-heading"
      className="landing-section anim-landing-section mx-auto w-full max-w-6xl px-4 sm:px-6 md:px-10"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-xl">
          <h2
            id="landing-catalog-heading"
            className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
          >
            Live from the catalog
          </h2>
          <p className="mt-2 text-sm text-muted sm:text-base">
            Recent AVAILABLE listings in Greater Sudbury — lockouts stay in
            personal inventory.
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          className="group w-auto shrink-0 self-start sm:self-auto"
          onPress={() => router.push(browseHref)}
        >
          Browse catalog
          <ArrowRightIcon className="hover-arrow" aria-hidden />
        </Button>
      </div>

      {loading ? (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <li key={index}>
              <Panel className="flex h-full flex-col gap-3 p-4">
                <div className="h-28 w-full rounded-lg bg-surface-secondary" />
                <div className="h-4 w-1/3 rounded bg-surface-secondary" />
                <div className="h-5 w-2/3 rounded bg-surface-secondary" />
                <div className="h-4 w-full rounded bg-surface-secondary" />
              </Panel>
            </li>
          ))}
        </ul>
      ) : devices.length === 0 ? (
        <Panel className="mt-6 p-6">
          <p className="text-sm text-muted">
            No live listings yet. When the community publishes safe devices,
            they show up here.
          </p>
        </Panel>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {devices.map((device, index) => {
            const href = signedIn
              ? `/devices/${device.id}`
              : `/login?next=${encodeURIComponent(`/devices/${device.id}`)}`;
            return (
              <li
                key={device.id}
                className="anim-landing-item"
                style={{ animationDelay: `${index * 60}ms` }}
              >
                <Panel className="flex h-full flex-col gap-3 p-4">
                  <DeviceThumbnail
                    src={resolveDeviceImage(device)}
                    alt={deviceTitle(device)}
                    size="md"
                  />
                  <HazardChip tier={device.hazard_tier} />
                  <h3 className="text-lg font-semibold break-words text-foreground">
                    {deviceTitle(device)}
                  </h3>
                  <p className="text-sm text-muted">
                    Owner: {device.owner_name} · {device.weight_kg.toFixed(1)} kg · $
                    {device.value_usd.toFixed(2)}
                  </p>
                  <div className="mt-auto">
                    <Button size="sm" onPress={() => router.push(href)}>
                      View item
                    </Button>
                  </div>
                </Panel>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
