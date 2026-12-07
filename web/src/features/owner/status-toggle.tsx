'use client';

import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { setCareerOfficeStatusAction, setCompanyStatusAction } from './actions';

export function OrgStatusToggle({ kind, id, status }: { kind: 'company' | 'office'; id: string; status: 'ACTIVE' | 'INACTIVE' }) {
  const router = useRouter();
  const active = status === 'ACTIVE';
  const noun = kind === 'company' ? 'company' : 'career office';
  return (
    <ConfirmDialog
      trigger={<Button variant={active ? 'outline' : 'default'}>{active ? (kind === 'company' ? 'Suspend company' : 'Deactivate office') : 'Reactivate'}</Button>}
      title={active ? `Suspend this ${noun}?` : `Reactivate this ${noun}?`}
      description={
        active
          ? kind === 'company'
            ? "Its recruiters are signed out and can't post or manage applicants, and its internships disappear from student listings."
            : 'Its administrators are signed out and cannot review postings until it is reactivated.'
          : 'Access is restored for authorized emails.'
      }
      destructive={active}
      confirmLabel={active ? 'Suspend' : 'Reactivate'}
      onConfirm={async () => {
        const r = kind === 'company' ? await setCompanyStatusAction(id, active ? 'INACTIVE' : 'ACTIVE') : await setCareerOfficeStatusAction(id, active ? 'INACTIVE' : 'ACTIVE');
        if (r.ok) toast.success(r.message);
        else toast.error(r.error);
        router.refresh();
      }}
    />
  );
}
