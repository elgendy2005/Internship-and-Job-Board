'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { updateProfileAction } from './actions';

export function ProfileForm({ initial }: { initial: { name: string; headline: string | null; defaultCvUrl: string | null } }) {
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, start] = useTransition();
  return (
    <form
      className="flex max-w-lg flex-col gap-4"
      action={(fd) =>
        start(async () => {
          const r = await updateProfileAction({
            name: String(fd.get('name') ?? ''),
            headline: String(fd.get('headline') ?? ''),
            defaultCvUrl: String(fd.get('defaultCvUrl') ?? ''),
          });
          if (r.ok) {
            setErrors({});
            toast.success('Profile saved');
          } else {
            setErrors(r.fieldErrors ?? {});
            toast.error(r.error);
          }
        })
      }
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="name">Full name</Label>
        <Input id="name" name="name" defaultValue={initial.name} required minLength={2} maxLength={120} aria-invalid={!!errors.name} />
        {errors.name ? <p className="text-[13px] text-destructive">{errors.name[0]}</p> : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="headline">Headline</Label>
        <Input id="headline" name="headline" defaultValue={initial.headline ?? ''} maxLength={160} placeholder="e.g. Third-year Computer Science student" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="defaultCvUrl">Default CV link</Label>
        <Input id="defaultCvUrl" name="defaultCvUrl" type="url" defaultValue={initial.defaultCvUrl ?? ''} placeholder="https://…" aria-invalid={!!errors.defaultCvUrl} />
        {errors.defaultCvUrl ? (
          <p className="text-[13px] text-destructive">{errors.defaultCvUrl[0]}</p>
        ) : (
          <p className="text-xs text-muted-foreground">Prefilled when you apply. You can still change it per application.</p>
        )}
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Save profile'}
        </Button>
      </div>
    </form>
  );
}
