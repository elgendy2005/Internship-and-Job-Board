'use client';

import { LABELS, type Role } from '@ijb/shared';
import { Loader2, MailPlus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/app/badges';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';
import { formatDate } from '@/lib/utils';
import { authorizeCompanyEmailAction, authorizeOfficeEmailAction, revokeCompanyEmailAction, revokeOfficeEmailAction } from './actions';

export interface AllowlistEntry {
  email: string;
  addedAt: string | null;
  user: { id: string; name: string; role: string } | null;
}

/** Manage the emails that receive the Recruiter / Career Office role on verified Google sign-in. */
export function EmailAllowlist({ kind, orgId, entries }: { kind: 'company' | 'office'; orgId: string; entries: AllowlistEntry[] }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const add = kind === 'company' ? authorizeCompanyEmailAction : authorizeOfficeEmailAction;
  const remove = kind === 'company' ? revokeCompanyEmailAction : revokeOfficeEmailAction;

  return (
    <div className="flex flex-col gap-4" data-testid={`${kind}-allowlist`}>
      <form
        className="flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await add(orgId, email);
            if (r.ok) {
              toast.success(r.message);
              setEmail('');
              setError(null);
              router.refresh();
            } else {
              setError(r.fieldErrors?.email?.[0] ?? r.error);
            }
          });
        }}
      >
        <div className="flex flex-1 flex-col gap-1.5">
          <Label htmlFor={`${kind}-email`}>{kind === 'company' ? 'Authorize a recruiter email' : 'Assign an administrator email'}</Label>
          <Input id={`${kind}-email`} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" aria-invalid={!!error} />
        </div>
        <Button type="submit" disabled={pending || !email}>
          {pending ? <Loader2 className="animate-spin" /> : <MailPlus />} Add
        </Button>
      </form>
      {error ? <p className="-mt-2 text-[13px] text-destructive">{error}</p> : null}
      <p className="text-xs text-muted-foreground">
        The role is granted only when Google confirms the address is verified. Removing an email revokes access immediately and ends that person&apos;s sessions.
      </p>
      {entries.length ? (
        <ul className="divide-y rounded-lg border">
          {entries.map((e) => (
            <li key={e.email} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate font-mono text-[13px]">{e.email}</p>
                <p className="text-xs text-muted-foreground">
                  Added {formatDate(e.addedAt)} ·{' '}
                  {e.user ? (
                    <>
                      signed up as {e.user.name} <Badge className="ms-1 h-5 text-[11px]">{LABELS.role[e.user.role as Role] ?? e.user.role}</Badge>
                    </>
                  ) : (
                    'not signed in yet'
                  )}
                </p>
              </div>
              <ConfirmDialog
                trigger={
                  <Button variant="ghost" size="icon" aria-label={`Remove ${e.email}`}>
                    <Trash2 />
                  </Button>
                }
                title={`Remove ${e.email}?`}
                description="If this person has signed in, they lose access right away and become a student account."
                confirmLabel="Remove access"
                destructive
                onConfirm={async () => {
                  const r = await remove(orgId, e.email);
                  if (r.ok) toast.success(r.message);
                  else toast.error(r.error);
                  router.refresh();
                }}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">No emails yet.</p>
      )}
    </div>
  );
}
