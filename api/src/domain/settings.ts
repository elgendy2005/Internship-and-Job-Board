import { settingsSchema, type SettingsInput, type StudentAccessPolicy } from '@ijb/shared';
import { PlatformSettings } from '@ijb/api/database';
import { recordAudit } from './audit';
import { authorize, type ServiceContext } from './context';
import { parseInput } from './util';

export interface PlatformSettingsView {
  platformName: string;
  studentAccessPolicy: StudentAccessPolicy;
  universityDomains: { domain: string; name: string }[];
}

export async function getSettings(): Promise<PlatformSettingsView> {
  const doc = await PlatformSettings.findOneAndUpdate(
    { key: 'platform' },
    { $setOnInsert: { key: 'platform' } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  ).lean();
  return {
    platformName: doc!.platformName,
    studentAccessPolicy: doc!.studentAccessPolicy as StudentAccessPolicy,
    universityDomains: (doc!.universityDomains ?? []).map((d) => ({ domain: d.domain, name: d.name })),
  };
}

export async function updateSettings(ctx: ServiceContext, input: unknown): Promise<PlatformSettingsView> {
  const actor = authorize(ctx, 'settings:manage');
  const data: SettingsInput = parseInput(settingsSchema, input);
  await PlatformSettings.updateOne(
    { key: 'platform' },
    { $set: { ...data, updatedBy: actor.id } },
    { upsert: true },
  );
  await recordAudit(actor, {
    action: 'SETTINGS_UPDATED',
    targetType: 'PlatformSettings',
    summary: 'Platform settings updated',
    metadata: data as unknown as Record<string, unknown>,
  });
  return getSettings();
}
