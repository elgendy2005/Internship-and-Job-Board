'use client';

import { LABELS, type ApplicationStatus } from '@ijb/shared';
import { ArrowRight, Loader2, XCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label, Textarea } from '@/components/ui/input';
import { updateStatusAction } from './actions';

/**
 * IJB-24 / IJB-25: only the transitions the state machine allows are offered.
 * The server re-checks every transition, so a crafted request cannot skip a step.
 */
export function StatusPanel({ applicationId, status, allowedNext }: { applicationId: string; status: ApplicationStatus; allowedNext: ApplicationStatus[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState('');
  const [rejectOpen, setRejectOpen] = useState(false);
  const forward = allowedNext.find((s) => s !== 'REJECTED');

  function move(to: ApplicationStatus, message?: string) {
    start(async () => {
      const r = await updateStatusAction({ applicationId, to, note: message || undefined });
      if (r.ok) {
        toast.success(`Moved to ${LABELS.applicationStatus[to]}`);
        setNote('');
        setRejectOpen(false);
        router.refresh();
      } else toast.error(r.error);
    });
  }

  if (!allowedNext.length) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="status-final">
        {LABELS.applicationStatus[status]} is a final status. No further changes are possible.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4" data-testid="status-panel">
      {forward ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="note">Message to the student (optional)</Label>
          <Textarea id="note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="e.g. Interview on Monday at 10:00 via Google Meet." />
          <Button onClick={() => move(forward, note)} disabled={pending} data-testid={`move-${forward}`}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Move to {LABELS.applicationStatus[forward]} <ArrowRight className="rtl:rotate-180" />
          </Button>
        </div>
      ) : null}
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogTrigger asChild>
          <Button variant="outline" className="text-destructive hover:text-destructive" disabled={pending} data-testid="open-reject">
            <XCircle /> Reject applicant
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject this applicant?</DialogTitle>
            <DialogDescription>Rejected is a final status. The student will see the reason if you provide one.</DialogDescription>
          </DialogHeader>
          <RejectForm pending={pending} onSubmit={(reason) => move('REJECTED', reason)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RejectForm({ pending, onSubmit }: { pending: boolean; onSubmit: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(reason);
      }}
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="reject-reason">Reason (optional)</Label>
        <Textarea id="reject-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} />
      </div>
      <DialogFooter>
        <Button type="submit" variant="destructive" disabled={pending} data-testid="confirm-reject">
          {pending ? <Loader2 className="animate-spin" /> : null} Reject applicant
        </Button>
      </DialogFooter>
    </form>
  );
}
