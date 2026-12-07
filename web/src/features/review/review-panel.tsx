'use client';

import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label, Textarea } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/dialog';
import { reviewAction } from '@/features/internships/actions';

/** IJB-15: approve or reject a pending posting. A rejection needs a reason (10+ characters). */
export function ReviewPanel({ internshipId, backHref }: { internshipId: string; backHref: string }) {
  const router = useRouter();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function decide(decision: 'APPROVE' | 'REJECT') {
    return new Promise<void>((resolve) =>
      start(async () => {
        const r = await reviewAction({ internshipId, decision, reason: decision === 'REJECT' ? reason : undefined });
        if (r.ok) {
          toast.success(r.message);
          router.push(backHref);
          router.refresh();
        } else {
          setError(r.fieldErrors?.reason?.[0] ?? r.error);
          toast.error(r.error);
        }
        resolve();
      }),
    );
  }

  return (
    <div className="flex flex-col gap-5" data-testid="review-panel">
      <ConfirmDialog
        trigger={
          <Button className="w-full" disabled={pending} data-testid="approve">
            <CheckCircle2 /> Approve and publish
          </Button>
        }
        title="Approve this posting?"
        description="It becomes visible to every student immediately and accepts applications until its deadline."
        confirmLabel="Approve"
        onConfirm={() => decide('APPROVE')}
      />
      <div className="flex flex-col gap-2 border-t pt-5">
        <Label htmlFor="reason">Rejection reason</Label>
        <Textarea
          id="reason"
          rows={4}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setError(null);
          }}
          maxLength={1000}
          aria-invalid={!!error}
          aria-describedby="reason-help"
          placeholder="Explain what the recruiter should change (at least 10 characters)."
        />
        <p id="reason-help" className={error ? 'text-[13px] text-destructive' : 'text-xs text-muted-foreground'}>
          {error ?? 'The recruiter sees this reason and can edit and resubmit the posting.'}
        </p>
        <Button variant="outline" className="text-destructive hover:text-destructive" disabled={pending || reason.trim().length < 10} onClick={() => decide('REJECT')} data-testid="reject">
          {pending ? <Loader2 className="animate-spin" /> : <XCircle />} Reject posting
        </Button>
      </div>
    </div>
  );
}
