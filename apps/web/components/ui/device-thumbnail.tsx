'use client';

import { PhotoIcon } from '@heroicons/react/24/outline';
import { useState } from 'react';

import { cn } from '@/lib/cn';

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
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src) && !failed;

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-lg bg-surface-secondary',
        SIZE_CLASS[size],
        className,
      )}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- seeded/public Storage URLs; avoid remotePatterns churn
        <img
          src={src!}
          alt={alt}
          className="h-full w-full object-cover"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <div
          className="flex h-full w-full flex-col items-center justify-center gap-1 text-muted"
          aria-hidden={!alt}
          role="img"
          aria-label={alt ? `${alt} placeholder` : undefined}
        >
          <PhotoIcon className="h-8 w-8 opacity-60" />
          <span className="text-xs">No photo</span>
        </div>
      )}
    </div>
  );
}
