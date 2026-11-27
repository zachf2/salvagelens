'use client';

import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { Button } from '@heroui/react';
import { useParams, useRouter } from 'next/navigation';

import { TeardownSafetyGate } from '@/components/scan/TeardownSafetyGate';
import { Panel } from '@/components/ui/panel';
import { useDeviceScan } from '@/lib/use-device-scan';

export default function DeviceStepsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { device, scan, error, loading } = useDeviceScan(params.id);

  const back = (
    <Button
      variant="ghost"
      className="-ml-3 w-auto"
      onPress={() => router.push(`/devices/${params.id}`)}
    >
      <ArrowLeftIcon aria-hidden />
      Back to device
    </Button>
  );

  if (error) {
    return (
      <section className="space-y-4">
        {back}
        <Panel className="p-5 text-sm text-danger" role="alert">
          {error}
        </Panel>
      </section>
    );
  }

  if (loading || !device || !scan) {
    return (
      <section className="space-y-4">
        {back}
        <Panel className="p-5 text-sm text-muted">Loading steps…</Panel>
      </section>
    );
  }

  return (
    <section className="space-y-5">
      {back}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Teardown steps
        </h1>
        <p className="mt-2 text-sm text-muted">
          {scan.brand} {scan.model}
        </p>
      </div>
      <TeardownSafetyGate scan={scan} />
    </section>
  );
}
