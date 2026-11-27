'use client';

import { MapIcon, Squares2X2Icon } from '@heroicons/react/24/outline';
import { Button, Chip, Label, ListBox, Pagination, SearchField, Select } from '@heroui/react';
import type { HazardTier } from '@salvagelens/shared';
import L from 'leaflet';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import { DeviceThumbnail } from '@/components/ui/device-thumbnail';
import { HazardChip } from '@/components/ui/hazard-chip';
import { ListState } from '@/components/ui/list-state';
import { Panel } from '@/components/ui/panel';
import { resolveDeviceImage } from '@/lib/device-images';
import {
  DEVICE_SELECT_LIST,
  DEVICE_SELECT_LIST_NO_IMAGE,
  deviceTitle,
  loadDeviceRows,
  type DeviceRow,
  type DeviceStatus,
} from '@/lib/devices';
import { HAZARD_LABEL } from '@/lib/hazard';
import { useOnlineStatus } from '@/lib/network';
import { createClient } from '@/lib/supabase/client';

import 'leaflet/dist/leaflet.css';

const DEFAULT_CENTER: [number, number] = [43.4723, -80.5449];
const PAGE_SIZE = 6;

const HAZARD_FILTERS: { id: 'all' | Exclude<HazardTier, 'HIGH_VOLTAGE_LOCKOUT'>; label: string }[] =
  [
    { id: 'all', label: 'All hazards' },
    { id: 'BATTERY_CAUTION', label: HAZARD_LABEL.BATTERY_CAUTION },
    { id: 'SAFE_LOW_VOLTAGE', label: HAZARD_LABEL.SAFE_LOW_VOLTAGE },
  ];

const STATUS_FILTERS: { id: 'all' | Extract<DeviceStatus, 'AVAILABLE' | 'CLAIMED'>; label: string }[] =
  [
    { id: 'all', label: 'All statuses' },
    { id: 'AVAILABLE', label: 'Available' },
    { id: 'CLAIMED', label: 'Claimed' },
  ];

function pieceDescription(device: DeviceRow): string {
  const status = device.status
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/^\w/, (letter) => letter.toUpperCase());
  return `${status} · ${HAZARD_LABEL[device.hazard_tier]} · Owner: ${device.owner_name} · ${Number(device.weight_kg).toFixed(1)} kg · $${Number(device.value_usd).toFixed(2)}`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function popupHtml(device: DeviceRow): string {
  return `<strong style="display:block;margin-bottom:4px;font-size:14px;">${escapeHtml(deviceTitle(device))}</strong><span style="color:var(--muted);font-size:12px;line-height:1.4;">${escapeHtml(pieceDescription(device))}</span>`;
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
  const highlightId = searchParams.get('device');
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
  const [hazard, setHazard] = useState<(typeof HAZARD_FILTERS)[number]['id']>('all');
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]['id']>('all');
  const [page, setPage] = useState(1);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    async function load() {
      setError(null);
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

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return devices.filter((device) => {
      if (hazard !== 'all' && device.hazard_tier !== hazard) {
        return false;
      }
      if (status !== 'all' && device.status !== status) {
        return false;
      }
      if (!needle) {
        return true;
      }
      const haystack = `${deviceTitle(device)} ${device.owner_name}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [devices, hazard, query, status]);

  useEffect(() => {
    setPage(1);
  }, [hazard, query, status]);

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
    if (located.length > 0) {
      map.fitBounds(L.latLngBounds(located), { padding: [40, 40], maxZoom: 14 });
    }

    if (highlightId) {
      const marker = markersRef.current.get(highlightId);
      if (marker) {
        marker.openPopup();
      }
    }
  }, [filtered, highlightId, mapReady]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageStart = (currentPage - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(pageStart, pageStart + PAGE_SIZE);
  const unlocated = filtered.filter((device) => !device.latLng).length;
  const showingMap = view === 'map';
  const countLabel =
    filtered.length === devices.length
      ? `${devices.length} ${devices.length === 1 ? 'piece' : 'pieces'}.`
      : `${filtered.length} of ${devices.length} ${devices.length === 1 ? 'piece' : 'pieces'}.`;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Catalog</h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            Tech waiting to be recycled. Lockouts stay in your inventory.
            {devices.length > 0 ? ` ${countLabel}` : ''}
          </p>
        </div>
        <Button
          variant="secondary"
          className="shrink-0 self-start"
          aria-pressed={showingMap}
          onPress={() => setView(showingMap ? 'catalog' : 'map')}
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
        <div className="flex flex-col gap-3 sm:flex-row">
          <Select
            aria-label="Hazard"
            className="w-full sm:w-52"
            placeholder="Hazard"
            selectedKey={`hazard-${hazard}`}
            variant="secondary"
            onSelectionChange={(key) => {
              if (key == null) {
                return;
              }
              const value = String(key).slice('hazard-'.length);
              setHazard(value as (typeof HAZARD_FILTERS)[number]['id']);
            }}
          >
            <Label className="sr-only">Hazard</Label>
            <Select.Trigger>
              <Select.Value />
              <Select.Indicator />
            </Select.Trigger>
            <Select.Popover>
              <ListBox>
                {HAZARD_FILTERS.map((option) => (
                  <ListBox.Item
                    key={option.id}
                    id={`hazard-${option.id}`}
                    textValue={option.label}
                  >
                    {option.label}
                    <ListBox.ItemIndicator />
                  </ListBox.Item>
                ))}
              </ListBox>
            </Select.Popover>
          </Select>
          <Select
            aria-label="Status"
            className="w-full sm:w-52"
            placeholder="Status"
            selectedKey={`status-${status}`}
            variant="secondary"
            onSelectionChange={(key) => {
              if (key == null) {
                return;
              }
              const value = String(key).slice('status-'.length);
              setStatus(value as (typeof STATUS_FILTERS)[number]['id']);
            }}
          >
            <Label className="sr-only">Status</Label>
            <Select.Trigger>
              <Select.Value />
              <Select.Indicator />
            </Select.Trigger>
            <Select.Popover>
              <ListBox>
                {STATUS_FILTERS.map((option) => (
                  <ListBox.Item
                    key={option.id}
                    id={`status-${option.id}`}
                    textValue={option.label}
                  >
                    {option.label}
                    <ListBox.ItemIndicator />
                  </ListBox.Item>
                ))}
              </ListBox>
            </Select.Popover>
          </Select>
        </div>
      </div>

      {showingMap ? (
        <Panel className="overflow-hidden p-0">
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
              <Link href={`/devices/${device.id}`} className="block h-full">
                <Panel
                  className={
                    highlightId === device.id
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
                  </div>
                  <h2 className="text-lg font-semibold break-words text-foreground">
                    {deviceTitle(device)}
                  </h2>
                  <p className="text-sm text-muted">{pieceDescription(device)}</p>
                </Panel>
              </Link>
            </li>
          ))}
          {filtered.length === 0 && !error && !loading ? (
            <li className="text-sm text-muted sm:col-span-2 xl:col-span-3">
              {devices.length === 0
                ? 'No tech in the catalog yet.'
                : 'No pieces match.'}
            </li>
          ) : null}
        </ul>
      )}

      {showingMap || filtered.length === 0 ? null : (
        <Pagination className="flex-wrap items-center justify-between gap-3">
          <Pagination.Summary>
            Showing {pageStart + 1}–{pageStart + pageItems.length} of {filtered.length}
          </Pagination.Summary>
          <Pagination.Content>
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
