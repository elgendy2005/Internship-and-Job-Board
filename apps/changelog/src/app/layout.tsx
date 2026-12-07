import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';
import type { Metadata, Viewport } from 'next';
import { ScrollProgress } from '@/components/motion';
import { SiteFooter, SiteHeader } from '@/components/site';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Development Journey · Internship & Job Board', template: '%s · Development Journey' },
  description: 'How a five-person Agile team took the Internship & Job Board from an empty repository to a working product, chapter by chapter.',
};
export const viewport: Viewport = { themeColor: '#141210' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-paper focus:px-3 focus:py-2 focus:text-ink">
          Skip to content
        </a>
        <ScrollProgress />
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
