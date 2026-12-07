import { HOME_BY_ROLE } from '@ijb/shared';
import Link from 'next/link';
import { Logo } from '@/components/app/logo';
import { buttonVariants } from '@/components/ui/button';
import { env } from '@/lib/env';
import { getActor } from '@/lib/session';

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
        <div className="container-page flex h-14 items-center justify-between gap-4">
          <Link href="/" aria-label="Internship & Job Board home">
            <Logo />
          </Link>
          <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-2">
            <Link href="/internships" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              Internships
            </Link>
            <a href={env.CHANGELOG_URL} className={`${buttonVariants({ variant: 'ghost', size: 'sm' })} hidden sm:inline-flex`}>
              Journey
            </a>
            {actor ? (
              <Link href={HOME_BY_ROLE[actor.role]} className={buttonVariants({ size: 'sm', variant: 'ink' })}>
                Dashboard
              </Link>
            ) : (
              <Link href="/login" className={buttonVariants({ size: 'sm', variant: 'ink' })}>
                Sign in
              </Link>
            )}
          </nav>
        </div>
      </header>
      <main id="main" className="flex-1">
        {children}
      </main>
      <footer className="border-t">
        <div className="container-page flex flex-col gap-2 py-8 text-[13px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>Internship &amp; Job Board · SET 312 Agile Software Engineering · Group 2</span>
          <a href={env.CHANGELOG_URL} className="hover:text-foreground">
            Read the development journey →
          </a>
        </div>
      </footer>
    </div>
  );
}
