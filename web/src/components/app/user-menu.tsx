'use client';

import { LABELS, type Role } from '@ijb/shared';
import { Bookmark, ExternalLink, FileText, LogOut, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useTransition } from 'react';
import { Avatar } from '@/components/ui/misc';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown';
import { signOutAction } from '@/features/auth/actions';

export function UserMenu({ name, email, role, changelogUrl }: { name: string; email: string; role: Role; changelogUrl: string }) {
  const [signingOut, startSignOut] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex items-center gap-2 rounded-full p-0.5 ring-offset-2 ring-offset-background transition hover:ring-2 hover:ring-primary/30" aria-label="Account menu">
        <Avatar name={name} className="size-8" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="truncate text-sm font-medium text-foreground">{name}</span>
          <span className="truncate">{email}</span>
          <span className="mt-1 text-[11px] uppercase tracking-wide text-primary">{LABELS.role[role]}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {role === 'STUDENT' ? (
          <>
            <DropdownMenuItem asChild>
              <Link href="/student/profile">
                <UserRound /> Profile
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/student/applications">
                <FileText /> My applications
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/student/saved">
                <Bookmark /> Saved internships
              </Link>
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuItem asChild>
          <a href={changelogUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink /> Development journey
          </a>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {/* Call the action on select: a <form> inside the menu is unmounted before it can submit. */}
        <DropdownMenuItem data-testid="sign-out" disabled={signingOut} onSelect={() => startSignOut(() => signOutAction())}>
          <LogOut /> {signingOut ? 'Signing out…' : 'Sign out'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
