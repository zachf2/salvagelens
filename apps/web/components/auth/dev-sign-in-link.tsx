'use client';

import { cn } from '@/lib/cn';

export function DevSignInLink({ collapsed = false }: { collapsed?: boolean }) {
  if (process.env.NODE_ENV !== 'development') {
    return null;
  }

  return (
    <form action="/dev/sign-in" method="post">
      <button
        type="submit"
        title="Sign in as the dev harvester"
        className="w-full rounded-lg px-2 py-2 text-center text-xs font-medium whitespace-nowrap text-muted transition-colors duration-200 ease-out-soft hover:bg-surface-secondary hover:text-foreground"
      >
        <span className={cn(collapsed && 'sr-only')}>Dev sign in</span>
        {collapsed ? <span aria-hidden>Dev</span> : null}
      </button>
    </form>
  );
}
