import { HOME_BY_ROLE } from '@ijb/shared';
import { ArrowRight, BookOpen } from 'lucide-react';
import Link from 'next/link';
import { Logo } from '@/components/app/logo';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { buttonVariants } from '@/components/ui/button';
import { getActor } from '@/lib/api/server';
import { env } from '@/lib/env';

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="glass sticky top-0 z-30 border-b">
        <div className="container-page flex h-16 items-center justify-between gap-4">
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
            <ThemeToggle className="me-1 hidden md:inline-flex" />
            {actor ? (
              <Link href={HOME_BY_ROLE[actor.role]} className={buttonVariants({ size: 'sm', variant: 'brand' })}>
                Dashboard <ArrowRight />
              </Link>
            ) : (
              <Link href="/login" className={buttonVariants({ size: 'sm', variant: 'brand' })}>
                Sign in
              </Link>
            )}
          </nav>
        </div>
      </header>
      <main id="main" className="flex-1">
        {children}
      </main>
      <footer className="relative border-t">
        <div className="container-page grid gap-8 py-12 sm:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Career Office-approved internships for university students. Built by Group 2 for SET 312 Agile Software Engineering.
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">Platform</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link href="/internships" className="text-foreground/80 hover:text-foreground">Browse internships</Link></li>
              <li><Link href="/login" className="text-foreground/80 hover:text-foreground">Sign in</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">Project</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <a href={env.CHANGELOG_URL} className="inline-flex items-center gap-1.5 text-foreground/80 hover:text-foreground">
                  <BookOpen className="size-3.5" /> Development journey
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t">
          <div className="container-page flex h-14 items-center justify-between text-xs text-muted-foreground">
            <span>© {new Date().getFullYear()} Internship &amp; Job Board · SET 312 · Group 2</span>
            <ThemeToggle className="md:hidden" />
          </div>
        </div>
      </footer>
    </div>
  );
}
