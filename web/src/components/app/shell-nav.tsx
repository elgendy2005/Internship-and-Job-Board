'use client';

import { LABELS, type Role } from '@ijb/shared';
import {
  Bookmark,
  BookOpenText,
  Briefcase,
  Building2,
  ChevronRight,
  ClipboardCheck,
  FileClock,
  FileText,
  GraduationCap,
  History,
  Inbox,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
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

export type NavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; exact?: boolean };
type Group = { label?: string; items: NavItem[] };

export const NAV: Record<Role, Group[]> = {
  STUDENT: [
    {
      items: [
        { href: '/student', label: 'Dashboard', icon: LayoutDashboard, exact: true },
        { href: '/internships', label: 'Browse internships', icon: Search },
        { href: '/student/applications', label: 'My applications', icon: FileText },
        { href: '/student/saved', label: 'Saved', icon: Bookmark },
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

export const navItems = (role: Role) => NAV[role].flatMap((g) => g.items);

function useActiveHref(role: Role) {
  const pathname = usePathname();
  // Highlight only the most specific matching item (e.g. "New internship", not also "Internships").
  const matches = navItems(role).filter((i) => (i.exact ? pathname === i.href : pathname === i.href || pathname.startsWith(`${i.href}/`)));
  return matches.sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

function NavList({ role, collapsed = false, onNavigate }: { role: Role; collapsed?: boolean; onNavigate?: () => void }) {
  const activeHref = useActiveHref(role);
  return (
    <nav aria-label="Main" className="flex flex-col gap-6">
      {NAV[role].map((group, i) => (
        <div key={i} className="flex flex-col gap-0.5">
          {group.label && !collapsed ? (
            <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground/70">{group.label}</div>
          ) : null}
          {group.label && collapsed ? <div aria-hidden className="mx-3 mb-2 h-px bg-border" /> : null}
          {group.items.map((item) => {
            const active = item.href === activeHref;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                title={collapsed ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group relative flex h-9 items-center gap-3 rounded-lg px-3 text-[13.5px] text-foreground/70 transition-colors hover:bg-secondary hover:text-foreground',
                  collapsed && 'justify-center px-0',
                  active && 'bg-card font-medium text-foreground shadow-soft ring-1 ring-border',
                )}
              >
                {active ? <span aria-hidden className="absolute inset-y-2 start-0 w-0.5 rounded-full bg-brand" /> : null}
                <Icon className={cn('size-[17px] shrink-0 text-muted-foreground transition-colors group-hover:text-foreground', active && 'text-primary group-hover:text-primary')} />
                {collapsed ? <span className="sr-only">{item.label}</span> : item.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

function setSidebarCookie(collapsed: boolean) {
  document.cookie = `ijb_sidebar=${collapsed ? 'collapsed' : 'open'}; path=/; max-age=31536000; samesite=lax`;
}

/** Desktop sidebar. The collapsed state is remembered in a cookie so the server renders it right. */
export function Sidebar({ role, name, initialCollapsed }: { role: Role; name: string; initialCollapsed: boolean }) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  return (
    <aside
      data-collapsed={collapsed}
      className={cn('sticky top-0 hidden h-dvh shrink-0 flex-col border-e bg-sidebar transition-[width] duration-200 lg:flex', collapsed ? 'w-[72px]' : 'w-[256px]')}
    >
      <div className={cn('flex h-16 items-center', collapsed ? 'justify-center' : 'px-5')}>
        <Link href="/dashboard" aria-label="Home">
          <Logo compact={collapsed} />
        </Link>
      </div>
      {!collapsed ? (
        <div className="mx-4 mb-2 flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5 shadow-soft">
          <div className="flex size-8 items-center justify-center rounded-lg bg-brand text-xs font-semibold text-white">{LABELS.role[role][0]}</div>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-medium">{name}</div>
            <div className="text-[11px] text-muted-foreground">{LABELS.role[role]} workspace</div>
          </div>
        </div>
      ) : null}
      <div className={cn('flex-1 overflow-y-auto py-4', collapsed ? 'px-3' : 'px-3')}>
        <NavList role={role} collapsed={collapsed} />
      </div>
      <div className={cn('flex items-center border-t py-3', collapsed ? 'justify-center px-2' : 'justify-between px-4')}>
        {!collapsed ? <span className="text-[11px] leading-relaxed text-muted-foreground">SET 312 · Group 2 · Project 8</span> : null}
        <button
          type="button"
          onClick={() => {
            setCollapsed((c) => {
              setSidebarCookie(!c);
              return !c;
            });
          }}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          {collapsed ? <PanelLeftOpen className="size-4 rtl:rotate-180" /> : <PanelLeftClose className="size-4 rtl:rotate-180" />}
        </button>
      </div>
    </aside>
  );
}

export function MobileNav({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="inline-flex size-9 items-center justify-center rounded-lg hover:bg-secondary lg:hidden" aria-label="Open navigation">
        <Menu className="size-5" />
      </DialogTrigger>
      <SheetContent aria-describedby={undefined}>
        <DialogTitle className="sr-only">Navigation</DialogTitle>
        <div className="flex h-16 items-center border-b px-5">
          <Logo />
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          <NavList role={role} onNavigate={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Dialog>
  );
}

/** "Workspace › Section" crumb derived from the navigation, shown in the top bar. */
export function Breadcrumbs({ role }: { role: Role }) {
  const activeHref = useActiveHref(role);
  const pathname = usePathname();
  const item = navItems(role).find((i) => i.href === activeHref);
  const deeper = item && pathname !== item.href;
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground md:flex">
      <span>{LABELS.role[role]}</span>
      {item ? (
        <>
          <ChevronRight className="size-3.5 shrink-0 rtl:rotate-180" />
          {deeper ? (
            <Link href={item.href} className="truncate hover:text-foreground">
              {item.label}
            </Link>
          ) : (
            <span className="truncate font-medium text-foreground">{item.label}</span>
          )}
        </>
      ) : null}
      {deeper ? (
        <>
          <ChevronRight className="size-3.5 shrink-0 rtl:rotate-180" />
          <span className="truncate font-medium text-foreground">Details</span>
        </>
      ) : null}
    </nav>
  );
}
