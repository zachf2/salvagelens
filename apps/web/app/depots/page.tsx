'use client';

import { Chip } from '@heroui/react';
import { useEffect, useState } from 'react';

import { Panel } from '@/components/ui/panel';
import { normalizeDepot, type DepotRow } from '@/lib/devices';
import { createClient } from '@/lib/supabase/client';

export default function DepotsPage() {
  const [depots, setDepots] = useState<DepotRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const supabase = createClient();
        const { data, error: queryError } = await supabase
          .from('ewaste_depots')
          .select('id, name, address, certified, location')
          .order('name');

        if (cancelled) {
          return;
        }
        if (queryError) {
          setError(queryError.message);
          return;
        }
        setDepots((data ?? []).map((row) => normalizeDepot(row)));
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load depots');
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">
          Certified depots
        </h1>
        <p className="mt-2 max-w-xl text-sm text-muted">
          Lockout devices should go to certified e-waste drop-off — not DIY
          teardown.
        </p>
      </div>

      {error ? (
        <Panel className="p-5 text-sm text-danger">{error}</Panel>
      ) : (
        <ul className="space-y-3">
          {depots.map((depot) => (
            <li key={depot.id}>
              <Panel className="p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-foreground">
                    {depot.name}
                  </h2>
                  {depot.certified ? (
                    <Chip color="success" variant="soft" size="sm">
                      Certified
                    </Chip>
                  ) : (
                    <Chip size="sm" variant="secondary">
                      Unverified
                    </Chip>
                  )}
                </div>
                <p className="mt-2 text-sm text-muted">{depot.address}</p>
                {depot.latLng ? (
                  <a
                    className="mt-3 inline-flex text-sm font-medium text-accent underline-offset-4 hover:underline"
                    href={`https://www.openstreetmap.org/?mlat=${depot.latLng.lat}&mlon=${depot.latLng.lng}#map=16/${depot.latLng.lat}/${depot.latLng.lng}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open in map
                  </a>
                ) : null}
              </Panel>
            </li>
          ))}
          {depots.length === 0 && !error ? (
            <Panel className="p-5 text-sm text-muted">
              No depots loaded. Sign in if RLS requires authentication.
            </Panel>
          ) : null}
        </ul>
      )}
    </section>
  );
}
