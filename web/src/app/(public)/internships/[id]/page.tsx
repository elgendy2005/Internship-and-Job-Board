import type { InternshipView, InternshipViewerState, OwnProfile } from '@ijb/shared';
import { ChevronLeft, Info, ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { StatusBadge } from '@/components/app/badges';
import { buttonVariants } from '@/components/ui/button';
import { ApplyForm } from '@/features/applications/apply-form';
import { DeadlineLabel } from '@/features/internships/internship-card';
import { InternshipDetails } from '@/features/internships/internship-details';
import { SaveButton } from '@/features/internships/save-button';
import { api, getActor, load } from '@/lib/api/server';

export const dynamic = 'force-dynamic';

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  try {
    const i = await api<InternshipView>(`/internships/${encodeURIComponent(id)}`);
    return { title: `${i.title} at ${i.company.name}`, description: i.description.slice(0, 160) };
  } catch {
    return { title: 'Internship not found' };
  }
}

export default async function InternshipPage({ params }: { params: Params }) {
  const { id } = await params;
  // IJB-10: the API answers 404 for anything that is not approved, which renders not-found here.
  const [internship, actor] = await Promise.all([load<InternshipView>(`/internships/${encodeURIComponent(id)}`), getActor()]);
  const isStudent = actor?.role === 'STUDENT';
  const [viewer, profile] = isStudent
    ? await Promise.all([
        api<InternshipViewerState>(`/internships/${encodeURIComponent(id)}/viewer`),
        api<OwnProfile>('/me/profile').catch(() => null),
      ])
    : [{ application: null, saved: false } as InternshipViewerState, null];
  const existing = viewer.application;

  return (
    <div className="relative">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 bg-gradient-to-b from-accent/60 to-transparent" />
      <div className="container-page py-10">
        <div className="mb-8 flex items-center justify-between gap-3">
          <Link href="/internships" className="inline-flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-3.5 rtl:rotate-180" /> All internships
          </Link>
          {isStudent ? <SaveButton internshipId={id} saved={viewer.saved} withLabel /> : null}
        </div>
        <div className="grid gap-10 lg:grid-cols-[1fr_360px]">
          <InternshipDetails internship={internship} />
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="ring-gradient relative overflow-hidden rounded-2xl border bg-card p-6 shadow-lift">
              <div aria-hidden className="pointer-events-none absolute -end-16 -top-16 size-40 rounded-full bg-glow blur-2xl" />
              <div className="relative mb-5 flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold">Apply</h2>
                <DeadlineLabel internship={internship} />
              </div>
              <div className="relative">
                {existing ? (
                  <div className="flex flex-col gap-3" data-testid="already-applied">
                    <p className="text-sm text-muted-foreground">You have already applied to this internship.</p>
                    <div className="flex items-center justify-between rounded-xl bg-secondary/60 px-3 py-2.5">
                      <span className="text-sm">Current status</span>
                      <StatusBadge status={existing.status} />
                    </div>
                    <Link href={`/student/applications/${existing.id}`} className={buttonVariants({ variant: 'outline' })}>
                      View application
                    </Link>
                  </div>
                ) : !internship.acceptingApplications ? (
                  <p className="flex gap-2 text-sm text-muted-foreground">
                    <Info className="mt-0.5 size-4 shrink-0" /> Applications for this internship are closed.
                  </p>
                ) : !actor ? (
                  <div className="flex flex-col gap-3">
                    <p className="text-sm text-muted-foreground">Sign in with your Google account to apply with a CV link.</p>
                    <Link href={`/login?callbackUrl=${encodeURIComponent(`/internships/${id}`)}`} className={buttonVariants({ variant: 'brand' })}>
                      Sign in to apply
                    </Link>
                  </div>
                ) : isStudent ? (
                  <ApplyForm internshipId={id} defaultCvUrl={profile?.defaultCvUrl ?? null} />
                ) : (
                  <p className="flex gap-2 text-sm text-muted-foreground">
                    <Info className="mt-0.5 size-4 shrink-0" /> You are signed in as staff. Only student accounts can apply.
                  </p>
                )}
              </div>
              <p className="relative mt-5 flex items-center gap-1.5 border-t pt-4 text-xs text-muted-foreground">
                <ShieldCheck className="size-3.5 text-status-approved" /> Reviewed by {internship.careerOffice?.name ?? 'a Career Office'}
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
