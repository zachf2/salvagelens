'use client';

import { useEffect, useState } from 'react';

import { Island } from '@/components/ui/island';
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
        <h1 className="text-3xl font-semibold tracking-tight text-ink">
          Certified depots
        </h1>
        <p className="mt-2 max-w-xl text-sm text-ink-muted">
          Lockout devices should go to certified e-waste drop-off — not DIY
          teardown.
        </p>
      </div>

      {error ? (
        <Island className="p-5 text-sm text-hazard-lockout">{error}</Island>
      ) : (
        <ul className="space-y-3">
          {depots.map((depot) => (
            <li key={depot.id}>
              <Island className="p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-ink">{depot.name}</h2>
                  {depot.certified ? (
                    <span className="tag-pill hazard-safe">Certified</span>
                  ) : (
                    <span className="tag-pill border border-island-border bg-white/5 text-ink-muted">
                      Unverified
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm text-ink-secondary">{depot.address}</p>
                {depot.latLng ? (
                  <a
                    className="mt-3 inline-flex text-sm font-medium text-accent-hover underline-offset-4 hover:underline"
                    href={`https://www.openstreetmap.org/?mlat=${depot.latLng.lat}&mlon=${depot.latLng.lng}#map=16/${depot.latLng.lat}/${depot.latLng.lng}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open in map
                  </a>
                ) : null}
              </Island>
            </li>
          ))}
          {depots.length === 0 && !error ? (
            <Island className="p-5 text-sm text-ink-muted">
              No depots loaded. Sign in if RLS requires authentication.
            </Island>
          ) : null}
        </ul>
      )}
    </section>
  );
}
