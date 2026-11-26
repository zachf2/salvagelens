import type { ReactNode } from 'react';
import { Suspense } from 'react';

import { LoginForm } from '@/components/auth/login-form';
import { Island } from '@/components/ui/island';

export default function LoginPage(): ReactNode {
  return (
    <Suspense
      fallback={<Island className="mx-auto max-w-md p-5 text-sm text-ink-muted">Loading…</Island>}
    >
      <LoginForm />
    </Suspense>
  );
}
