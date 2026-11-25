import type { ReactNode } from 'react';

export default function LoginPage(): ReactNode {
  return (
    <section className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-semibold text-ink">Sign in</h1>
      <p className="text-ink-muted">
        Magic-link auth via Supabase will land here in Phase 4.
      </p>
    </section>
  );
}
