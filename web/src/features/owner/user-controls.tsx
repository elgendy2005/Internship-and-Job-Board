'use client';

import { LABELS, ROLES, type Role, type UserStatus } from '@ijb/shared';
import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Label, NativeSelect, Textarea } from '@/components/ui/input';
import { changeUserRoleAction, setUserStatusAction } from './actions';

export function UserRoleForm({
  userId,
  role,
  companyId,
  careerOfficeId,
  companies,
  offices,
  disabled,
}: {
  userId: string;
  role: Role;
  companyId: string | null;
  careerOfficeId: string | null;
  companies: { id: string; name: string }[];
  offices: { id: string; name: string }[];
  disabled?: boolean;
}) {
  const router = useRouter();
  const [next, setNext] = useState<Role>(role);
  const [company, setCompany] = useState(companyId ?? '');
  const [office, setOffice] = useState(careerOfficeId ?? '');
  const [pending, start] = useTransition();
  const save = () =>
    new Promise<void>((resolve) =>
      start(async () => {
        const input = next === 'RECRUITER' ? { userId, role: next, companyId: company } : next === 'CAREER_OFFICE' ? { userId, role: next, careerOfficeId: office } : { userId, role: next };
        const r = await changeUserRoleAction(input);
        if (r.ok) toast.success(r.message);
        else toast.error(r.error);
        router.refresh();
        resolve();
      }),
    );
  const invalid = (next === 'RECRUITER' && !company) || (next === 'CAREER_OFFICE' && !office);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="role">Role</Label>
        <NativeSelect id="role" value={next} onChange={(e) => setNext(e.target.value as Role)} disabled={disabled}>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {LABELS.role[r]}
            </option>
          ))}
        </NativeSelect>
      </div>
      {next === 'RECRUITER' ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="company">Company</Label>
          <NativeSelect id="company" value={company} onChange={(e) => setCompany(e.target.value)}>
            <option value="">Choose…</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </div>
      ) : null}
      {next === 'CAREER_OFFICE' ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="office">Career office</Label>
          <NativeSelect id="office" value={office} onChange={(e) => setOffice(e.target.value)}>
            <option value="">Choose…</option>
            {offices.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </NativeSelect>
        </div>
      ) : null}
      <p className="text-xs text-muted-foreground">
        A role set here is pinned to this account and is not changed by email allowlists at sign-in. The user is signed out so the new role applies immediately.
      </p>
      <ConfirmDialog
        trigger={
          <Button disabled={disabled || pending || invalid || (next === role && (company || null) === companyId && (office || null) === careerOfficeId)}>
            {pending ? <Loader2 className="animate-spin" /> : null} Save role
          </Button>
        }
        title={`Change role to ${LABELS.role[next]}?`}
        description={next === 'OWNER' ? 'Owners have full control of the platform, including other users.' : 'This is recorded in the audit log.'}
        destructive={next === 'OWNER'}
        onConfirm={save}
      />
    </div>
  );
}

export function UserStatusControl({ userId, status, disabled }: { userId: string; status: UserStatus; disabled?: boolean }) {
  const router = useRouter();
  const [reason, setReason] = useState('');
  const suspend = status === 'ACTIVE';
  return (
    <ConfirmDialog
      trigger={
        <Button variant={suspend ? 'outline' : 'default'} className={suspend ? 'text-destructive hover:text-destructive' : ''} disabled={disabled}>
          {suspend ? 'Suspend account' : 'Reactivate account'}
        </Button>
      }
      title={suspend ? 'Suspend this account?' : 'Reactivate this account?'}
      description={suspend ? 'The user is signed out everywhere immediately and cannot sign in again until reactivated.' : 'The user can sign in again.'}
      destructive={suspend}
      confirmLabel={suspend ? 'Suspend' : 'Reactivate'}
      onConfirm={async () => {
        const r = await setUserStatusAction({ userId, status: suspend ? 'SUSPENDED' : 'ACTIVE', reason: reason || undefined });
        if (r.ok) toast.success(r.message);
        else toast.error(r.error);
        router.refresh();
      }}
    >
      {suspend ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="suspend-reason">Reason (internal, optional)</Label>
          <Textarea id="suspend-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
        </div>
      ) : null}
    </ConfirmDialog>
  );
}
