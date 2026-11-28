import { DevSignInLink } from '@/components/auth/dev-sign-in-link';

export function AppFooter() {
  return (
    <footer className="mt-auto">
      <div className="mx-auto flex w-full max-w-app flex-wrap items-baseline justify-between gap-x-4 gap-y-2 px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 md:px-8">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="font-display text-sm font-semibold tracking-tight text-foreground">
          SalvageLens
        </p>
        <p className="text-xs text-muted">© 2026 Zacharias Fotso</p>
      </div>
      <DevSignInLink />
      </div>
    </footer>
  );
}
