import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

type MapRedirectProps = {
  searchParams: Promise<{ device?: string }>;
};

export default async function MapRedirect({
  searchParams,
}: MapRedirectProps): Promise<ReactNode> {
  const params = await searchParams;
  const device = params.device;
  redirect(device ? `/catalog?device=${encodeURIComponent(device)}` : '/catalog');
}
