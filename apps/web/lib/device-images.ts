/** Local catalog photos shipped in `public/devices/`. */

export const DEVICE_FALLBACK_IMAGE = '/devices/device-fallback.jpg';

const BY_ID: Record<string, string> = {
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd': '/devices/router-archer.jpg',
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee': '/devices/microwave.jpg',
  'f1000000-0000-4000-8000-000000000001': '/devices/laptop.jpg',
  'f1000000-0000-4000-8000-000000000002': '/devices/webcam.jpg',
  'f1000000-0000-4000-8000-000000000003': '/devices/tablet.jpg',
  'f1000000-0000-4000-8000-000000000004': '/devices/raspberry-pi.jpg',
  'f1000000-0000-4000-8000-000000000005': '/devices/powerbank.jpg',
  'f1000000-0000-4000-8000-000000000006': '/devices/monitor.jpg',
  'f1000000-0000-4000-8000-000000000007': '/devices/arduino.jpg',
  'f2000000-0000-4000-8000-000000000001': '/devices/ups.jpg',
  'f2000000-0000-4000-8000-000000000002': '/devices/crt.jpg',
};

type ImageLookup = {
  id?: string;
  brand?: string;
  model?: string;
  image_url?: string | null;
};

function keywordFallback(brand: string, model: string): string | null {
  const hay = `${brand} ${model}`.toLowerCase();
  if (hay.includes('router') || hay.includes('archer') || hay.includes('tp-link')) {
    return '/devices/router-archer.jpg';
  }
  if (hay.includes('microwave')) return '/devices/microwave.jpg';
  if (hay.includes('macbook') || hay.includes('laptop')) return '/devices/laptop.jpg';
  if (hay.includes('webcam') || hay.includes('c920')) return '/devices/webcam.jpg';
  if (hay.includes('tablet') || hay.includes('galaxy tab') || hay.includes('ipad')) {
    return '/devices/tablet.jpg';
  }
  if (hay.includes('raspberry') || hay.includes('pi 4')) return '/devices/raspberry-pi.jpg';
  if (hay.includes('powercore') || hay.includes('power bank') || hay.includes('powerbank')) {
    return '/devices/powerbank.jpg';
  }
  if (hay.includes('monitor') || hay.includes('display')) return '/devices/monitor.jpg';
  if (hay.includes('arduino')) return '/devices/arduino.jpg';
  if (hay.includes('ups') || hay.includes('back-ups')) return '/devices/ups.jpg';
  if (hay.includes('crt') || hay.includes('trinitron')) return '/devices/crt.jpg';
  return null;
}

/**
 * Prefer stored `image_url`, then seed id map, then brand/model keywords,
 * then the generic fallback — so cards never render empty.
 */
export function resolveDeviceImage(device: ImageLookup): string {
  const stored = device.image_url?.trim();
  if (stored) {
    return stored;
  }
  if (device.id && BY_ID[device.id]) {
    return BY_ID[device.id];
  }
  const byKeyword = keywordFallback(device.brand ?? '', device.model ?? '');
  return byKeyword ?? DEVICE_FALLBACK_IMAGE;
}

export function isMissingImageUrlColumnError(message: string): boolean {
  return /image_url/i.test(message) && /does not exist/i.test(message);
}
