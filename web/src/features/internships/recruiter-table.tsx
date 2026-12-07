'use client';

import type { InternshipStatus } from '@ijb/shared';
import type { ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import { Badge, StatusBadge } from '@/components/app/badges';
import { DataTable } from '@/components/app/data-table';
import { formatCalendarDate, formatDate } from '@/lib/utils';

export interface RecruiterInternshipRow {
  id: string;
  title: string;
  status: InternshipStatus;
  deadlineDate: string;
  deadlinePassed: boolean;
  isOpen: boolean;
  applicationCount: number;
  createdAt: string;
  rejectionReason: string | null;
}

const columns: ColumnDef<RecruiterInternshipRow, unknown>[] = [
  {
    accessorKey: 'title',
    header: 'Internship',
    cell: ({ row }) => (
      <div className="min-w-48">
        <Link href={`/recruiter/internships/${row.original.id}`} className="font-medium hover:text-primary">
          {row.original.title}
        </Link>
        {row.original.status === 'REJECTED' && row.original.rejectionReason ? (
          <p className="mt-0.5 line-clamp-1 text-xs text-status-rejected">Reason: {row.original.rejectionReason}</p>
        ) : null}
      </div>
    ),
  },
  { accessorKey: 'status', header: 'Approval', cell: ({ row }) => <StatusBadge status={row.original.status} /> },
  {
    accessorKey: 'deadlineDate',
    header: 'Deadline',
    meta: { className: 'hidden md:table-cell' },
    cell: ({ row }) => (
      <span className="inline-flex items-center gap-2 tabular">
        {formatCalendarDate(row.original.deadlineDate)}
        {row.original.deadlinePassed || !row.original.isOpen ? <Badge>Closed</Badge> : null}
      </span>
    ),
  },
  {
    accessorKey: 'applicationCount',
    header: 'Applicants',
    cell: ({ row }) => (
      <Link href={`/recruiter/applicants?internship=${row.original.id}`} className="tabular hover:text-primary">
        {row.original.applicationCount}
      </Link>
    ),
  },
  { accessorKey: 'createdAt', header: 'Created', meta: { className: 'hidden lg:table-cell' }, cell: ({ row }) => <span className="text-muted-foreground tabular">{formatDate(row.original.createdAt)}</span> },
];

export function RecruiterInternshipsTable({ rows }: { rows: RecruiterInternshipRow[] }) {
  return <DataTable columns={columns} data={rows} testId="recruiter-internships" empty="No internships match this filter." />;
}
