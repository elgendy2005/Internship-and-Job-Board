'use client';

import { Loader2, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input, Label, Textarea } from '@/components/ui/input';
import { createCareerOfficeAction, createCompanyAction, updateCareerOfficeAction, updateCompanyAction } from './actions';

type Kind = 'company' | 'office';
type Values = Record<string, string>;

const FIELDS: Record<Kind, { name: string; label: string; type?: string; textarea?: boolean; required?: boolean; placeholder?: string }[]> = {
  company: [
    { name: 'name', label: 'Company name', required: true },
    { name: 'industry', label: 'Industry', required: true, placeholder: 'e.g. Software, Banking' },
    { name: 'website', label: 'Website', type: 'url', placeholder: 'https://' },
    { name: 'logoUrl', label: 'Logo URL', type: 'url', placeholder: 'https:// (optional)' },
    { name: 'contactEmail', label: 'Contact email', type: 'email', required: true },
    { name: 'contactPhone', label: 'Contact phone' },
    { name: 'description', label: 'Description', textarea: true },
  ],
  office: [
    { name: 'name', label: 'Office name', required: true },
    { name: 'university', label: 'University or organization', required: true },
    { name: 'contactEmail', label: 'Contact email', type: 'email', required: true },
    { name: 'description', label: 'Description', textarea: true },
  ],
};

export function OrgForm({ kind, id, initial, onDone }: { kind: Kind; id?: string; initial?: Values; onDone?: (id?: string) => void }) {
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      action={(fd) =>
        start(async () => {
          const input = Object.fromEntries(FIELDS[kind].map((f) => [f.name, String(fd.get(f.name) ?? '')]));
          const r =
            kind === 'company'
              ? id
                ? await updateCompanyAction(id, input)
                : await createCompanyAction(input)
              : id
                ? await updateCareerOfficeAction(id, input)
                : await createCareerOfficeAction(input);
          if (!r.ok) {
            setErrors(r.fieldErrors ?? {});
            toast.error(r.error);
            return;
          }
          setErrors({});
          toast.success(id ? 'Saved' : kind === 'company' ? 'Company registered' : 'Career office created');
          onDone?.('id' in r ? r.id : id);
          router.refresh();
        })
      }
    >
      {FIELDS[kind].map((f) => (
        <div key={f.name} className={`flex flex-col gap-1.5 ${f.textarea ? 'sm:col-span-2' : ''}`}>
          <Label htmlFor={`${kind}-${f.name}`}>
            {f.label}
            {f.required ? <span className="text-destructive"> *</span> : null}
          </Label>
          {f.textarea ? (
            <Textarea id={`${kind}-${f.name}`} name={f.name} rows={3} defaultValue={initial?.[f.name] ?? ''} />
          ) : (
            <Input id={`${kind}-${f.name}`} name={f.name} type={f.type ?? 'text'} required={f.required} placeholder={f.placeholder} defaultValue={initial?.[f.name] ?? ''} aria-invalid={!!errors[f.name]} />
          )}
          {errors[f.name] ? <p className="text-[13px] text-destructive">{errors[f.name]![0]}</p> : null}
        </div>
      ))}
      <div className="flex justify-end sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null} {id ? 'Save changes' : 'Create'}
        </Button>
      </div>
    </form>
  );
}

export function CreateOrgDialog({ kind }: { kind: Kind }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button data-testid={`create-${kind}`}>
          <Plus /> {kind === 'company' ? 'Register company' : 'Create career office'}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{kind === 'company' ? 'Register a company' : 'Create a career office'}</DialogTitle>
          <DialogDescription>
            {kind === 'company'
              ? 'After registering, authorize the email addresses of the recruiters who may post for this company.'
              : 'After creating the office, assign its administrators by email.'}
          </DialogDescription>
        </DialogHeader>
        <OrgForm
          kind={kind}
          onDone={(id) => {
            setOpen(false);
            if (id) router.push(`/owner/${kind === 'company' ? 'companies' : 'career-offices'}/${id}`);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
