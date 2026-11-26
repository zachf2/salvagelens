import Link from 'next/link';
import type { ReactNode } from 'react';

export default function HomePage(): ReactNode {
  return (
    <section className="relative -mx-4 min-h-[calc(100dvh-5rem)] overflow-hidden md:-mx-0 md:min-h-[calc(100dvh-8rem)] md:rounded-island">
      {/* Full-bleed workshop / e-waste atmosphere */}
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_30%,rgba(91,33,182,0.28),transparent_45%),linear-gradient(160deg,#121218_0%,#0A0A0B_55%,#15101f_100%)]"
      />
      <div
        aria-hidden
        className="absolute inset-0 opacity-[0.4]"
        style={{
          backgroundImage:
            'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'1200\' height=\'800\' viewBox=\'0 0 1200 800\'%3E%3Crect fill=\'%230a0a0b\' width=\'1200\' height=\'800\'/%3E%3Cg fill=\'none\' stroke=\'%235b21b6\' stroke-opacity=\'0.4\' stroke-width=\'1.5\'%3E%3Crect x=\'120\' y=\'420\' width=\'280\' height=\'160\' rx=\'8\'/%3E%3Crect x=\'160\' y=\'450\' width=\'90\' height=\'60\' rx=\'4\'/%3E%3Ccircle cx=\'360\' cy=\'500\' r=\'28\'/%3E%3Cpath d=\'M520 480h220v80H520z\'/%3E%3Cpath d=\'M560 500h40v40H560zM620 500h40v40H620zM680 500h40v40H680z\'/%3E%3Cpath d=\'M820 430l90-40 90 40v110l-90 40-90-40z\'/%3E%3C/g%3E%3Cg fill=\'%23ececf1\' fill-opacity=\'0.1\'%3E%3Ccircle cx=\'200\' cy=\'200\' r=\'3\'/%3E%3Ccircle cx=\'900\' cy=\'180\' r=\'2\'/%3E%3Ccircle cx=\'1040\' cy=\'560\' r=\'2.5\'/%3E%3C/g%3E%3C/svg%3E")',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#0A0A0B] via-[#0A0A0B]/75 to-transparent"
      />

      <div className="relative z-10 flex min-h-[inherit] flex-col justify-end px-5 pb-12 pt-16 md:justify-center md:px-10 md:pb-20">
        <p className="text-base font-semibold tracking-[0.06em] text-ink md:text-lg">
          SalvageLens
        </p>
        <h1 className="mt-3 max-w-xl text-4xl font-semibold tracking-tight text-ink md:text-5xl">
          See salvage before the landfill.
        </h1>
        <p className="mt-4 max-w-md text-base text-ink-secondary md:text-lg">
          Scan discarded devices, surface safe teardown paths, and match parts
          to nearby builders.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/scan"
            className="inline-flex h-12 items-center rounded-xl bg-accent px-5 text-base font-medium text-ink transition-colors hover:bg-accent-hover"
          >
            Scan device
          </Link>
          <Link
            href="/map"
            className="inline-flex h-12 items-center rounded-xl border border-island-border bg-white/5 px-5 text-base font-medium text-ink transition-colors hover:bg-white/10"
          >
            Open map
          </Link>
        </div>
      </div>
    </section>
  );
}
