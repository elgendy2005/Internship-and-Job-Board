import type { ChangelogEntryView } from '@ijb/shared';
import { Plus, ScrollText } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge, WorkStatusBadge } from '@/components/app/badges';
import { EmptyState, PageHeader } from '@/components/app/page';
import { buttonVariants } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { env } from '@/lib/env';
import { load } from '@/lib/api/server';
import { formatCalendarDate } from '@/lib/utils';

export const metadata: Metadata = { title: 'Changelog entries' };

export default async function ChangelogEntries() {
  const entries = await load<ChangelogEntryView[]>('/owner/journey/entries');
  return (
    <>
      <PageHeader
        title="Development journey"
        description="Entries for the public changelog site. Drafts and archived entries and their screenshots are never public."
        actions={
          <>
            <a href={env.CHANGELOG_URL} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'outline' })}>
              View site
            </a>
            <Link href="/owner/changelog/new" className={buttonVariants()}>
              <Plus /> New entry
            </Link>
          </>
        }
      />
      {entries.length ? (
        <div className="overflow-hidden rounded-2xl border bg-card shadow-soft">
          <Table data-testid="changelog-table">
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>Entry</TableHead>
                <TableHead className="hidden md:table-cell">Date</TableHead>
                <TableHead className="hidden sm:table-cell">Work</TableHead>
                <TableHead>Visibility</TableHead>
                <TableHead className="hidden lg:table-cell">Images</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="font-mono text-xs text-muted-foreground">{String(e.chapter).padStart(2, '0')}</TableCell>
                  <TableCell>
                    <Link href={`/owner/changelog/${e.id}`} className="font-medium hover:text-primary">
                      {e.title}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {e.storyIds.join(', ') || 'no story'} · {e.origin === 'static' ? 'from content/' : 'CMS'}
                    </p>
                  </TableCell>
                  <TableCell className="hidden md:table-cell tabular">
                    {formatCalendarDate(e.date)}
                    {e.dateIsVerified ? null : <span className="block text-[11px] text-muted-foreground">unverified</span>}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <WorkStatusBadge status={e.workStatus} />
                  </TableCell>
                  <TableCell>
                    <Badge tone={e.publishState === 'published' ? 'success' : e.publishState === 'archived' ? 'neutral' : 'warn'}>{e.publishState}</Badge>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell tabular">{e.images.length}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyState icon={ScrollText} title="No entries yet" description="Run npm run changelog:import to load the verified static entries, or create one." />
      )}
    </>
  );
}
