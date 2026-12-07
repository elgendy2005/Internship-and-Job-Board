import { INTERNSHIP_TYPES, LABELS, WORK_ARRANGEMENTS } from '@ijb/shared';
import { Application, connectDb } from '@ijb/api/database';
import { listActiveCompanyNames, searchInternships } from '@ijb/api/domain';
import { SearchX } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyState, Pagination } from '@/components/app/page';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import { InternshipCard } from '@/features/internships/internship-card';
import { getActor } from '@/lib/session';

export const metadata: Metadata = { title: 'Browse internships' };
export const dynamic = 'force-dynamic';

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function BrowseInternships({ searchParams }: { searchParams: SP }) {
  const raw = await searchParams;
  await connectDb();
  const [results, companies, actor] = await Promise.all([searchInternships(raw), listActiveCompanyNames(), getActor()]);
  const { params } = results;

  const appliedIds = new Set<string>();
  if (actor?.role === 'STUDENT' && results.items.length) {
    const apps = await Application.find({ studentId: actor.id, internshipId: { $in: results.items.map((i) => i.id) } }, { internshipId: 1 }).lean();
    for (const a of apps) appliedIds.add(String(a.internshipId));
  }

  const current: Record<string, string | undefined> = {
    q: params.q,
    company: params.company,
    location: params.location,
    type: params.type,
    arrangement: params.arrangement,
    skills: params.skills.join(', ') || undefined,
    sort: params.sort === 'newest' ? undefined : params.sort,
  };
  const hasFilters = Object.values(current).some(Boolean);

  return (
    <div className="container-page py-10">
      <div className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight">Internships</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Every listing below has been approved by a university Career Office.</p>
      </div>

      <form method="get" role="search" aria-label="Filter internships" className="mb-8 grid gap-3 rounded-xl border bg-card p-4 md:grid-cols-6">
        <div className="md:col-span-2">
          <Label htmlFor="q" className="sr-only">
            Keyword
          </Label>
          <Input id="q" name="q" defaultValue={params.q} placeholder="Search title, skills, description…" maxLength={100} />
        </div>
        <div>
          <Label htmlFor="company" className="sr-only">
            Company
          </Label>
          <NativeSelect id="company" name="company" defaultValue={params.company ?? ''}>
            <option value="">All companies</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor="location" className="sr-only">
            Location
          </Label>
          <Input id="location" name="location" defaultValue={params.location} placeholder="Location" maxLength={80} />
        </div>
        <div>
          <Label htmlFor="type" className="sr-only">
            Internship type
          </Label>
          <NativeSelect id="type" name="type" defaultValue={params.type ?? ''}>
            <option value="">Any type</option>
            {INTERNSHIP_TYPES.map((t) => (
              <option key={t} value={t}>
                {LABELS.internshipType[t]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor="arrangement" className="sr-only">
            Work arrangement
          </Label>
          <NativeSelect id="arrangement" name="arrangement" defaultValue={params.arrangement ?? ''}>
            <option value="">Any arrangement</option>
            {WORK_ARRANGEMENTS.map((w) => (
              <option key={w} value={w}>
                {LABELS.workArrangement[w]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="md:col-span-2">
          <Label htmlFor="skills" className="sr-only">
            Skills
          </Label>
          <Input id="skills" name="skills" defaultValue={params.skills.join(', ')} placeholder="Skills, comma separated (e.g. React, SQL)" maxLength={300} />
        </div>
        <div>
          <Label htmlFor="sort" className="sr-only">
            Sort by
          </Label>
          <NativeSelect id="sort" name="sort" defaultValue={params.sort}>
            <option value="newest">Newest first</option>
            <option value="deadline">Closing soonest</option>
            <option value="title">Title A–Z</option>
          </NativeSelect>
        </div>
        <div className="flex gap-2 md:col-span-3 md:justify-end">
          {hasFilters ? (
            <Link href="/internships" className={buttonVariants({ variant: 'ghost' })}>
              Clear
            </Link>
          ) : null}
          <Button type="submit">Apply filters</Button>
        </div>
      </form>

      {results.items.length ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {results.items.map((i) => (
              <InternshipCard key={i.id} internship={i} appliedStatus={appliedIds.has(i.id) ? 'APPLIED' : null} />
            ))}
          </div>
          <Pagination page={results.page} pageCount={results.pageCount} total={results.total} path="/internships" params={current} />
        </>
      ) : (
        <EmptyState
          icon={SearchX}
          title="No internships found"
          description={hasFilters ? 'Try removing a filter or searching for a broader keyword.' : 'New postings appear here once a Career Office approves them.'}
          action={
            hasFilters ? (
              <Link href="/internships" className={buttonVariants({ variant: 'outline' })}>
                Clear filters
              </Link>
            ) : null
          }
        />
      )}
    </div>
  );
}
