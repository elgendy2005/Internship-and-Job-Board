import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';
import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale } from 'next-intl/server';
import { Toaster } from 'sonner';
import { dirFor } from '@/i18n/config';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Internship & Job Board', template: '%s · Internship & Job Board' },
  description:
    'Career Office-approved internships. Recruiters publish, the Career Office reviews, students apply with a CV link and track every status.',
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { themeColor: '#fafaf9', width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} dir={dirFor(locale)} className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh font-sans">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
        <Toaster position="bottom-right" richColors closeButton toastOptions={{ classNames: { toast: 'font-sans' } }} />
      </body>
    </html>
  );
}
