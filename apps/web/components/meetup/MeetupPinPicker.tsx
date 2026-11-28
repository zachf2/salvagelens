'use client';

import { Button, Checkbox, Input, Label, TextField } from '@heroui/react';
import L from 'leaflet';
import { useEffect, useRef, useState } from 'react';

import { Dialog } from '@/components/ui/dialog';
import type { LatLng } from '@/lib/geo';

import 'leaflet/dist/leaflet.css';

const SUDBURY: LatLng = { lat: 46.4917, lng: -80.993 };

type MeetupPinPickerProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: (value: {
    lat: number;
    lng: number;
    label: string | null;
    hide_until_approved: boolean;
  }) => void;
  busy?: boolean;
  initial?: LatLng | null;
};

export function MeetupPinPicker({
  open,
  onClose,
  onConfirm,
  busy = false,
  initial = null,
}: MeetupPinPickerProps) {
  const mapNodeRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const [pin, setPin] = useState<LatLng | null>(initial);
  const [label, setLabel] = useState('');
  const [hideUntilApproved, setHideUntilApproved] = useState(true);

  useEffect(() => {
    if (!open) {
      return;
    }
    setPin(initial);
    setLabel('');
    setHideUntilApproved(true);
  }, [open, initial]);

  useEffect(() => {
    if (!open || !mapNodeRef.current) {
      return;
    }

    const start = pin ?? initial ?? SUDBURY;
    const map = L.map(mapNodeRef.current, {
      center: [start.lat, start.lng],
      zoom: 13,
      scrollWheelZoom: false,
      dragging: true,
      tapTolerance: 18,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const icon = L.divIcon({
      className: 'meetup-pin',
      html: `<span style="display:block;width:22px;height:28px;"><svg viewBox="0 0 28 36" width="22" height="28"><path fill="#5B21B6" stroke="#fff" stroke-width="1.5" d="M14 1.5C7.1 1.5 1.8 6.7 1.8 13.4c0 8.8 10.4 19.4 11.4 20.4.4.4 1.1.4 1.6 0 1-1 11.4-11.6 11.4-20.4C26.2 6.7 20.9 1.5 14 1.5z"/><circle cx="14" cy="13.2" r="4.2" fill="#fff"/></svg></span>`,
      iconSize: [22, 28],
      iconAnchor: [11, 28],
    });

    const marker = L.marker([start.lat, start.lng], {
      draggable: true,
      icon,
    }).addTo(map);

    marker.on('dragend', () => {
      const ll = marker.getLatLng();
      setPin({ lat: ll.lat, lng: ll.lng });
    });

    map.on('click', (event: L.LeafletMouseEvent) => {
      marker.setLatLng(event.latlng);
      setPin({ lat: event.latlng.lat, lng: event.latlng.lng });
    });

    mapRef.current = map;
    markerRef.current = marker;
    setPin({ lat: start.lat, lng: start.lng });

    const timer = window.setTimeout(() => map.invalidateSize(), 50);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Only mount map when dialog opens
    // eslint-disable-next-line react-hooks/exhaustive-deps -- open gate
  }, [open]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Set meetup pin"
      className="sm:max-w-lg"
    >
      <p className="text-sm text-muted">
        Tap the map or drag the pin where you will hand off the device. Required
        before listing in the catalog.
      </p>
      <div
        ref={mapNodeRef}
        className="meetup-map mt-4 h-[min(18rem,42dvh)] w-full overflow-hidden rounded-lg border border-border touch-manipulation"
      />
      <TextField
        className="mt-4 w-full"
        value={label}
        onChange={setLabel}
        name="meetup-label"
      >
        <Label>Address or landmark (optional)</Label>
        <Input placeholder="e.g. Science North parking lot" />
      </TextField>
      <Checkbox
        className="mt-4"
        isSelected={hideUntilApproved}
        onChange={setHideUntilApproved}
      >
        <Checkbox.Content>
          <Checkbox.Control>
            <Checkbox.Indicator />
          </Checkbox.Control>
          <span className="text-sm text-foreground">
            Hide exact pin until I approve a claim
          </span>
        </Checkbox.Content>
      </Checkbox>
      {pin ? (
        <p className="mt-2 text-xs text-muted tabular-nums break-all">
          {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
          {hideUntilApproved ? ' · catalog shows nearby area only' : ''}
        </p>
      ) : null}
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          variant="secondary"
          className="min-h-11 w-full sm:w-auto"
          onPress={onClose}
          isDisabled={busy}
        >
          Cancel
        </Button>
        <Button
          className="min-h-11 w-full sm:w-auto"
          isPending={busy}
          isDisabled={!pin}
          onPress={() => {
            if (!pin) {
              return;
            }
            onConfirm({
              lat: pin.lat,
              lng: pin.lng,
              label: label.trim() || null,
              hide_until_approved: hideUntilApproved,
            });
          }}
        >
          List in catalog
        </Button>
      </div>
    </Dialog>
  );
}
