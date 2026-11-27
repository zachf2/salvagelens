'use client';

import { MoonIcon, SunIcon } from '@heroicons/react/24/outline';
import { Button } from '@heroui/react';

import { useTheme } from '@/components/theme/theme-provider';

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const label = theme === 'dark' ? 'Light mode' : 'Dark mode';
  const Icon = theme === 'dark' ? SunIcon : MoonIcon;

  return (
    <Button variant="tertiary" className="w-auto" onPress={toggleTheme} aria-label={label}>
      <Icon aria-hidden />
      {label}
    </Button>
  );
}
