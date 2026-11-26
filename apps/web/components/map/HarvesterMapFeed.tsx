'use client';

import L from 'leaflet';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import { ClaimButton } from '@/components/claims/ClaimButton';
import { Island } from '@/components/ui/island';
import { normalizeDevice, type DeviceRow } from '@/lib/devices';
import { HAZARD_CLASS, HAZARD_LABEL } from '@/lib/hazard';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/cn';

import 'leaflet/dist/leaflet.css';

const DEFAULT_CENTER: [number, number] = [43.4723, -80.5449];

function makePinIcon(tier: string): L.DivIcon {
  const color =
    tier === 'HIGH_VOLTAGE_LOCKOUT'
      ? '#DC2626'
      : tier === 'BATTERY_CAUTION'
        ? '#D97706'
        : '#16A34A';

  return L.divIcon({
    className: 'anim-pin-pop',
    html: `<span style="display:block;width:14px;height:14px;border-radius:9999px;background:${color};box-shadow:0 0 0 3px rgba(10,10,11,0.85),0 8px 18px rgba(0,0,0,0.45);"></span>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
}

export function HarvesterMapFeed() {
  const searchParams = useSearchParams();
  const highlightId = searchParams.get('device');
  const mapNodeRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(highlightId);

  const selected = useMemo(
    () => devices.find((d) => d.id === selectedId) ?? null,
    [devices, selectedId],
  );

  useEffect(() => {
    if (!mapNodeRef.current || mapRef.current) {
      return;
    }

    const map = L.map(mapNodeRef.current, {
      zoomControl: true,
      attributionControl: true,
    }).setView(DEFAULT_CENTER, 12);

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; CARTO',
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;
    const markers = markersRef.current;

    return () => {
      map.remove();
      mapRef.current = null;
      markers.clear();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    const seen = new Set<string>();
    for (const device of devices) {
      if (!device.latLng) {
        continue;
      }
      seen.add(device.id);
      const existing = markersRef.current.get(device.id);
      if (existing) {
        existing.setLatLng([device.latLng.lat, device.latLng.lng]);
        existing.setIcon(makePinIcon(device.hazard_tier));
        continue;
      }
      const marker = L.marker([device.latLng.lat, device.latLng.lng], {
        icon: makePinIcon(device.hazard_tier),
      }).addTo(map);
      marker.on('click', () => setSelectedId(device.id));
      markersRef.current.set(device.id, marker);
    }

    for (const [id, marker] of markersRef.current.entries()) {
      if (!seen.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    }

    if (highlightId) {
      const target = devices.find((d) => d.id === highlightId);
      if (target?.latLng) {
        map.setView([target.latLng.lat, target.latLng.lng], 14, {
          animate: !window.matchMedia('(prefers-reduced-motion: reduce)')
            .matches,
        });
        setSelectedId(highlightId);
      }
    }
  }, [devices, highlightId]);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    async function load() {
      setError(null);
      const { data, error: queryError } = await supabase
        .from('devices')
        .select(
          'id, brand, model, hazard_tier, status, weight_kg, value_usd, location, created_at',
        )
        .in('status', ['AVAILABLE', 'CLAIMED'])
        .order('created_at', { ascending: false });

      if (cancelled) {
        return;
      }
      if (queryError) {
        setError(queryError.message);
        return;
      }
      setDevices((data ?? []).map((row) => normalizeDevice(row)));
    }

    void load();

    const channel = supabase
      .channel('devices-map')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'devices' },
        () => {
          void load();
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, []);

  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Island className="overflow-hidden p-0">
        <div ref={mapNodeRef} className="h-[52vh] min-h-[320px] w-full lg:h-[70vh]" />
      </Island>

      <div className="space-y-4">
        <Island className="p-5">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Harvester map
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            Live AVAILABLE and CLAIMED devices near you. Pins update over
            Supabase Realtime.
          </p>
        </Island>

        {error ? (
          <Island className="p-4 text-sm text-hazard-lockout">{error}</Island>
        ) : null}

        {selected ? (
          <Island className="space-y-3 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn('tag-pill', HAZARD_CLASS[selected.hazard_tier])}>
                {HAZARD_LABEL[selected.hazard_tier]}
              </span>
              <span className="tag-pill border border-island-border bg-white/5 text-ink-secondary">
                {selected.status}
              </span>
            </div>
            <h2 className="text-lg font-semibold text-ink">
              {selected.brand} {selected.model}
            </h2>
            <p className="text-sm text-ink-muted">
              {Number(selected.weight_kg).toFixed(1)} kg · $
              {Number(selected.value_usd).toFixed(2)} salvage estimate
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/devices/${selected.id}`}
                className="inline-flex h-11 items-center rounded-xl border border-island-border bg-white/5 px-4 text-sm font-medium text-ink hover:bg-white/10"
              >
                Open detail
              </Link>
              {selected.status === 'AVAILABLE' &&
              selected.hazard_tier !== 'HIGH_VOLTAGE_LOCKOUT' ? (
                <ClaimButton deviceId={selected.id} />
              ) : null}
            </div>
          </Island>
        ) : null}

        <Island className="max-h-[40vh] overflow-y-auto p-0">
          <ul className="divide-y divide-island-border/80">
            {devices.map((device) => (
              <li key={device.id}>
                <button
                  type="button"
                  className={cn(
                    'flex w-full flex-col items-start gap-1 px-4 py-3 text-left transition-colors hover:bg-white/5',
                    selectedId === device.id && 'bg-accent-soft/40',
                  )}
                  onClick={() => setSelectedId(device.id)}
                >
                  <span className="text-sm font-medium text-ink">
                    {device.brand} {device.model}
                  </span>
                  <span className="text-xs text-ink-muted">
                    {device.status} · {HAZARD_LABEL[device.hazard_tier]}
                  </span>
                </button>
              </li>
            ))}
            {devices.length === 0 && !error ? (
              <li className="px-4 py-6 text-sm text-ink-muted">
                No devices on the map yet.
              </li>
            ) : null}
          </ul>
        </Island>
      </div>
    </div>
  );
}
