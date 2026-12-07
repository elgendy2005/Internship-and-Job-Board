import { CareerOffice, Company, connectDb, Internship } from '@ijb/api/database';
import { listFeaturedInternships } from '@ijb/api/domain';
import { ArrowRight, BadgeCheck, CalendarX2, Repeat2, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { InternshipCard } from '@/features/internships/internship-card';

export const dynamic = 'force-dynamic';

async function getLandingData() {
  await connectDb();
  const now = new Date();
  const [featured, openCount, companies, offices] = await Promise.all([
    listFeaturedInternships(6, now),
    Internship.countDocuments({ status: 'APPROVED', isOpen: true, deadlineAt: { $gte: now } }),
    Company.countDocuments({ status: 'ACTIVE' }),
    CareerOffice.countDocuments({ status: 'ACTIVE' }),
  ]);
  return { featured, openCount, companies, offices };
}

const STEPS = [
  { n: '01', title: 'Recruiters publish', body: 'Authorized company recruiters post internships with requirements, skills and a firm deadline.' },
  { n: '02', title: 'The Career Office reviews', body: 'Every posting is checked by a university Career Office before any student can see it.' },
  { n: '03', title: 'Students apply and track', body: 'Students apply once with a CV link and follow every status change in one place.' },
];

const RULES = [
  { icon: BadgeCheck, title: 'Approved postings only', body: 'Pending and rejected postings never reach students.' },
  { icon: CalendarX2, title: 'Deadlines are enforced', body: 'Applications close at the end of the deadline day, checked on the server.' },
  { icon: Repeat2, title: 'One application per posting', body: 'Duplicates are blocked by a unique database index, even under load.' },
  { icon: ShieldCheck, title: 'A rule-checked workflow', body: 'Applied → Shortlisted → Interview → Offer, or Rejected. Final means final.' },
];

export default async function LandingPage() {
  const { featured, openCount, companies, offices } = await getLandingData();
  return (
    <>
      <section className="relative overflow-hidden border-b">
        <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
        <div className="container-page relative grid gap-12 py-16 sm:py-24 lg:grid-cols-[1.25fr_1fr] lg:items-end">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">
              <span className="size-1.5 rounded-full bg-status-approved" /> Every listing is approved by a Career Office
            </p>
            <h1 className="max-w-2xl text-4xl font-semibold leading-[1.05] tracking-[-0.035em] text-balance sm:text-6xl">
              Internships you can trust, applications you can follow.
            </h1>
            <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-muted-foreground text-pretty">
              One place where companies publish opportunities, the university checks them, and students apply with a CV link and always know where they
              stand.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/internships" className={buttonVariants({ size: 'lg' })}>
                Browse internships <ArrowRight className="rtl:rotate-180" />
              </Link>
              <Link href="/login" className={buttonVariants({ size: 'lg', variant: 'outline' })}>
                Sign in with Google
              </Link>
            </div>
          </div>
          <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border bg-border">
            {[
              { label: 'Open internships', value: openCount },
              { label: 'Companies', value: companies },
              { label: 'Career offices', value: offices },
            ].map((s) => (
              <div key={s.label} className="bg-card p-5">
                <dt className="text-xs text-muted-foreground">{s.label}</dt>
                <dd className="mt-2 text-3xl font-semibold tracking-tight tabular">{s.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="container-page py-16">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Recently approved</h2>
            <p className="mt-1 text-sm text-muted-foreground">Fresh opportunities that are still open.</p>
          </div>
          <Link href="/internships" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
            View all <ArrowRight className="rtl:rotate-180" />
          </Link>
        </div>
        {featured.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((i) => (
              <InternshipCard key={i.id} internship={i} />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
            No open internships right now. New postings appear here as soon as a Career Office approves them.
          </div>
        )}
      </section>

      <section className="border-y bg-card">
        <div className="container-page grid gap-10 py-16 md:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.n}>
              <div className="font-mono text-xs text-primary">{s.n}</div>
              <h3 className="mt-3 text-lg font-semibold tracking-tight">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container-page py-16">
        <h2 className="text-xl font-semibold tracking-tight">Rules the platform enforces for you</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {RULES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-xl border p-5">
              <Icon className="size-5 text-primary" />
              <h3 className="mt-4 text-[15px] font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
