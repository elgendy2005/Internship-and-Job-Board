import type { TeamMemberView } from '@ijb/shared';
import type { Metadata } from 'next';
import { EmptyState, PageHeader, Section } from '@/components/app/page';
import { TeamMemberForm } from '@/features/changelog/entry-controls';
import { load } from '@/lib/api/server';

export const metadata: Metadata = { title: 'Team members' };

export default async function Team() {
  const members = await load<TeamMemberView[]>('/owner/journey/team');
  return (
    <>
      <PageHeader title="Team members" description="Shown on the Development Journey site. Record Scrum role rotation with the sprint it took effect." />
      {members.length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {members.map((m) => (
            <Section key={m.id} title={m.name}>
              <div className="p-5">
                <TeamMemberForm member={m} />
              </div>
            </Section>
          ))}
        </div>
      ) : (
        <EmptyState title="No team members" description="Run npm run changelog:import to load the team from content/team.json." />
      )}
    </>
  );
}
