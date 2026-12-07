'use client';

import type { Role } from '@ijb/shared';
import {
  BookOpenText,
  Briefcase,
  Building2,
  ClipboardCheck,
  FileClock,
  FileText,
  GraduationCap,
  History,
  Inbox,
  LayoutDashboard,
  Menu,
  PlusCircle,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  UserRound,
  Users,
  UsersRound,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Dialog, DialogTitle, DialogTrigger, SheetContent } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { Logo } from './logo';

type Item = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; exact?: boolean };
type Group = { label?: string; items: Item[] };

export const NAV: Record<Role, Group[]> = {
  STUDENT: [
    {
      items: [
        { href: '/student', label: 'Dashboard', icon: LayoutDashboard, exact: true },
        { href: '/internships', label: 'Browse internships', icon: Search },
        { href: '/student/applications', label: 'My applications', icon: FileText },
        { href: '/student/profile', label: 'Profile', icon: UserRound },
      ],
    },
  ],
  RECRUITER: [
    {
      items: [
        { href: '/recruiter', label: 'Dashboard', icon: LayoutDashboard, exact: true },
        { href: '/recruiter/internships', label: 'Internships', icon: Briefcase },
        { href: '/recruiter/internships/new', label: 'New internship', icon: PlusCircle, exact: true },
        { href: '/recruiter/applicants', label: 'Applicants', icon: UsersRound },
        { href: '/recruiter/company', label: 'Company profile', icon: Building2 },
      ],
    },
  ],
  CAREER_OFFICE: [
    {
      items: [
        { href: '/career-office', label: 'Dashboard', icon: LayoutDashboard, exact: true },
        { href: '/career-office/pending', label: 'Pending review', icon: Inbox },
        { href: '/career-office/history', label: 'Review history', icon: History },
        { href: '/internships', label: 'Public listings', icon: Search },
      ],
    },
  ],
  OWNER: [
    {
      items: [{ href: '/owner', label: 'Overview', icon: LayoutDashboard, exact: true }],
    },
    {
      label: 'Platform',
      items: [
        { href: '/owner/users', label: 'Users', icon: Users },
        { href: '/owner/companies', label: 'Companies', icon: Building2 },
        { href: '/owner/career-offices', label: 'Career offices', icon: GraduationCap },
        { href: '/owner/internships', label: 'Internships', icon: Briefcase },
        { href: '/owner/review', label: 'Review queue', icon: ClipboardCheck },
        { href: '/owner/applications', label: 'Applications', icon: FileClock },
      ],
    },
    {
      label: 'Governance',
      items: [
        { href: '/owner/audit', label: 'Audit log', icon: ShieldCheck },
        { href: '/owner/settings', label: 'Settings', icon: Settings },
      ],
    },
    {
      label: 'Development journey',
      items: [
        { href: '/owner/changelog', label: 'Changelog entries', icon: ScrollText },
        { href: '/owner/team', label: 'Team members', icon: BookOpenText },
      ],
    },
  ],
};

function NavList({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  const pathname = usePathname();
  // Highlight only the most specific matching item (e.g. "New internship", not also "Internships").
  const all = NAV[role].flatMap((g) => g.items);
  const matches = all.filter((i) => (i.exact ? pathname === i.href : pathname === i.href || pathname.startsWith(`${i.href}/`)));
  const activeHref = matches.sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav aria-label="Main" className="flex flex-col gap-5">
      {NAV[role].map((group, i) => (
        <div key={i} className="flex flex-col gap-0.5">
          {group.label ? <div className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground/80">{group.label}</div> : null}
          {group.items.map((item) => {
            const active = item.href === activeHref;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13.5px] text-foreground/75 transition-colors hover:bg-secondary hover:text-foreground',
                  active && 'bg-card font-medium text-foreground shadow-[0_0_0_1px_var(--border),0_1px_2px_rgba(0,0,0,0.04)]',
                )}
              >
                <Icon className={cn('size-4 text-muted-foreground', active && 'text-primary')} />
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function SidebarNav({ role }: { role: Role }) {
  return <NavList role={role} />;
}

export function MobileNav({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="inline-flex size-9 items-center justify-center rounded-md hover:bg-secondary lg:hidden" aria-label="Open navigation">
        <Menu className="size-5" />
      </DialogTrigger>
      <SheetContent aria-describedby={undefined}>
        <DialogTitle className="sr-only">Navigation</DialogTitle>
        <div className="flex h-14 items-center border-b px-4">
          <Logo />
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          <NavList role={role} onNavigate={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Dialog>
  );
}
