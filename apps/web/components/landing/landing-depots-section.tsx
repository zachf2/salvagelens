'use client';

import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { Button } from '@heroui/react';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';

import { Panel } from '@/components/ui/panel';
import { createClient } from '@/lib/supabase/client';

const DepotPreviewSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  address: z.string(),
});

type DepotPreview = z.infer<typeof DepotPreviewSchema>;

export function LandingDepotsSection({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const [depots, setDepots] = useState<DepotPreview[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    void supabase.rpc('landing_depots').then(({ data, error }) => {
      if (!active) {
        return;
      }
      if (error || data == null) {
        setDepots([]);
        setLoading(false);
        return;
      }
      const parsed = z.array(DepotPreviewSchema).safeParse(data);
      setDepots(parsed.success ? parsed.data : []);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  const depotsHref = signedIn ? '/depots' : '/login?next=/depots';

  return (
    <section
      aria-labelledby="landing-depots-heading"
      className="landing-section anim-landing-section mx-auto w-full max-w-6xl px-4 sm:px-6 md:px-10"
      style={{ animationDelay: '80ms' }}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-xl">
          <h2
            id="landing-depots-heading"
            className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
          >
            Certified Sudbury depots
          </h2>
          <p className="mt-2 text-sm text-muted sm:text-base">
            Real Greater Sudbury disposal centers for lockout routing and safe
            drop-off.
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          className="group w-auto shrink-0 self-start sm:self-auto"
          onPress={() => router.push(depotsHref)}
        >
          Open depots
          <ArrowRightIcon className="hover-arrow" aria-hidden />
        </Button>
      </div>

      {loading ? (
        <ul className="mt-6 divide-y divide-border border-y border-border">
          {Array.from({ length: 4 }).map((_, index) => (
            <li key={index} className="flex flex-col gap-2 py-4 sm:flex-row sm:justify-between">
              <div className="h-5 w-2/3 max-w-sm rounded bg-surface-secondary" />
              <div className="h-4 w-1/2 max-w-xs rounded bg-surface-secondary" />
            </li>
          ))}
        </ul>
      ) : depots.length === 0 ? (
        <Panel className="mt-6 p-6">
          <p className="text-sm text-muted">
            Depot directory is empty right now. Seeded Sudbury sites appear here
            once they are loaded.
          </p>
        </Panel>
      ) : (
        <ul className="mt-6 divide-y divide-border border-y border-border">
          {depots.map((depot, index) => (
            <li
              key={depot.id}
              className="anim-landing-item flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
              style={{ animationDelay: `${100 + index * 40}ms` }}
            >
              <p className="font-medium text-foreground">{depot.name}</p>
              <p className="text-sm text-muted sm:text-right">{depot.address}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
