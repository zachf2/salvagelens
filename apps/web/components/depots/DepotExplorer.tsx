'use client';

import { Button } from '@heroui/react';
import L from 'leaflet';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import { normalizeDepot, type DepotRow } from '@/lib/devices';
import type { LatLng } from '@/lib/geo';
import { cn } from '@/lib/cn';
import { createClient } from '@/lib/supabase/client';
import { notifyDepotRouted } from '@/lib/toasts';

import 'leaflet/dist/leaflet.css';

const DEFAULT_CENTER: [number, number] = [46.4917, -80.9930];

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function distanceKm(from: LatLng, to: LatLng): number {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistance(km: number): string {
  if (km < 1) {
    return `${Math.max(1, Math.round(km * 1000))} m`;
  }
  return `${km.toFixed(1)} km`;
}

function directionsHref(lat: number, lng: number): string {
  const apple =
    typeof navigator !== 'undefined' &&
    /iPhone|iPad|Macintosh/i.test(navigator.userAgent) &&
    !/Android/i.test(navigator.userAgent);
  if (apple) {
    return `https://maps.apple.com/?daddr=${lat},${lng}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

function popupHtml(depot: DepotRow): string {
  return `<strong style="display:block;margin-bottom:4px;font-size:14px;">${escapeHtml(depot.name)}</strong><span style="color:var(--muted);font-size:12px;line-height:1.4;">${escapeHtml(depot.address)}</span>`;
}

function makeDepotIcon(selected: boolean): L.DivIcon {
  const stroke = selected ? 'var(--foreground)' : '#fff';
  const strokeWidth = selected ? 2.4 : 1.5;
  return L.divIcon({
    className: selected ? 'depot-pin depot-pin-selected' : 'depot-pin',
    html: `<span class="anim-pin-pop" style="display:block;width:28px;height:36px;filter:drop-shadow(0 2px 4px rgba(0,0,0,0.28));"><svg viewBox="0 0 28 36" width="28" height="36" aria-hidden="true"><path fill="var(--accent)" stroke="${stroke}" stroke-width="${strokeWidth}" d="M14 1.5C7.1 1.5 1.8 6.7 1.8 13.4c0 8.8 10.4 19.4 11.4 20.4.4.4 1.1.4 1.6 0 1-1 11.4-11.6 11.4-20.4C26.2 6.7 20.9 1.5 14 1.5z"/><circle cx="14" cy="13.2" r="4.2" fill="#fff"/></svg></span>`,
    iconSize: [28, 36],
    iconAnchor: [14, 34],
    popupAnchor: [0, -30],
  });
}

export function DepotExplorer() {
  const searchParams = useSearchParams();
  const fromLockout = searchParams.get('from') === 'lockout';
  const deviceId = searchParams.get('device');
  const mapNodeRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const rowRefs = useRef<Map<string, HTMLLIElement>>(new Map());
  const sourceRef = useRef<'list' | 'pin' | 'none'>('none');
  const fittedRef = useRef(false);
  const onPinSelectRef = useRef<(id: string) => void>(() => undefined);

  const [depots, setDepots] = useState<DepotRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [tilesFailed, setTilesFailed] = useState(false);
  const [origin, setOrigin] = useState<LatLng | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deviceLabel, setDeviceLabel] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const [routed, setRouted] = useState(false);

  onPinSelectRef.current = (id: string) => {
    sourceRef.current = 'pin';
    setSelectedId(id);
  };

  useEffect(() => {
    function sync() {
      setOnline(navigator.onLine);
    }
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const supabase = createClient();
        const { data, error: queryError } = await supabase
          .from('ewaste_depots')
          .select('id, name, address, certified, location')
          .eq('certified', true)
          .order('name');

        if (cancelled) {
          return;
        }
        if (queryError) {
          setError(queryError.message);
          setLoaded(true);
          return;
        }
        setDepots((data ?? []).map((row) => normalizeDepot(row)));
        setLoaded(true);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load depots');
          setLoaded(true);
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!fromLockout || !deviceId) {
      return;
    }
    let cancelled = false;
    async function loadDeviceAndRoute() {
      const supabase = createClient();
      const { data } = await supabase
        .from('devices')
        .select('brand, model, donor_id, status')
        .eq('id', deviceId)
        .maybeSingle();
      if (cancelled) {
        return;
      }
      if (data?.brand && data?.model) {
        setDeviceLabel(`${data.brand} ${data.model}`);
      }
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user.id;
      if (
        uid &&
        data?.donor_id === uid &&
        data.status !== 'DROPOFF_ROUTED' &&
        data.status !== 'HANDED_OFF'
      ) {
        const { error: rpcError } = await supabase.rpc('route_device_to_depot', {
          p_device_id: deviceId,
        });
        if (!cancelled && !rpcError) {
          setRouted(true);
          notifyDepotRouted();
        }
      } else if (data?.status === 'DROPOFF_ROUTED') {
        setRouted(true);
      }
    }
    void loadDeviceAndRoute();
    return () => {
      cancelled = true;
    };
  }, [deviceId, fromLockout]);

  useEffect(() => {
    if (!navigator.geolocation) {
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setOrigin({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      },
      () => {
        setOrigin(null);
      },
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 8_000 },
    );
  }, []);

  useEffect(() => {
    const node = mapNodeRef.current;
    if (!node || mapRef.current) {
      return;
    }

    let cancelled = false;
    let attempts = 0;
    let observer: ResizeObserver | null = null;
    let map: L.Map | null = null;

    function start() {
      if (cancelled || mapRef.current || !mapNodeRef.current) {
        return;
      }
      const container = mapNodeRef.current;
      if ((container.clientWidth < 40 || container.clientHeight < 40) && attempts < 30) {
        attempts += 1;
        requestAnimationFrame(start);
        return;
      }

      map = L.map(container, {
        zoomControl: true,
        attributionControl: true,
      }).setView(DEFAULT_CENTER, 12);

      const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);
      tiles.on('tileerror', () => setTilesFailed(true));
      tiles.on('tileload', () => setTilesFailed(false));

      mapRef.current = map;
      setMapReady(true);
      observer = new ResizeObserver(() => {
        map?.invalidateSize();
      });
      observer.observe(container);
    }

    start();
    const markers = markersRef.current;

    return () => {
      cancelled = true;
      observer?.disconnect();
      map?.remove();
      mapRef.current = null;
      markers.clear();
      setMapReady(false);
    };
  }, []);

  const listed = useMemo(() => {
    if (!origin) {
      return depots;
    }
    return [...depots].sort((a, b) => {
      const left = a.latLng ? distanceKm(origin, a.latLng) : Number.POSITIVE_INFINITY;
      const right = b.latLng ? distanceKm(origin, b.latLng) : Number.POSITIVE_INFINITY;
      return left - right;
    });
  }, [depots, origin]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) {
      return;
    }

    const seen = new Set<string>();
    for (const depot of depots) {
      if (!depot.latLng) {
        continue;
      }
      seen.add(depot.id);
      const icon = makeDepotIcon(depot.id === selectedId);
      const existing = markersRef.current.get(depot.id);
      if (existing) {
        existing.setLatLng([depot.latLng.lat, depot.latLng.lng]);
        existing.setIcon(icon);
        existing.setPopupContent(popupHtml(depot));
        continue;
      }
      const marker = L.marker([depot.latLng.lat, depot.latLng.lng], { icon })
        .addTo(map)
        .bindPopup(popupHtml(depot));
      marker.on('click', () => {
        onPinSelectRef.current(depot.id);
      });
      markersRef.current.set(depot.id, marker);
    }

    for (const [id, marker] of markersRef.current.entries()) {
      if (!seen.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    }

    map.invalidateSize();

    const source = sourceRef.current;
    sourceRef.current = 'none';
    const selected = selectedId ? markersRef.current.get(selectedId) : undefined;
    const selectedDepot = depots.find((depot) => depot.id === selectedId);

    if (selected && selectedDepot?.latLng && (source === 'list' || source === 'pin')) {
      if (source === 'list') {
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduceMotion) {
          map.panTo([selectedDepot.latLng.lat, selectedDepot.latLng.lng]);
        } else {
          map.flyTo([selectedDepot.latLng.lat, selectedDepot.latLng.lng], 15, {
            duration: 0.7,
          });
        }
      }
      selected.openPopup();
      rowRefs.current.get(selectedDepot.id)?.scrollIntoView({ block: 'nearest' });
      fittedRef.current = true;
      return;
    }

    if (!fittedRef.current) {
      const points = depots.flatMap((depot) =>
        depot.latLng ? ([[depot.latLng.lat, depot.latLng.lng]] as L.LatLngTuple[]) : [],
      );
      if (points.length > 0) {
        map.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: 14 });
        fittedRef.current = true;
      }
    }
  }, [depots, mapReady, selectedId]);

  function selectFromList(id: string) {
    sourceRef.current = 'list';
    setSelectedId(id);
  }

  const selected = listed.find((depot) => depot.id === selectedId) ?? null;
  const lockoutCopy = deviceLabel
    ? `Teardown is blocked for ${deviceLabel}. Take it to a certified depot.`
    : 'Teardown is blocked. Take this device to a certified depot.';

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <header className="shrink-0 space-y-1 border-b border-border px-4 py-3">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Certified depots
        </h1>
        {fromLockout ? (
          <p className="text-sm text-danger" role="status">
            {lockoutCopy}
            {routed ? ' Marked as depot-routed in your inventory.' : ''}
          </p>
        ) : (
          <p className="text-sm text-muted">
            Drop-off for devices that should not be opened.
          </p>
        )}
        {!online ? (
          <p className="text-sm text-warning" role="status">
            You appear offline. Depot list may be stale until you reconnect.
          </p>
        ) : null}
        {tilesFailed ? (
          <p className="text-sm text-warning" role="status">
            Map tiles could not load. The depot list is still available.
          </p>
        ) : null}
      </header>

      <div className="depot-stage relative flex min-h-0 flex-1 flex-col md:block">
        <div className="relative min-h-[40dvh] flex-1 md:absolute md:inset-0 md:right-80 md:min-h-0">
          <div ref={mapNodeRef} className="depot-map h-full w-full touch-manipulation" />
        </div>
        <aside className="max-h-[min(46%,22rem)] shrink-0 overflow-y-auto overscroll-contain border-t border-border bg-surface pb-[env(safe-area-inset-bottom,0px)] md:absolute md:inset-y-0 md:right-0 md:left-auto md:max-h-none md:w-80 md:border-t-0 md:border-l md:pb-0">
          {error ? (
            <p className="p-4 text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}
          {!loaded ? (
            <p className="p-4 text-sm text-muted">Loading depots…</p>
          ) : null}
          {loaded && !error && listed.length === 0 ? (
            <p className="p-4 text-sm text-muted">No certified depots are listed yet.</p>
          ) : null}
          <ul>
            {listed.map((depot) => {
              const active = depot.id === selectedId;
              const km =
                origin && depot.latLng ? distanceKm(origin, depot.latLng) : null;
              return (
                <li
                  key={depot.id}
                  ref={(node) => {
                    if (node) {
                      rowRefs.current.set(depot.id, node);
                    } else {
                      rowRefs.current.delete(depot.id);
                    }
                  }}
                  className={cn(
                    'border-b border-border',
                    active && 'border-l-2 border-l-accent bg-surface-secondary',
                  )}
                >
                  <button
                    type="button"
                    className="flex min-h-14 w-full flex-col gap-0.5 px-4 py-3 text-left"
                    aria-pressed={active}
                    onClick={() => selectFromList(depot.id)}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate font-medium text-foreground">
                        {depot.name}
                      </span>
                      {km !== null ? (
                        <span className="shrink-0 text-xs tabular-nums text-muted">
                          {formatDistance(km)}
                        </span>
                      ) : null}
                    </span>
                    <span className="line-clamp-2 text-sm text-muted">
                      {depot.address}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {selected?.latLng ? (
            <div className="sticky bottom-0 border-t border-border bg-surface p-3">
              <Button
                className="min-h-11 w-full"
                onPress={() => {
                  const href = directionsHref(selected.latLng!.lat, selected.latLng!.lng);
                  window.open(href, '_blank', 'noopener,noreferrer');
                }}
              >
                Directions
              </Button>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
