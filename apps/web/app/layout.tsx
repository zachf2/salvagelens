import type { Metadata, Viewport } from 'next';
import { Barlow, Bricolage_Grotesque } from 'next/font/google';
import Script from 'next/script';
import type { ReactNode } from 'react';

import { AppShell } from '@/components/layout/app-shell';
import { AppToastProvider } from '@/components/notifications/app-toast-provider';
import { RegisterServiceWorker } from '@/components/pwa/register-service-worker';
import { ThemeProvider } from '@/components/theme/theme-provider';

import './globals.css';

const barlow = Barlow({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-barlow',
  display: 'swap',
});

const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-bricolage',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'SalvageLens',
  description:
    'Scan e-waste in Greater Sudbury. Salvage parts. Divert landfill.',
  applicationName: 'SalvageLens',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black',
    title: 'SalvageLens',
  },
  other: {
    'mobile-web-app-capable': 'yes',
  },
};

export const viewport: Viewport = {
  themeColor: '#141417',
  colorScheme: 'dark light',
  viewportFit: 'cover',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

const themeScript = `(function(){try{var stored=localStorage.getItem('salvagelens.theme');var theme=stored==='light'||stored==='dark'?stored:(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');var root=document.documentElement;root.classList.remove('light','dark');root.classList.add(theme);root.setAttribute('data-theme',theme);root.style.colorScheme=theme;var meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute('content',theme==='dark'?'#141417':'#FAFAFA');}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>): ReactNode {
  return (
    <html
      lang="en"
      className={`${barlow.variable} ${bricolage.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <Script id="salvagelens-theme" strategy="beforeInteractive">
          {themeScript}
        </Script>
        <ThemeProvider>
          <RegisterServiceWorker />
          <AppToastProvider>
            <AppShell>{children}</AppShell>
          </AppToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
