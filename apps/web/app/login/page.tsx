import type { ReactNode } from 'react';
import { Suspense } from 'react';

import { LoginForm } from '@/components/auth/login-form';
import { Panel } from '@/components/ui/panel';

export default function LoginPage(): ReactNode {
  return (
    <Suspense
      fallback={
        <Panel className="mx-auto max-w-md p-5 text-sm text-muted">
          Loading…
        </Panel>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
