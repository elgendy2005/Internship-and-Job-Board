import type { InternshipView } from '@ijb/shared';
import Link from 'next/link';
import { StatusBadge } from '@/components/app/badges';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatCalendarDate, relativeTime } from '@/lib/utils';

export function ReviewTable({ items, hrefBase, showDecision = false }: { items: InternshipView[]; hrefBase: string; showDecision?: boolean }) {
  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-soft">
      <Table data-testid="review-table">
        <TableHeader>
          <TableRow>
            <TableHead>Posting</TableHead>
            <TableHead className="hidden md:table-cell">Company</TableHead>
            <TableHead className="hidden sm:table-cell">{showDecision ? 'Reviewed' : 'Submitted'}</TableHead>
            <TableHead className="hidden lg:table-cell">Deadline</TableHead>
            <TableHead>{showDecision ? 'Decision' : 'Status'}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((i) => (
            <TableRow key={i.id}>
              <TableCell>
                <Link href={`${hrefBase}/${i.id}`} className="font-medium hover:text-primary">
                  {i.title}
                </Link>
                {showDecision && i.rejectionReason ? <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-muted-foreground">{i.rejectionReason}</p> : null}
              </TableCell>
              <TableCell className="hidden md:table-cell">{i.company.name}</TableCell>
              <TableCell className="hidden text-muted-foreground sm:table-cell">{relativeTime(showDecision && i.reviewedAt ? i.reviewedAt : i.createdAt)}</TableCell>
              <TableCell className="hidden lg:table-cell tabular">{formatCalendarDate(i.deadlineDate)}</TableCell>
              <TableCell>
                <StatusBadge status={i.status} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
