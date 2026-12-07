'use client';

import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { setOpenAction } from './actions';

export function OpenToggle({ internshipId, isOpen }: { internshipId: string; isOpen: boolean }) {
  const router = useRouter();
  return (
    <ConfirmDialog
      trigger={<Button variant="outline">{isOpen ? 'Close applications' : 'Reopen applications'}</Button>}
      title={isOpen ? 'Close applications early?' : 'Reopen applications?'}
      description={isOpen ? 'Students will no longer be able to apply, even before the deadline.' : 'Students can apply again until the deadline.'}
      confirmLabel={isOpen ? 'Close applications' : 'Reopen'}
      destructive={isOpen}
      onConfirm={async () => {
        const r = await setOpenAction(internshipId, !isOpen);
        if (r.ok) toast.success(r.message);
        else toast.error(r.error);
        router.refresh();
      }}
    />
  );
}
