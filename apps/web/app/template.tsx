import type { ReactNode } from 'react';

export default function Template({
  children,
}: Readonly<{ children: ReactNode }>): ReactNode {
  return <div className="route-slide">{children}</div>;
}
