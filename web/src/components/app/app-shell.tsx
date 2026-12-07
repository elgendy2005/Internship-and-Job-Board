import type { Actor } from '@ijb/shared';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { env } from '@/lib/env';
import { ActivityBell } from './activity';
import { CommandMenu } from './command-menu';
import { Logo } from './logo';
import { Breadcrumbs, MobileNav, Sidebar } from './shell-nav';
import { UserMenu } from './user-menu';

/** Authenticated layout: collapsible sidebar, glass top bar with ⌘K, activity, theme and account. */
export async function AppShell({ actor, children }: { actor: Actor; children: React.ReactNode }) {
  const collapsed = (await cookies()).get('ijb_sidebar')?.value === 'collapsed';
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2">
        Skip to content
      </a>
      <Sidebar role={actor.role} name={actor.name} initialCollapsed={collapsed} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass sticky top-0 z-30 flex h-16 items-center gap-3 border-b px-4 sm:px-6">
          <MobileNav role={actor.role} />
          <Link href="/dashboard" className="lg:hidden" aria-label="Home">
            <Logo compact />
          </Link>
          <Breadcrumbs role={actor.role} />
          <div className="ms-auto flex flex-1 items-center justify-end gap-2 sm:gap-3">
            <div className="hidden flex-1 justify-end sm:flex">
              <CommandMenu role={actor.role} changelogUrl={env.CHANGELOG_URL} />
            </div>
            <ThemeToggle className="hidden md:inline-flex" />
            <ActivityBell />
            <UserMenu name={actor.name} email={actor.email} role={actor.role} changelogUrl={env.CHANGELOG_URL} />
          </div>
        </header>
        <main id="main" className="relative flex-1 px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 bg-gradient-to-b from-accent/50 to-transparent" />
          <div className="mx-auto w-full max-w-6xl animate-in fade-in-0 slide-in-from-bottom-1 duration-300">{children}</div>
        </main>
      </div>
    </div>
  );
}
