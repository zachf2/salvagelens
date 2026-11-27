'use client';

import {
  BuildingStorefrontIcon,
  ChartBarIcon,
  ClipboardDocumentListIcon,
  Cog6ToothIcon,
  CubeIcon,
  Squares2X2Icon,
  UserCircleIcon,
  ViewfinderCircleIcon,
} from '@heroicons/react/24/outline';
import { Button, Tabs, Tooltip } from '@heroui/react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, type ComponentType, type SVGProps } from 'react';

import { AuthMenu } from '@/components/auth/auth-menu';
import { MAIN_NAV, SECONDARY_NAV } from '@/components/layout/nav-items';

const ICONS: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
  '/scan': ViewfinderCircleIcon,
  '/catalog': Squares2X2Icon,
  '/inventory': CubeIcon,
  '/impact': ChartBarIcon,
  '/claims': ClipboardDocumentListIcon,
  '/depots': BuildingStorefrontIcon,
  '/account': UserCircleIcon,
  '/settings': Cog6ToothIcon,
};

// HeroUI Tabs always tries to select a tab when selectedKey is null, and that
// update runs after every render. A hidden key keeps secondary routes stable.
const EMPTY_TAB = 'none';

export function AppNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const navRef = useRef<HTMLElement>(null);
  const selected =
    MAIN_NAV.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
      ?.href ?? EMPTY_TAB;

  useEffect(() => {
    const nav = navRef.current;
    const shell = nav?.closest('.app-shell');
    if (!nav || !(shell instanceof HTMLElement)) {
      return;
    }
    const apply = () => {
      shell.style.setProperty('--navbar-height', `${nav.getBoundingClientRect().height}px`);
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(nav);
    return () => observer.disconnect();
  }, []);

  return (
    <header ref={navRef} className="app-navbar">
      <div className="app-bar">
      <Link
        href="/"
        className="font-display shrink-0 text-lg font-semibold tracking-tight text-foreground"
      >
        SalvageLens
      </Link>

      <Tabs
        className="nav-tabs w-auto shrink-0"
        selectedKey={selected}
      >
        <Tabs.ListContainer>
          <Tabs.List aria-label="Primary">
            <Tabs.Tab id={EMPTY_TAB} isDisabled hidden className="nav-tab-none" />
            {MAIN_NAV.map((item) => {
              const Icon = ICONS[item.href];
              return (
                <Tabs.Tab
                  key={item.href}
                  id={item.href}
                  onPress={() => {
                    if (pathname !== item.href) {
                      router.push(item.href);
                    }
                  }}
                >
                  <span className="nav-tab-label">
                    {Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden /> : null}
                    {item.label}
                  </span>
                  <Tabs.Indicator />
                </Tabs.Tab>
              );
            })}
          </Tabs.List>
        </Tabs.ListContainer>
      </Tabs>

      <div className="nav-actions flex shrink-0 items-center gap-2">
        {SECONDARY_NAV.map((item) => {
          const Icon = ICONS[item.href];
          const current = pathname === item.href || pathname.startsWith(`${item.href}/`);
          if ((item.href === '/settings' || item.href === '/account') && Icon) {
            return (
              <Tooltip key={item.href} delay={400}>
                <Button
                  isIconOnly
                  size="sm"
                  variant="tertiary"
                  className="nav-tertiary"
                  aria-label={item.label}
                  aria-current={current ? 'page' : undefined}
                  onPress={() => router.push(item.href)}
                >
                  <Icon aria-hidden />
                </Button>
                <Tooltip.Content>{item.label}</Tooltip.Content>
              </Tooltip>
            );
          }
          return (
            <Button
              key={item.href}
              variant="tertiary"
              size="sm"
              className="nav-tertiary w-auto"
              aria-current={current ? 'page' : undefined}
              onPress={() => router.push(item.href)}
            >
              {Icon ? <Icon aria-hidden /> : null}
              <span className="hidden sm:inline">{item.label}</span>
            </Button>
          );
        })}
        <AuthMenu />
      </div>
      </div>
    </header>
  );
}
