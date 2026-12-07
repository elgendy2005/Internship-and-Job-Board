import type { Actor } from '@ijb/api/domain';
import Link from 'next/link';
import { env } from '@/lib/env';
import { Logo } from './logo';
import { MobileNav, SidebarNav } from './shell-nav';
import { UserMenu } from './user-menu';

/** Authenticated layout: sidebar on desktop, a sheet on mobile, account menu at the top. */
export function AppShell({ actor, children }: { actor: Actor; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2">
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh flex-col border-e bg-sidebar lg:flex">
        <div className="flex h-14 items-center px-4">
          <Link href="/dashboard" aria-label="Home">
            <Logo />
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-4">
          <SidebarNav role={actor.role} />
        </div>
        <div className="border-t px-4 py-3 text-[11px] leading-relaxed text-muted-foreground">
          SET 312 · Group 2 · Project 8
        </div>
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-background/85 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-2">
            <MobileNav role={actor.role} />
            <Link href="/dashboard" className="lg:hidden" aria-label="Home">
              <Logo compact />
            </Link>
          </div>
          <UserMenu name={actor.name} email={actor.email} role={actor.role} changelogUrl={env.CHANGELOG_URL} />
        </header>
        <main id="main" className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
