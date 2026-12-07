import { LABELS, ROLES, USER_STATUSES, type Page, type Role, type UserStatus, type UserView } from '@ijb/shared';
import { Download } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge, RoleBadge } from '@/components/app/badges';
import { PageHeader, Pagination } from '@/components/app/page';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import { Avatar } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { load } from '@/lib/api/server';
import { formatDate, withParams } from '@/lib/utils';

export const metadata: Metadata = { title: 'Users' };

export default async function Users({ searchParams }: { searchParams: Promise<{ q?: string; role?: string; status?: string; page?: string }> }) {
  const sp = await searchParams;
  const role = (ROLES as readonly string[]).includes(sp.role ?? '') ? (sp.role as Role) : undefined;
  const status = (USER_STATUSES as readonly string[]).includes(sp.status ?? '') ? (sp.status as UserStatus) : undefined;
  const q = sp.q?.slice(0, 80) || undefined;
  const page = await load<Page<UserView>>('/owner/users', { query: { q, role, status, page: sp.page } });
  return (
    <>
      <PageHeader
        title="Users"
        description="Everyone who has signed in. Roles come from trusted authorization, never from self-selection."
        actions={
          <a href={withParams('/api/owner/users', {}, { format: 'csv', q, role, status })} className={buttonVariants({ variant: 'outline' })}>
            <Download /> Export CSV
          </a>
        }
      />
      <form method="get" className="mb-4 grid gap-3 sm:grid-cols-[1fr_180px_160px_auto] sm:items-end">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="q">Search</Label>
          <Input id="q" name="q" defaultValue={q} placeholder="Name or email" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="role">Role</Label>
          <NativeSelect id="role" name="role" defaultValue={role ?? ''}>
            <option value="">All roles</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {LABELS.role[r]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="status">Status</Label>
          <NativeSelect id="status" name="status" defaultValue={status ?? ''}>
            <option value="">Any</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
          </NativeSelect>
        </div>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>
      <div className="overflow-hidden rounded-2xl border bg-card shadow-soft">
        <Table data-testid="users-table">
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Role</TableHead>
              <TableHead className="hidden md:table-cell">Organization</TableHead>
              <TableHead className="hidden lg:table-cell">Registered</TableHead>
              <TableHead className="hidden lg:table-cell">Last sign-in</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {page.items.map((u) => (
              <TableRow key={u.id}>
                <TableCell>
                  <Link href={`/owner/users/${u.id}`} className="flex items-center gap-3">
                    <Avatar name={u.name} src={u.image} />
                    <div className="min-w-0">
                      <p className="truncate font-medium hover:text-primary">{u.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                    </div>
                  </Link>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    <RoleBadge role={u.role} />
                    {u.status === 'SUSPENDED' ? <Badge tone="danger">Suspended</Badge> : null}
                  </div>
                </TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">{u.company?.name ?? u.careerOffice?.name ?? u.university ?? '—'}</TableCell>
                <TableCell className="hidden text-muted-foreground lg:table-cell tabular">{formatDate(u.createdAt)}</TableCell>
                <TableCell className="hidden text-muted-foreground lg:table-cell tabular">{formatDate(u.lastLoginAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Pagination page={page.page} pageCount={page.pageCount} total={page.total} path="/owner/users" params={{ q, role, status }} />
    </>
  );
}
