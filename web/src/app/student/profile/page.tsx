import { getOwnProfile } from '@ijb/api/domain';
import type { Metadata } from 'next';
import { Badge, RoleBadge } from '@/components/app/badges';
import { PageHeader, Section } from '@/components/app/page';
import { Avatar } from '@/components/ui/misc';
import { ProfileForm } from '@/features/profile/profile-form';
import { getServiceContext } from '@/lib/session';
import { formatDate } from '@/lib/utils';

export const metadata: Metadata = { title: 'Profile' };

export default async function ProfilePage() {
  const profile = await getOwnProfile(await getServiceContext());
  return (
    <>
      <PageHeader title="Profile" description="Your name and default CV link. Your email and role are managed by your sign-in and the platform." />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Section title="Personal details">
          <div className="p-5">
            <ProfileForm initial={{ name: profile.name, headline: profile.headline, defaultCvUrl: profile.defaultCvUrl }} />
          </div>
        </Section>
        <Section title="Account">
          <div className="flex flex-col gap-4 p-5 text-sm">
            <div className="flex items-center gap-3">
              <Avatar name={profile.name} src={profile.image} className="size-11" />
              <div className="min-w-0">
                <p className="truncate font-medium">{profile.name}</p>
                <p className="truncate text-muted-foreground">{profile.email}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <RoleBadge role={profile.role} />
              {profile.emailVerified ? <Badge tone="success">Email verified by Google</Badge> : <Badge tone="warn">Email not verified</Badge>}
              {profile.university ? <Badge tone="accent">{profile.university}</Badge> : null}
            </div>
            <p className="text-xs text-muted-foreground">Member since {formatDate(profile.createdAt)}</p>
          </div>
        </Section>
      </div>
    </>
  );
}
