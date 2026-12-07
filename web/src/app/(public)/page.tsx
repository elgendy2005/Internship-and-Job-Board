import type { InternshipView, PublicStats } from '@ijb/shared';
import { ArrowRight, BadgeCheck, CalendarClock, Fingerprint, Repeat2, ScrollText, Sparkles, Workflow } from 'lucide-react';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { InternshipCard } from '@/features/internships/internship-card';
import { CountUp } from '@/features/landing/count-up';
import { RoleTabs } from '@/features/landing/role-tabs';
import { api } from '@/lib/api/server';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';

async function getLandingData() {
  const [featured, stats] = await Promise.all([
    api<InternshipView[]>('/internships/featured', { query: { limit: 6 } }).catch(() => [] as InternshipView[]),
    api<PublicStats>('/stats/public').catch(() => null),
  ]);
  return { featured, stats };
}

const PIPELINE = [
  { label: 'Applied', tone: 'bg-status-applied' },
  { label: 'Shortlisted', tone: 'bg-status-shortlisted' },
  { label: 'Interview', tone: 'bg-status-interview' },
  { label: 'Offer', tone: 'bg-status-offer' },
];

/** Illustration of how tracking works. It shows the workflow, not anyone's data. */
function PipelineIllustration({ sample }: { sample?: InternshipView }) {
  return (
    <div className="relative mx-auto w-full max-w-md animate-float">
      <div aria-hidden className="absolute -inset-6 rounded-[2rem] bg-glow blur-3xl" />
      <div className="ring-gradient relative rounded-3xl border bg-card/90 p-5 shadow-lift backdrop-blur">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">How tracking works</p>
          <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-foreground">Live status</span>
        </div>
        <p className="mt-3 text-base font-semibold tracking-tight">{sample?.title ?? 'Your application'}</p>
        <p className="text-sm text-muted-foreground">{sample?.company.name ?? 'Any approved company'}</p>
        <ol className="mt-5 space-y-3">
          {PIPELINE.map((s, i) => (
            <li key={s.label} className="flex items-center gap-3">
              <span className={cn('flex size-7 items-center justify-center rounded-full text-[11px] font-semibold text-white', s.tone)}>{i + 1}</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
                <div className={cn('h-full rounded-full', s.tone)} style={{ width: `${100 - i * 22}%` }} />
              </div>
              <span className="w-20 text-end text-xs text-muted-foreground">{s.label}</span>
            </li>
          ))}
        </ol>
        <p className="mt-5 rounded-xl bg-secondary/70 px-3 py-2 text-xs text-muted-foreground">Every change is recorded with who made it and when.</p>
      </div>
    </div>
  );
}

const FEATURES = [
  {
    icon: BadgeCheck,
    title: 'Approved postings only',
    body: 'A university Career Office reviews every posting before any student can see it. Pending and rejected postings never leak.',
    className: 'lg:col-span-2',
  },
  { icon: CalendarClock, title: 'Deadlines are enforced', body: 'Applications close at the end of the deadline day in Cairo time, checked on the server.' },
  { icon: Repeat2, title: 'One application per posting', body: 'Duplicates are blocked by a unique database index, even under load.' },
  {
    icon: Workflow,
    title: 'A rule-checked workflow',
    body: 'Applied → Shortlisted → Interview → Offer, or Rejected. Invalid jumps are refused and final states stay final.',
    className: 'lg:col-span-2',
  },
  { icon: Fingerprint, title: 'Server-side roles', body: 'Roles come from trusted rules and are re-checked by the API on every request.' },
  { icon: ScrollText, title: 'Full audit trail', body: 'Approvals, role changes and status updates are all logged for the Owner.' },
];

export default async function LandingPage() {
  const { featured, stats } = await getLandingData();
  const numbers = stats
    ? [
        { label: 'Open internships', value: stats.openInternships },
        { label: 'Companies', value: stats.companies },
        { label: 'Career offices', value: stats.careerOffices },
        { label: 'Applications tracked', value: stats.applications },
      ]
    : [];

  return (
    <>
      {/* ---- hero ---- */}
      <section className="relative overflow-hidden border-b">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          <div className="bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_25%,transparent_70%)]" />
          <div className="absolute -top-40 left-[8%] size-[520px] animate-aurora rounded-full bg-primary/25 blur-[110px]" />
          <div className="absolute -top-24 right-[4%] size-[440px] animate-aurora rounded-full bg-brand-2/20 blur-[110px] [animation-delay:-6s]" />
          <div className="absolute top-60 left-[40%] size-[360px] animate-aurora rounded-full bg-brand-3/20 blur-[100px] [animation-delay:-12s]" />
        </div>
        <div className="container-page grid gap-14 py-16 sm:py-24 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div className="animate-in fade-in-0 slide-in-from-bottom-3 duration-700">
            <p className="mb-6 inline-flex items-center gap-2 rounded-full border bg-card/80 px-3 py-1 text-xs font-medium text-muted-foreground shadow-soft backdrop-blur">
              <Sparkles className="size-3.5 text-primary" /> Every listing is approved by a Career Office
            </p>
            <h1 className="max-w-2xl text-[42px] font-semibold leading-[1.02] tracking-[-0.04em] text-balance sm:text-6xl lg:text-[68px]">
              Internships you can <span className="text-brand">trust</span>. Applications you can <span className="text-brand">follow</span>.
            </h1>
            <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-muted-foreground text-pretty">
              Companies publish opportunities, the university checks them, and students apply with a CV link and always know where they stand.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/internships" className={buttonVariants({ size: 'lg', variant: 'brand' })}>
                Browse internships <ArrowRight className="rtl:rotate-180" />
              </Link>
              <Link href="/login" className={buttonVariants({ size: 'lg', variant: 'outline' })}>
                Sign in with Google
              </Link>
            </div>
          </div>
          <div className="animate-in fade-in-0 zoom-in-95 duration-700">
            <PipelineIllustration sample={featured[0]} />
          </div>
        </div>
        {numbers.length ? (
          <div className="container-page pb-16">
            <dl className="grid grid-cols-2 overflow-hidden rounded-2xl border bg-card/80 shadow-soft backdrop-blur md:grid-cols-4">
              {numbers.map((s, i) => (
                <div key={s.label} className={cn('p-6', i > 0 && 'border-s', i === 2 && 'max-md:border-s-0 max-md:border-t', i === 3 && 'max-md:border-t')}>
                  <dt className="text-xs font-medium text-muted-foreground">{s.label}</dt>
                  <dd className="mt-2 text-4xl font-semibold tracking-tight tabular">
                    <CountUp value={s.value} />
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-center text-xs text-muted-foreground">Live numbers from the platform database.</p>
          </div>
        ) : null}
      </section>

      {/* ---- featured ---- */}
      <section className="container-page py-20">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Fresh opportunities</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">Recently approved</h2>
            <p className="mt-2 text-muted-foreground">Still open, reviewed by a Career Office.</p>
          </div>
          <Link href="/internships" className={buttonVariants({ variant: 'outline' })}>
            View all internships <ArrowRight className="rtl:rotate-180" />
          </Link>
        </div>
        {featured.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((i) => (
              <InternshipCard key={i.id} internship={i} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed p-12 text-center text-sm text-muted-foreground">
            No open internships right now. New postings appear here as soon as a Career Office approves them.
          </div>
        )}
      </section>

      {/* ---- bento ---- */}
      <section className="border-y bg-secondary/30">
        <div className="container-page py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Built-in guarantees</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-balance">Rules the platform enforces for everyone</h2>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, title, body, className }) => (
              <div
                key={title}
                className={cn('group relative overflow-hidden rounded-2xl border bg-card p-6 shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift', className)}
              >
                <div aria-hidden className="pointer-events-none absolute -end-16 -top-16 size-40 rounded-full bg-glow opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-100" />
                <span className="relative flex size-10 items-center justify-center rounded-xl bg-brand text-white shadow-[0_8px_20px_-8px_var(--glow)]">
                  <Icon className="size-5" />
                </span>
                <h3 className="relative mt-5 text-base font-semibold">{title}</h3>
                <p className="relative mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---- how it works ---- */}
      <section className="container-page py-20">
        <div className="mb-10 max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">How it works</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight">One platform, four roles</h2>
          <p className="mt-2 text-muted-foreground">Each person sees exactly what their role allows, and the API checks it again on every request.</p>
        </div>
        <RoleTabs />
      </section>

      {/* ---- CTA ---- */}
      <section className="container-page pb-24">
        <div className="relative overflow-hidden rounded-3xl bg-brand px-8 py-14 text-white shadow-lift sm:px-14">
          <div aria-hidden className="bg-grid pointer-events-none absolute inset-0 opacity-20 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight text-balance">Ready for your next internship?</h2>
              <p className="mt-2 max-w-lg text-white/80">Sign in with Google and apply in under a minute.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/login" className={cn(buttonVariants({ size: 'lg' }), 'bg-white text-[oklch(0.3_0.1_277)] hover:bg-white/90')}>
                Get started <ArrowRight className="rtl:rotate-180" />
              </Link>
              <Link href="/internships" className={cn(buttonVariants({ size: 'lg', variant: 'ghost' }), 'text-white hover:bg-white/10')}>
                Browse first
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
