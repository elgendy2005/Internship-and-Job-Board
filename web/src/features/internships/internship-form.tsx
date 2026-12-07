'use client';

import {
  COMPENSATION_PERIODS,
  fieldErrorsOf,
  INTERNSHIP_TYPES,
  LABELS,
  makeInternshipSchema,
  todayInZone,
  WORK_ARRANGEMENTS,
} from '@ijb/shared';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { saveInternshipAction } from './actions';
import type { InternshipFormDefaults } from './form-defaults';

/** Convert the friendly form shape into the shared schema's input shape. */
function toPayload(v: InternshipFormDefaults) {
  return {
    title: v.title,
    description: v.description,
    location: v.location,
    workArrangement: v.workArrangement || undefined,
    type: v.type || undefined,
    skills: v.skillsText.split(',').map((s) => s.trim()).filter(Boolean),
    qualifications: v.qualificationsText.split('\n').map((s) => s.trim()).filter(Boolean),
    requirements: v.requirements,
    durationWeeks: v.durationWeeks,
    positions: v.positions,
    deadlineDate: v.deadlineDate,
    careerOfficeId: v.careerOfficeId,
    compensation: v.hasCompensation
      ? { amount: v.compensationAmount, currency: v.compensationCurrency, period: v.compensationPeriod }
      : null,
    links: v.links.filter((l) => l.label || l.url),
  };
}

/** Map schema field paths back onto form fields. */
const FIELD_MAP: Record<string, keyof InternshipFormDefaults> = {
  skills: 'skillsText',
  qualifications: 'qualificationsText',
  'compensation.amount': 'compensationAmount',
  'compensation.currency': 'compensationCurrency',
  'compensation.period': 'compensationPeriod',
};

function FieldError({ message, id }: { message?: string; id: string }) {
  return message ? (
    <p id={id} className="text-[13px] text-destructive">
      {message}
    </p>
  ) : null;
}

function Field({ label, htmlFor, hint, error, children, className }: { label: string; htmlFor: string; hint?: string; error?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? <FieldError id={`${htmlFor}-error`} message={error} /> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/**
 * IJB-6 / IJB-7: create or edit an internship posting. The browser validates with the
 * same Zod schema as the server for instant feedback. The server stays authoritative.
 */
export function InternshipForm({
  mode,
  internshipId,
  defaults,
  careerOffices,
  timeZone,
}: {
  mode: 'create' | 'edit';
  internshipId?: string;
  defaults: InternshipFormDefaults;
  careerOffices: { id: string; name: string; university: string }[];
  timeZone: string;
}) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<InternshipFormDefaults>({ defaultValues: defaults });
  const links = useFieldArray({ control: form.control, name: 'links' });
  const { errors, isSubmitting } = form.formState;
  const hasCompensation = useWatch({ control: form.control, name: 'hasCompensation' });
  const minDate = (() => {
    const today = todayInZone(new Date(), timeZone);
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  })();

  function applyErrors(fieldErrors: Record<string, string[]>) {
    for (const [path, messages] of Object.entries(fieldErrors)) {
      const key = (FIELD_MAP[path] ?? path.split('.')[0]) as keyof InternshipFormDefaults;
      if (key === '_form' as never) setFormError(messages[0] ?? null);
      else form.setError(key, { message: messages[0] });
    }
  }

  async function onSubmit(values: InternshipFormDefaults) {
    setFormError(null);
    form.clearErrors();
    const payload = toPayload(values);
    const local = makeInternshipSchema({ now: new Date(), timeZone }).safeParse(payload);
    if (!local.success) {
      applyErrors(fieldErrorsOf(local.error));
      toast.error('Please correct the highlighted fields.');
      return;
    }
    const r = await saveInternshipAction({ mode, internshipId, input: payload });
    if (!r.ok) {
      if (r.fieldErrors) applyErrors(r.fieldErrors);
      setFormError(r.error);
      toast.error(r.error);
      return;
    }
    toast.success(mode === 'create' ? 'Internship submitted for review' : 'Changes saved');
    router.push(`/recruiter/internships/${r.id}`);
    router.refresh();
  }

  const err = (k: keyof InternshipFormDefaults) => errors[k]?.message as string | undefined;
  const aria = (k: keyof InternshipFormDefaults) => ({ 'aria-invalid': !!errors[k], 'aria-describedby': errors[k] ? `${k}-error` : undefined });

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-8" data-testid="internship-form">
      {mode === 'edit' ? (
        <div className="rounded-lg border border-status-pending/40 bg-[color-mix(in_oklch,var(--status-pending)_8%,white)] px-4 py-3 text-sm">
          Saving changes to an approved or rejected posting sends it back to the Career Office for review.
        </div>
      ) : null}

      <fieldset className="grid gap-5 md:grid-cols-2">
        <legend className="mb-4 text-[15px] font-semibold">The role</legend>
        <Field label="Internship title" htmlFor="title" error={err('title')} className="md:col-span-2">
          <Input id="title" {...form.register('title')} {...aria('title')} placeholder="e.g. Backend Engineering Intern" maxLength={120} />
        </Field>
        <Field label="Description" htmlFor="description" error={err('description')} hint="What the intern will work on, the team and the learning goals." className="md:col-span-2">
          <Textarea id="description" rows={7} {...form.register('description')} {...aria('description')} maxLength={5000} />
        </Field>
        <Field label="Location" htmlFor="location" error={err('location')}>
          <Input id="location" {...form.register('location')} {...aria('location')} placeholder="City, Country" />
        </Field>
        <Field label="Work arrangement" htmlFor="workArrangement" error={err('workArrangement')}>
          <NativeSelect id="workArrangement" {...form.register('workArrangement')} {...aria('workArrangement')}>
            <option value="">Choose…</option>
            {WORK_ARRANGEMENTS.map((w) => (
              <option key={w} value={w}>
                {LABELS.workArrangement[w]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Internship type" htmlFor="type" error={err('type')}>
          <NativeSelect id="type" {...form.register('type')} {...aria('type')}>
            <option value="">Choose…</option>
            {INTERNSHIP_TYPES.map((t) => (
              <option key={t} value={t}>
                {LABELS.internshipType[t]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Duration (weeks)" htmlFor="durationWeeks" error={err('durationWeeks')}>
            <Input id="durationWeeks" type="number" min={1} max={104} {...form.register('durationWeeks')} {...aria('durationWeeks')} />
          </Field>
          <Field label="Positions" htmlFor="positions" error={err('positions')}>
            <Input id="positions" type="number" min={1} max={500} {...form.register('positions')} {...aria('positions')} />
          </Field>
        </div>
      </fieldset>

      <fieldset className="grid gap-5 md:grid-cols-2">
        <legend className="mb-4 text-[15px] font-semibold">Requirements &amp; deadline</legend>
        <Field label="Required skills" htmlFor="skillsText" error={err('skillsText')} hint="Comma separated, e.g. React, TypeScript, SQL" className="md:col-span-2">
          <Input id="skillsText" {...form.register('skillsText')} {...aria('skillsText')} />
        </Field>
        <Field label="Qualifications" htmlFor="qualificationsText" error={err('qualificationsText')} hint="One per line." className="md:col-span-2">
          <Textarea id="qualificationsText" rows={4} {...form.register('qualificationsText')} {...aria('qualificationsText')} />
        </Field>
        <Field label="Other requirements (optional)" htmlFor="requirements" error={err('requirements')} hint="Availability, documents, eligibility…" className="md:col-span-2">
          <Textarea id="requirements" rows={3} {...form.register('requirements')} {...aria('requirements')} maxLength={2000} />
        </Field>
        <Field label="Application deadline" htmlFor="deadlineDate" error={err('deadlineDate')} hint={`Applications close at 23:59 on this day (${timeZone}).`}>
          <Input id="deadlineDate" type="date" min={minDate} {...form.register('deadlineDate')} {...aria('deadlineDate')} />
        </Field>
        <Field label="Career Office to review this posting" htmlFor="careerOfficeId" error={err('careerOfficeId')}>
          <NativeSelect id="careerOfficeId" {...form.register('careerOfficeId')} {...aria('careerOfficeId')}>
            <option value="">Choose…</option>
            {careerOffices.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({o.university})
              </option>
            ))}
          </NativeSelect>
        </Field>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-4 text-[15px] font-semibold">Optional details</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-[var(--primary)]" {...form.register('hasCompensation')} /> This internship is paid
        </label>
        {hasCompensation ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Amount" htmlFor="compensationAmount" error={err('compensationAmount')}>
              <Input id="compensationAmount" type="number" min={0} step="any" {...form.register('compensationAmount')} />
            </Field>
            <Field label="Currency" htmlFor="compensationCurrency" error={err('compensationCurrency')}>
              <Input id="compensationCurrency" maxLength={3} {...form.register('compensationCurrency')} />
            </Field>
            <Field label="Period" htmlFor="compensationPeriod" error={err('compensationPeriod')}>
              <NativeSelect id="compensationPeriod" {...form.register('compensationPeriod')}>
                {COMPENSATION_PERIODS.map((p) => (
                  <option key={p} value={p}>
                    {LABELS.compensationPeriod[p]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
        ) : null}

        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium">External links</span>
            <Button type="button" variant="outline" size="sm" onClick={() => links.append({ label: '', url: '' })} disabled={links.fields.length >= 5}>
              <Plus /> Add link
            </Button>
          </div>
          {links.fields.map((f, i) => (
            <div key={f.id} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
              <Input aria-label={`Link ${i + 1} label`} placeholder="Label" {...form.register(`links.${i}.label` as const)} />
              <Input aria-label={`Link ${i + 1} URL`} placeholder="https://…" type="url" {...form.register(`links.${i}.url` as const)} />
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove link ${i + 1}`} onClick={() => links.remove(i)}>
                <Trash2 />
              </Button>
            </div>
          ))}
          {err('links') ? <FieldError id="links-error" message={err('links')} /> : null}
        </div>
      </fieldset>

      {formError ? (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {formError}
        </p>
      ) : null}

      <div className="flex justify-end gap-2 border-t pt-5">
        <Button type="button" variant="ghost" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting} data-testid="submit-internship">
          {isSubmitting ? <Loader2 className="animate-spin" /> : null}
          {mode === 'create' ? 'Submit for review' : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}
