import type { HTMLAttributes } from 'react';

import { cn } from '@/lib/cn';

export function Island({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('island', className)} {...props} />;
}
