'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { applySchema } from '@ijb/shared';
import { CheckCircle2, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { applyAction } from './actions';

type Values = z.input<typeof applySchema>;

/** IJB-19: apply with a CV link. The server re-validates everything (URL, deadline, duplicates). */
export function ApplyForm({ internshipId, defaultCvUrl }: { internshipId: string; defaultCvUrl?: string | null }) {
  const [done, setDone] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(applySchema),
    defaultValues: { internshipId, cvUrl: defaultCvUrl ?? '' },
  });

  async function onSubmit(values: Values) {
    const r = await applyAction({ internshipId, cvUrl: values.cvUrl });
    if (!r.ok) {
      if (r.fieldErrors?.cvUrl?.[0]) form.setError('cvUrl', { message: r.fieldErrors.cvUrl[0] });
      toast.error(r.error);
      return;
    }
    toast.success('Application submitted');
    setDone(r.applicationId ?? '');
  }

  if (done !== null) {
    return (
      <div className="rounded-lg border border-status-approved/30 bg-[color-mix(in_oklch,var(--status-approved)_8%,white)] p-4" role="status" data-testid="apply-success">
        <div className="flex items-center gap-2 text-sm font-medium">
          <CheckCircle2 className="size-4 text-status-approved" /> Application submitted
        </div>
        <p className="mt-1 text-sm text-muted-foreground">You can follow its status from your applications page.</p>
        <Link href={done ? `/student/applications/${done}` : '/student/applications'} className={`${buttonVariants({ variant: 'outline', size: 'sm' })} mt-3`}>
          Track application
        </Link>
      </div>
    );
  }

  const error = form.formState.errors.cvUrl?.message;
  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-3" data-testid="apply-form">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="cvUrl">Link to your CV</Label>
        <Input
          id="cvUrl"
          type="url"
          inputMode="url"
          autoComplete="url"
          placeholder="https://drive.google.com/…"
          aria-invalid={!!error}
          aria-describedby={error ? 'cvUrl-error' : 'cvUrl-hint'}
          {...form.register('cvUrl')}
        />
        {error ? (
          <p id="cvUrl-error" className="text-[13px] text-destructive">
            {error}
          </p>
        ) : (
          <p id="cvUrl-hint" className="text-xs text-muted-foreground">
            A public https:// link (Google Drive, OneDrive, personal site). Make sure recruiters can open it.
          </p>
        )}
      </div>
      <Button type="submit" disabled={form.formState.isSubmitting} className="w-full">
        {form.formState.isSubmitting ? <Loader2 className="animate-spin" /> : null} Submit application
      </Button>
    </form>
  );
}
