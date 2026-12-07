import type { Metadata } from 'next';
import { PageHeader } from '@/components/app/page';
import { EntryForm } from '@/features/changelog/entry-form';


export const metadata: Metadata = { title: 'New changelog entry' };

export default async function NewEntry() {
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <PageHeader back={{ href: '/owner/changelog', label: 'Changelog entries' }} title="New entry" description="Entries start as drafts. Add screenshots after creating the draft." />
      <div className="rounded-2xl border bg-card p-5 shadow-soft sm:p-8">
        <EntryForm
          initial={{ slug: '', chapter: 1, title: '', tagline: '', date: today, dateIsVerified: true, sprint: 1, category: 'feature', summary: '', problem: '', implementation: '', technical: '', collaboration: '', testing: '', storyIds: [], workStatus: 'in_progress', links: [] }}
        />
      </div>
    </>
  );
}
