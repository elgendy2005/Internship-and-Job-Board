import type { PlatformSettingsView } from '@ijb/shared';
import type { Metadata } from 'next';
import { DefinitionList, PageHeader, Section } from '@/components/app/page';
import { SettingsForm } from '@/features/owner/settings-form';
import { env } from '@/lib/env';
import { getProviders, load } from '@/lib/api/server';

export const metadata: Metadata = { title: 'Settings' };

export default async function Settings() {
  const [settings, providers] = await Promise.all([load<PlatformSettingsView>('/owner/settings'), getProviders()]);
  return (
    <>
      <PageHeader title="Platform settings" description="Access policy and university recognition. Changes are audited." />
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Section title="General">
          <div className="p-5">
            <SettingsForm initial={settings} />
          </div>
        </Section>
        <Section title="Deployment (read-only)" description="Secrets live only on the API; this page shows what it reports.">
          <div className="p-5">
            <DefinitionList
              items={[
                { label: 'Platform timezone', value: env.PLATFORM_TIMEZONE },
                { label: 'API (server-side)', value: env.API_INTERNAL_URL },
                { label: 'Changelog site', value: env.CHANGELOG_URL },
                { label: 'Google sign-in', value: providers.google ? 'Configured on the API' : 'Not configured' },
                { label: 'Test sign-in', value: providers.testLogin ? 'Enabled (development only)' : 'Disabled' },
              ]}
            />
          </div>
        </Section>
      </div>
    </>
  );
}
