import { isDomainError } from '@ijb/shared';
import { getEntryForEdit, listTeamMembers } from '@ijb/api/domain';
import { notFound } from 'next/navigation';
import { Badge, WorkStatusBadge } from '@/components/app/badges';
import { PageHeader, Section } from '@/components/app/page';
import { ContributorsEditor, PublishControls } from '@/features/changelog/entry-controls';
import { EntryForm } from '@/features/changelog/entry-form';
import { ImageManager } from '@/features/changelog/image-manager';
import { env } from '@/lib/env';
import { getServiceContext } from '@/lib/session';

export default async function EditEntry({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getServiceContext();
  const [e, members] = await Promise.all([
    getEntryForEdit(ctx, id).catch((err) => {
      if (isDomainError(err) && err.code === 'NOT_FOUND') notFound();
      throw err;
    }),
    listTeamMembers(),
  ]);
  return (
    <>
      <PageHeader
        back={{ href: '/owner/changelog', label: 'Changelog entries' }}
        eyebrow={`Chapter ${String(e.chapter).padStart(2, '0')} · Sprint ${e.sprint}`}
        title={
          <span className="inline-flex flex-wrap items-center gap-3">
            {e.title} <WorkStatusBadge status={e.workStatus} />
            <Badge tone={e.publishState === 'published' ? 'success' : 'warn'}>{e.publishState}</Badge>
          </span>
        }
        actions={<PublishControls id={e.id} state={e.publishState} imageCount={e.images.length} />}
      />
      <div className="flex flex-col gap-6">
        <Section title="Screenshots" description="Stored in the storage adapter. Only metadata is kept in MongoDB.">
          <div className="p-5">
            <ImageManager entryId={e.id} images={e.images} changelogUrl={env.CHANGELOG_URL} />
          </div>
        </Section>
        <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
          <Section title="Content">
            <div className="p-5">
              <EntryForm
                id={e.id}
                initial={{
                  slug: e.slug,
                  chapter: e.chapter,
                  title: e.title,
                  tagline: e.tagline,
                  date: e.date,
                  dateIsVerified: e.dateIsVerified,
                  sprint: e.sprint,
                  category: e.category,
                  summary: e.summary,
                  problem: e.problem,
                  implementation: e.implementation,
                  technical: e.technical,
                  collaboration: e.collaboration,
                  testing: e.testing,
                  storyIds: e.storyIds,
                  workStatus: e.workStatus,
                  links: e.links.map((l) => ({ kind: l.kind as 'pr', label: l.label, url: l.url })),
                }}
              />
            </div>
          </Section>
          <Section title="Verified contributors">
            <div className="p-5">
              <ContributorsEditor id={e.id} members={members} initial={e.contributors.map((c) => ({ memberId: c.memberId, contribution: c.contribution }))} />
            </div>
          </Section>
        </div>
      </div>
    </>
  );
}
