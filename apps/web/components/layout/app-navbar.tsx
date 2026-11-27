'use client';

import {
  BuildingStorefrontIcon,
  ChartBarIcon,
  ClipboardDocumentListIcon,
  CubeIcon,
  Squares2X2Icon,
  ViewfinderCircleIcon,
} from '@heroicons/react/24/outline';
import { Button, Tabs } from '@heroui/react';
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
        className="nav-brand font-display shrink-0 text-lg font-semibold tracking-tight text-foreground"
      >
        SalvageLens
      </Link>
      <div className="nav-session">
        <AuthMenu />
      </div>

      <div className="nav-iconbar">
      <div className="nav-tabs-slot">
      <Tabs
        className="nav-tabs w-auto"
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
                    <span className="nav-item-text">{item.label}</span>
                  </span>
                  <Tabs.Indicator />
                </Tabs.Tab>
              );
            })}
          </Tabs.List>
        </Tabs.ListContainer>
      </Tabs>
      </div>

      <div className="nav-secondary">
        {SECONDARY_NAV.map((item) => {
          const Icon = ICONS[item.href];
          const current = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Button
              key={item.href}
              variant="tertiary"
              size="sm"
              className="nav-tertiary w-auto"
              aria-label={item.label}
              aria-current={current ? 'page' : undefined}
              onPress={() => router.push(item.href)}
            >
              {Icon ? <Icon aria-hidden /> : null}
              <span className="nav-item-text">{item.label}</span>
            </Button>
          );
        })}
      </div>
      </div>
      </div>
    </header>
  );
}
