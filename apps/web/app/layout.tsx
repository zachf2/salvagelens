import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import './globals.css';

export const metadata: Metadata = {
  title: 'SalvageLens',
  description: 'Scan e-waste. Salvage parts. Divert landfill.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>): ReactNode {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen font-sans antialiased">
        <header className="border-b border-surface-border/80 px-6 py-4">
          <a href="/" className="text-lg font-semibold tracking-tight text-ink">
            SalvageLens
          </a>
        </header>
        <main className="px-6 py-10">{children}</main>
      </body>
    </html>
  );
}
