'use client';

import { MapIcon, Squares2X2Icon } from '@heroicons/react/24/outline';
import { Button, Chip, Label, Pagination, SearchField } from '@heroui/react';
import L from 'leaflet';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import { DeviceThumbnail } from '@/components/ui/device-thumbnail';
import { HazardChip } from '@/components/ui/hazard-chip';
import { ListState } from '@/components/ui/list-state';
import { Panel } from '@/components/ui/panel';
import { resolveDeviceImage } from '@/lib/device-images';
import {
  DEVICE_SELECT_LIST,
  DEVICE_SELECT_LIST_NO_IMAGE,
  DEVICE_SELECT_LIST_NO_MEETUP,
  deviceTitle,
  loadDeviceRows,
  type DeviceRow,
} from '@/lib/devices';
import { HAZARD_LABEL } from '@/lib/hazard';
import { useOnlineStatus } from '@/lib/network';
import { createClient } from '@/lib/supabase/client';

import 'leaflet/dist/leaflet.css';

const DEFAULT_CENTER: [number, number] = [46.4917, -80.9930];
const PAGE_SIZE = 6;

function pieceDescription(device: DeviceRow): string {
  const status = device.status
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/^\w/, (letter) => letter.toUpperCase());
  const meetup =
    device.hide_meetup_until_approved === false
      ? device.meetup_label
        ? ` · Meetup: ${device.meetup_label}`
        : ''
      : ' · Approx. meetup area';
  return `${status} · ${HAZARD_LABEL[device.hazard_tier]} · Owner: ${device.owner_name} · ${Number(device.weight_kg).toFixed(1)} kg · $${Number(device.value_usd).toFixed(2)}${meetup}`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function popupHtml(device: DeviceRow): string {
  const href = `/devices/${encodeURIComponent(device.id)}`;
  return `<strong style="display:block;margin-bottom:4px;font-size:14px;">${escapeHtml(deviceTitle(device))}</strong><span style="display:block;color:var(--muted);font-size:12px;line-height:1.4;">${escapeHtml(pieceDescription(device))}</span><a href="${href}" style="display:inline-block;margin-top:8px;font-size:13px;font-weight:600;color:var(--accent);">View item</a>`;
}

function makePinIcon(tier: string): L.DivIcon {
  const color =
    tier === 'BATTERY_CAUTION'
      ? '#D97706'
      : '#16A34A';

  // Animate the inner pin only. Leaflet positions the marker with its own
  // transform, and an animation on the marker element replaces that transform.
  return L.divIcon({
    className: 'catalog-pin',
    html: `<span class="anim-pin-pop" style="display:block;width:28px;height:36px;filter:drop-shadow(0 2px 4px rgba(0,0,0,0.28));"><svg viewBox="0 0 28 36" width="28" height="36" aria-hidden="true"><path fill="${color}" stroke="#fff" stroke-width="1.5" d="M14 1.5C7.1 1.5 1.8 6.7 1.8 13.4c0 8.8 10.4 19.4 11.4 20.4.4.4 1.1.4 1.6 0 1-1 11.4-11.6 11.4-20.4C26.2 6.7 20.9 1.5 14 1.5z"/><circle cx="14" cy="13.2" r="4.2" fill="#fff"/></svg></span>`,
    iconSize: [28, 36],
    iconAnchor: [14, 34],
    popupAnchor: [0, -30],
  });
}

export function DeviceCatalog() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const highlightId = searchParams.get('device');
  const [mapFocusId, setMapFocusId] = useState<string | null>(highlightId);
  const online = useOnlineStatus();
  const mapNodeRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const [view, setView] = useState<'catalog' | 'map'>('catalog');
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [viewerId, setViewerId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    async function load() {
      setError(null);
      const { data: sessionData } = await supabase.auth.getSession();
      if (!cancelled) {
        setViewerId(sessionData.session?.user.id ?? null);
      }
      const { rows, error: queryError } = await loadDeviceRows(
        (columns) =>
          supabase
            .from('devices')
            .select(columns)
            .neq('status', 'HANDED_OFF')
            .neq('hazard_tier', 'HIGH_VOLTAGE_LOCKOUT')
            .in('status', ['AVAILABLE', 'CLAIMED'])
            .order('created_at', { ascending: false }),
        DEVICE_SELECT_LIST,
        DEVICE_SELECT_LIST_NO_IMAGE,
        DEVICE_SELECT_LIST_NO_MEETUP,
      );

      if (cancelled) {
        return;
      }
      if (queryError) {
        setError(queryError);
        setLoading(false);
        return;
      }
      setDevices(rows);
      setLoading(false);
    }

    void load();

    const channel = supabase
      .channel('devices-catalog')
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

  const listed = useMemo(
    () =>
      devices.filter(
        (device) => !viewerId || device.donor_id !== viewerId,
      ),
    [devices, viewerId],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return listed;
    }
    return listed.filter((device) => {
      const haystack = `${deviceTitle(device)} ${device.owner_name}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [listed, query]);

  useEffect(() => {
    setPage(1);
  }, [query]);

  useEffect(() => {
    if (view !== 'map') {
      return;
    }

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
        // Keep touch pan/zoom usable inside scrollable catalog panels.
        dragging: true,
        tapTolerance: 18,
      }).setView(DEFAULT_CENTER, 12);

      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);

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
  }, [view]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) {
      return;
    }

    const seen = new Set<string>();
    const located: L.LatLngExpression[] = [];

    for (const row of filtered) {
      if (!row.latLng) {
        continue;
      }
      seen.add(row.id);
      located.push([row.latLng.lat, row.latLng.lng]);
      const html = popupHtml(row);
      const existing = markersRef.current.get(row.id);
      if (existing) {
        existing.setLatLng([row.latLng.lat, row.latLng.lng]);
        existing.setIcon(makePinIcon(row.hazard_tier));
        existing.setPopupContent(html);
        continue;
      }
      const marker = L.marker([row.latLng.lat, row.latLng.lng], {
        icon: makePinIcon(row.hazard_tier),
      })
        .addTo(map)
        .bindPopup(html);
      markersRef.current.set(row.id, marker);
    }

    for (const [id, marker] of markersRef.current.entries()) {
      if (!seen.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    }

    map.invalidateSize();
    const focusId = mapFocusId ?? highlightId;
    const focus = focusId ? markersRef.current.get(focusId) : undefined;
    if (focus) {
      map.setView(focus.getLatLng(), 15);
      focus.openPopup();
    } else if (located.length > 0) {
      map.fitBounds(L.latLngBounds(located), { padding: [40, 40], maxZoom: 14 });
    }
  }, [filtered, highlightId, mapFocusId, mapReady]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageStart = (currentPage - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(pageStart, pageStart + PAGE_SIZE);
  const unlocated = filtered.filter((device) => !device.latLng).length;
  const showingMap = view === 'map';
  const countLabel =
    filtered.length === listed.length
      ? `${listed.length} ${listed.length === 1 ? 'piece' : 'pieces'}.`
      : `${filtered.length} of ${listed.length} ${listed.length === 1 ? 'piece' : 'pieces'}.`;

  return (
    <div className="catalog-page flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Catalog</h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            Tech waiting to be recycled. Lockouts stay in your inventory.
            {listed.length > 0 ? ` ${countLabel}` : ''}
          </p>
        </div>
        <Button
          variant="secondary"
          className="shrink-0 self-start"
          aria-pressed={showingMap}
          onPress={() => {
            if (showingMap) {
              setView('catalog');
              return;
            }
            setMapFocusId(null);
            setView('map');
          }}
        >
          {showingMap ? (
            <Squares2X2Icon className="h-5 w-5" aria-hidden />
          ) : (
            <MapIcon className="h-5 w-5" aria-hidden />
          )}
          {showingMap ? 'Catalog' : 'Map'}
        </Button>
      </div>

      <ListState
        online={online}
        error={error}
        loading={loading}
        empty={false}
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <SearchField
          aria-label="Search catalog"
          className="w-full lg:max-w-sm"
          value={query}
          variant="secondary"
          onChange={setQuery}
        >
          <Label className="sr-only">Search catalog</Label>
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder="Search pieces or owners" />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
      </div>

      <div className="catalog-results min-h-0 flex-1 overflow-y-auto">
      {showingMap ? (
        <Panel className="h-full overflow-hidden p-0">
          {filtered.length === 0 && !loading && !error ? (
            <p className="px-4 py-6 text-sm text-muted">No pieces on the map.</p>
          ) : null}
          <div ref={mapNodeRef} className="catalog-map" />
          {unlocated > 0 ? (
            <p className="border-t border-border px-4 py-3 text-sm text-muted">
              {unlocated} {unlocated === 1 ? 'piece has' : 'pieces have'} no location yet.
            </p>
          ) : null}
        </Panel>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {pageItems.map((device) => (
            <li key={device.id}>
              <Panel
                className={
                  highlightId === device.id || mapFocusId === device.id
                    ? 'flex h-full flex-col gap-3 p-4 ring-2 ring-accent'
                    : 'flex h-full flex-col gap-3 p-4'
                }
              >
                <DeviceThumbnail
                  src={resolveDeviceImage(device)}
                  alt={deviceTitle(device)}
                  size="md"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <HazardChip tier={device.hazard_tier} />
                  <Chip size="sm" variant="secondary">
                    {device.status}
                  </Chip>
                  {device.hide_meetup_until_approved !== false ? (
                    <Chip size="sm" variant="secondary">
                      Approx. pin
                    </Chip>
                  ) : null}
                </div>
                <h2 className="text-lg font-semibold break-words text-foreground">
                  {deviceTitle(device)}
                </h2>
                <p className="text-sm text-muted">{pieceDescription(device)}</p>
                <div className="mt-auto flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onPress={() => router.push(`/devices/${device.id}`)}
                  >
                    View item
                  </Button>
                  {device.latLng ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onPress={() => {
                        setMapFocusId(device.id);
                        setView('map');
                      }}
                    >
                      View in map
                    </Button>
                  ) : null}
                </div>
              </Panel>
            </li>
          ))}
          {filtered.length === 0 && !error && !loading ? (
            <li className="text-sm text-muted sm:col-span-2 xl:col-span-3">
              {listed.length === 0
                ? 'No tech in the catalog yet.'
                : 'No pieces match.'}
            </li>
          ) : null}
        </ul>
      )}
      </div>

      {showingMap || filtered.length === 0 ? null : (
        <Pagination className="shrink-0 flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <Pagination.Summary className="text-center text-sm sm:text-left">
            Showing {pageStart + 1}–{pageStart + pageItems.length} of{' '}
            {filtered.length}
          </Pagination.Summary>
          <Pagination.Content className="flex flex-wrap justify-center gap-1 sm:justify-end">
            <Pagination.Item>
              <Pagination.Previous
                aria-label="Previous page"
                isDisabled={currentPage === 1}
                onPress={() => setPage(currentPage - 1)}
              >
                <Pagination.PreviousIcon />
                <span className="hidden sm:inline">Previous</span>
              </Pagination.Previous>
            </Pagination.Item>
            {Array.from({ length: pageCount }, (_, index) => index + 1).map((pageNumber) => (
              <Pagination.Item key={pageNumber}>
                <Pagination.Link
                  aria-label={`Page ${pageNumber}`}
                  isActive={pageNumber === currentPage}
                  onPress={() => setPage(pageNumber)}
                >
                  {pageNumber}
                </Pagination.Link>
              </Pagination.Item>
            ))}
            <Pagination.Item>
              <Pagination.Next
                aria-label="Next page"
                isDisabled={currentPage === pageCount}
                onPress={() => setPage(currentPage + 1)}
              >
                <span className="hidden sm:inline">Next</span>
                <Pagination.NextIcon />
              </Pagination.Next>
            </Pagination.Item>
          </Pagination.Content>
        </Pagination>
      )}
    </div>
  );
}
