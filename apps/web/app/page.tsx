import type { ReactNode } from 'react';

export default function HomePage(): ReactNode {
  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-6">
      <p className="text-sm uppercase tracking-[0.2em] text-accent">SalvageLens</p>
      <h1 className="text-4xl font-semibold tracking-tight text-ink md:text-5xl">
        See salvage before the landfill.
      </h1>
      <p className="max-w-prose text-ink-muted">
        Scan discarded devices, surface safe teardown paths, and match parts to nearby builders.
      </p>
      <div className="flex flex-wrap gap-3">
        <a
          href="/scan"
          className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-surface transition hover:bg-accent-muted"
        >
          Scan device
        </a>
        <a
          href="/map"
          className="rounded-md border border-surface-border px-4 py-2 text-sm font-medium text-ink transition hover:border-accent"
        >
          Open map
        </a>
      </div>
    </section>
  );
}
