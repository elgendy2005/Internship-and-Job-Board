import { LABELS, type ApplicationStatus, type InternshipStatus, type Role, type WorkStatus } from '@ijb/shared';
import { cn } from '@/lib/utils';

const dot: Record<string, string> = {
  PENDING: 'bg-status-pending',
  APPROVED: 'bg-status-approved',
  REJECTED: 'bg-status-rejected',
  APPLIED: 'bg-status-applied',
  SHORTLISTED: 'bg-status-shortlisted',
  INTERVIEW: 'bg-status-interview',
  OFFER: 'bg-status-offer',
};

/** Status tints mix the status hue into transparency, so they read well on light and dark cards. */
const tint: Record<string, string> = {
  PENDING: 'bg-status-pending/12 text-[color-mix(in_oklch,var(--status-pending)_70%,var(--foreground))] border-status-pending/25',
  APPROVED: 'bg-status-approved/12 text-[color-mix(in_oklch,var(--status-approved)_70%,var(--foreground))] border-status-approved/25',
  REJECTED: 'bg-status-rejected/12 text-[color-mix(in_oklch,var(--status-rejected)_75%,var(--foreground))] border-status-rejected/25',
  APPLIED: 'bg-status-applied/12 text-[color-mix(in_oklch,var(--status-applied)_60%,var(--foreground))] border-status-applied/25',
  SHORTLISTED: 'bg-status-shortlisted/12 text-[color-mix(in_oklch,var(--status-shortlisted)_70%,var(--foreground))] border-status-shortlisted/25',
  INTERVIEW: 'bg-status-interview/12 text-[color-mix(in_oklch,var(--status-interview)_70%,var(--foreground))] border-status-interview/25',
  OFFER: 'bg-status-offer/12 text-[color-mix(in_oklch,var(--status-offer)_70%,var(--foreground))] border-status-offer/25',
};

export function Badge({ className, children, tone = 'neutral' }: { className?: string; children: React.ReactNode; tone?: 'neutral' | 'accent' | 'warn' | 'danger' | 'success' }) {
  const tones = {
    neutral: 'border-border bg-secondary text-secondary-foreground',
    accent: 'border-primary/20 bg-accent text-accent-foreground',
    warn: tint.PENDING,
    danger: tint.REJECTED,
    success: tint.APPROVED,
  } as const;
  return (
    <span className={cn('inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium', tones[tone], className)}>
      {children}
    </span>
  );
}

export function StatusBadge({ status, className }: { status: InternshipStatus | ApplicationStatus; className?: string }) {
  const label =
    (LABELS.internshipStatus as Record<string, string>)[status] ?? (LABELS.applicationStatus as Record<string, string>)[status] ?? status;
  return (
    <span
      data-status={status}
      className={cn('inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium', tint[status] ?? 'bg-secondary', className)}
    >
      <span aria-hidden className={cn('size-1.5 rounded-full', dot[status] ?? 'bg-muted-foreground')} />
      {label}
    </span>
  );
}

export function RoleBadge({ role }: { role: Role }) {
  const tone = role === 'OWNER' ? 'danger' : role === 'CAREER_OFFICE' ? 'warn' : role === 'RECRUITER' ? 'accent' : 'neutral';
  return <Badge tone={tone}>{LABELS.role[role]}</Badge>;
}

export function WorkStatusBadge({ status }: { status: WorkStatus }) {
  const tone = status === 'verified' ? 'success' : status === 'completed' ? 'accent' : status === 'in_progress' ? 'warn' : 'neutral';
  return <Badge tone={tone}>{LABELS.workStatus[status]}</Badge>;
}
