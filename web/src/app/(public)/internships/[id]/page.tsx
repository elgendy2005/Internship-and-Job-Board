import { isDomainError } from '@ijb/shared';
import { connectDb, User } from '@ijb/api/database';
import { getPublicInternship, makeContext, myApplicationFor } from '@ijb/api/domain';
import { ChevronLeft, Info } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { StatusBadge } from '@/components/app/badges';
import { buttonVariants } from '@/components/ui/button';
import { ApplyForm } from '@/features/applications/apply-form';
import { DeadlineLabel } from '@/features/internships/internship-card';
import { InternshipDetails } from '@/features/internships/internship-details';
import { getActor } from '@/lib/session';

export const dynamic = 'force-dynamic';

type Params = Promise<{ id: string }>;

async function load(id: string) {
  await connectDb();
  try {
    return await getPublicInternship(id);
  } catch (e) {
    if (isDomainError(e) && e.code === 'NOT_FOUND') notFound(); // IJB-10: non-approved postings are "not found"
    throw e;
  }
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  try {
    await connectDb();
    const i = await getPublicInternship(id);
    return { title: `${i.title} at ${i.company.name}`, description: i.description.slice(0, 160) };
  } catch {
    return { title: 'Internship not found' };
  }
}

export default async function InternshipPage({ params }: { params: Params }) {
  const { id } = await params;
  const internship = await load(id);
  const actor = await getActor();
  const existing = actor ? await myApplicationFor(makeContext(actor), id) : null;
  const defaultCv = actor?.role === 'STUDENT' ? (await User.findById(actor.id, { defaultCvUrl: 1 }).lean())?.defaultCvUrl : null;

  return (
    <div className="container-page py-10">
      <Link href="/internships" className="mb-6 inline-flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-3.5 rtl:rotate-180" /> All internships
      </Link>
      <div className="grid gap-10 lg:grid-cols-[1fr_340px]">
        <InternshipDetails internship={internship} />
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-xl border bg-card p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold">Apply</h2>
              <DeadlineLabel internship={internship} />
            </div>
            {existing ? (
              <div className="flex flex-col gap-3" data-testid="already-applied">
                <p className="text-sm text-muted-foreground">You have already applied to this internship.</p>
                <div className="flex items-center justify-between">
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
                <Link href={`/login?callbackUrl=${encodeURIComponent(`/internships/${id}`)}`} className={buttonVariants()}>
                  Sign in to apply
                </Link>
              </div>
            ) : actor.role === 'STUDENT' ? (
              <ApplyForm internshipId={id} defaultCvUrl={defaultCv} />
            ) : (
              <p className="flex gap-2 text-sm text-muted-foreground">
                <Info className="mt-0.5 size-4 shrink-0" /> You are signed in as staff. Only student accounts can apply.
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
