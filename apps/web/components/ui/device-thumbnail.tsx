'use client';

import { useEffect, useState } from 'react';

import { cn } from '@/lib/cn';
import { DEVICE_FALLBACK_IMAGE } from '@/lib/device-images';

type DeviceThumbnailProps = {
  src?: string | null;
  alt: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
};

const SIZE_CLASS = {
  sm: 'h-16 w-16',
  md: 'h-28 w-full',
  lg: 'h-48 w-full',
} as const;

export function DeviceThumbnail({
  src,
  alt,
  className,
  size = 'md',
}: DeviceThumbnailProps) {
  const preferred = src?.trim() || DEVICE_FALLBACK_IMAGE;
  const [current, setCurrent] = useState(preferred);

  useEffect(() => {
    setCurrent(preferred);
  }, [preferred]);

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-lg bg-surface-secondary',
        SIZE_CLASS[size],
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- local /devices assets + optional Storage URLs */}
      <img
        key={current}
        src={current}
        alt={alt}
        className="h-full w-full object-cover"
        loading="lazy"
        onError={() => {
          if (current !== DEVICE_FALLBACK_IMAGE) {
            setCurrent(DEVICE_FALLBACK_IMAGE);
          }
        }}
      />
    </div>
  );
}
