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

export function Badge({ className, children, tone = 'neutral' }: { className?: string; children: React.ReactNode; tone?: 'neutral' | 'accent' | 'warn' | 'danger' | 'success' }) {
  const tones = {
    neutral: 'border-border bg-secondary text-secondary-foreground',
    accent: 'border-transparent bg-accent text-accent-foreground',
    warn: 'border-transparent bg-[color-mix(in_oklch,var(--status-pending)_16%,white)] text-[color-mix(in_oklch,var(--status-pending)_60%,black)]',
    danger: 'border-transparent bg-[color-mix(in_oklch,var(--status-rejected)_12%,white)] text-[color-mix(in_oklch,var(--status-rejected)_80%,black)]',
    success: 'border-transparent bg-[color-mix(in_oklch,var(--status-approved)_14%,white)] text-[color-mix(in_oklch,var(--status-approved)_65%,black)]',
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
      className={cn('inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border bg-card px-2.5 text-xs font-medium', className)}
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
