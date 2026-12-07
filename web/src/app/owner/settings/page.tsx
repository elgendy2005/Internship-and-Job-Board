import { getSettings } from '@ijb/api/domain';
import type { Metadata } from 'next';
import { DefinitionList, PageHeader, Section } from '@/components/app/page';
import { SettingsForm } from '@/features/owner/settings-form';
import { env } from '@/lib/env';
import { getServiceContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Settings' };

export default async function Settings() {
  await getServiceContext();
  const settings = await getSettings();
  return (
    <>
      <PageHeader title="Platform settings" description="Access policy and university recognition. Changes are audited." />
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Section title="General">
          <div className="p-5">
            <SettingsForm initial={settings} />
          </div>
        </Section>
        <Section title="Deployment (read-only)" description="Set through environment variables on the server.">
          <div className="p-5">
            <DefinitionList
              items={[
                { label: 'Platform timezone', value: env.PLATFORM_TIMEZONE },
                { label: 'Main site', value: env.WEB_URL },
                { label: 'Changelog site', value: env.CHANGELOG_URL },
                { label: 'Google sign-in', value: env.AUTH_GOOGLE_ID ? 'Configured' : 'Not configured' },
                { label: 'Initial owner', value: env.INITIAL_OWNER_EMAIL ? 'Configured' : 'Not set' },
              ]}
            />
          </div>
        </Section>
      </div>
    </>
  );
}
