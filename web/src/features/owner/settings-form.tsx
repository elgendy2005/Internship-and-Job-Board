'use client';

import type { StudentAccessPolicy } from '@ijb/shared';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import { updateSettingsAction } from './actions';

export function SettingsForm({ initial }: { initial: { platformName: string; studentAccessPolicy: StudentAccessPolicy; universityDomains: { domain: string; name: string }[] } }) {
  const router = useRouter();
  const [name, setName] = useState(initial.platformName);
  const [policy, setPolicy] = useState<StudentAccessPolicy>(initial.studentAccessPolicy);
  const [domains, setDomains] = useState(initial.universityDomains);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, start] = useTransition();
  return (
    <form
      className="flex max-w-2xl flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await updateSettingsAction({ platformName: name, studentAccessPolicy: policy, universityDomains: domains.filter((d) => d.domain || d.name) });
          if (r.ok) {
            toast.success(r.message);
            setErrors({});
            router.refresh();
          } else {
            setErrors(r.fieldErrors ?? {});
            toast.error(r.error);
          }
        });
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="platformName">Platform name</Label>
        <Input id="platformName" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="policy">Who may sign in as a student</Label>
        <NativeSelect id="policy" value={policy} onChange={(e) => setPolicy(e.target.value as StudentAccessPolicy)}>
          <option value="ANY_ACCOUNT">Any Google account</option>
          <option value="VERIFIED_EMAIL">Only Google accounts with a verified email</option>
          <option value="UNIVERSITY_EMAIL">Only verified university emails (domains below)</option>
        </NativeSelect>
        <p className="text-xs text-muted-foreground">Recruiters, Career Office administrators and Owners are not affected by this policy.</p>
      </div>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-[13px] font-medium">University domains</legend>
        <p className="text-xs text-muted-foreground">
          A verified email on these domains shows a university badge (e.g. ecu.edu.eg). The badge is informational and never grants a privileged role.
        </p>
        {domains.map((d, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
            <Input aria-label={`Domain ${i + 1}`} value={d.domain} placeholder="ecu.edu.eg" onChange={(e) => setDomains(domains.map((x, j) => (j === i ? { ...x, domain: e.target.value } : x)))} />
            <Input aria-label={`University ${i + 1}`} value={d.name} placeholder="Egyptian Chinese University" onChange={(e) => setDomains(domains.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
            <Button type="button" variant="ghost" size="icon" aria-label={`Remove domain ${i + 1}`} onClick={() => setDomains(domains.filter((_, j) => j !== i))}>
              <Trash2 />
            </Button>
          </div>
        ))}
        {Object.entries(errors)
          .filter(([k]) => k.startsWith('universityDomains'))
          .map(([k, v]) => (
            <p key={k} className="text-[13px] text-destructive">
              {v[0]}
            </p>
          ))}
        <div>
          <Button type="button" variant="outline" size="sm" onClick={() => setDomains([...domains, { domain: '', name: '' }])}>
            <Plus /> Add domain
          </Button>
        </div>
      </fieldset>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null} Save settings
        </Button>
      </div>
    </form>
  );
}
