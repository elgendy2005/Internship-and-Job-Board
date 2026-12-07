'use client';

import type { Role } from '@ijb/shared';
import { Command } from 'cmdk';
import { ArrowRight, BookOpen, CornerDownLeft, LogOut, Monitor, Moon, Search, Sun } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { useEffect, useState, useTransition } from 'react';
import { Kbd } from '@/components/ui/misc';
import { signOutAction } from '@/features/auth/actions';
import { cn } from '@/lib/utils';
import { navItems } from './shell-nav';

/** ⌘K / Ctrl+K: jump anywhere, search internships, switch theme, sign out. */
export function CommandMenu({ role, changelogUrl }: { role: Role; changelogUrl: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const router = useRouter();
  const { setTheme } = useTheme();
  const [, startSignOut] = useTransition();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const run = (fn: () => void) => {
    setOpen(false);
    setQuery('');
    fn();
  };

  const item = 'flex h-10 cursor-pointer select-none items-center gap-3 rounded-lg px-3 text-sm text-foreground/80 data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground [&_svg]:size-4 [&_svg]:text-muted-foreground data-[selected=true]:[&_svg]:text-accent-foreground';
  const heading = '[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.1em] [&_[cmdk-group-heading]]:text-muted-foreground';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid="command-trigger"
        className="group flex h-9 w-full max-w-72 items-center gap-2 rounded-lg border bg-card px-3 text-[13px] text-muted-foreground shadow-xs transition-colors hover:border-foreground/15 hover:text-foreground"
      >
        <Search className="size-4" />
        <span className="flex-1 text-start">Search or jump to…</span>
        <Kbd className="hidden sm:inline-flex">⌘K</Kbd>
      </button>
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed top-[14vh] left-1/2 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl border bg-popover shadow-lift data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
          >
            <DialogPrimitive.Title className="sr-only">Command menu</DialogPrimitive.Title>
            <Command label="Command menu" loop className={heading}>
              <div className="flex items-center gap-3 border-b px-4">
                <Search className="size-4 text-muted-foreground" />
                <Command.Input
                  value={query}
                  onValueChange={setQuery}
                  placeholder="Type a command or search internships…"
                  className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
                />
                <Kbd>Esc</Kbd>
              </div>
              <Command.List className="max-h-[min(60vh,420px)] overflow-y-auto p-2">
                <Command.Empty className="py-10 text-center text-sm text-muted-foreground">No matches.</Command.Empty>
                <Command.Group heading="Go to">
                  {navItems(role).map((n) => (
                    <Command.Item key={n.href} value={`go ${n.label}`} onSelect={() => run(() => router.push(n.href))} className={item}>
                      <n.icon /> {n.label}
                      <ArrowRight className="ms-auto opacity-0 [[data-selected=true]_&]:opacity-100" />
                    </Command.Item>
                  ))}
                  <Command.Item value="go development journey changelog" onSelect={() => run(() => window.open(changelogUrl, '_blank', 'noopener'))} className={item}>
                    <BookOpen /> Development journey
                  </Command.Item>
                </Command.Group>
                {query.trim().length > 1 ? (
                  <Command.Group heading="Search" forceMount>
                    <Command.Item
                      // Always shown, but never outranks a matching page: its value does not contain the query.
                      forceMount
                      value="search-internships-action"
                      onSelect={() => run(() => router.push(`/internships?q=${encodeURIComponent(query.trim())}`))}
                      className={item}
                    >
                      <Search /> Search internships for “{query.trim()}”
                      <CornerDownLeft className="ms-auto" />
                    </Command.Item>
                  </Command.Group>
                ) : null}
                <Command.Group heading="Theme">
                  {(
                    [
                      ['light', 'Light', Sun],
                      ['dark', 'Dark', Moon],
                      ['system', 'System', Monitor],
                    ] as const
                  ).map(([value, label, Icon]) => (
                    <Command.Item key={value} value={`theme ${label}`} onSelect={() => run(() => setTheme(value))} className={item}>
                      <Icon /> {label} theme
                    </Command.Item>
                  ))}
                </Command.Group>
                <Command.Group heading="Account">
                  <Command.Item value="sign out log out" onSelect={() => run(() => startSignOut(() => signOutAction()))} className={cn(item)}>
                    <LogOut /> Sign out
                  </Command.Item>
                </Command.Group>
              </Command.List>
            </Command>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}
