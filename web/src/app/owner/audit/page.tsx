import { AUDIT_ACTIONS } from '@ijb/shared';
import type { AuditLogView, Page } from '@ijb/shared';
import type { Metadata } from 'next';
import { PageHeader, Pagination } from '@/components/app/page';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { load } from '@/lib/api/server';
import { formatDateTime } from '@/lib/utils';

export const metadata: Metadata = { title: 'Audit log' };

export default async function Audit({ searchParams }: { searchParams: Promise<{ action?: string; q?: string; page?: string }> }) {
  const sp = await searchParams;
  const action = (AUDIT_ACTIONS as readonly string[]).includes(sp.action ?? '') ? sp.action : undefined;
  const q = sp.q?.slice(0, 80) || undefined;
  const page = await load<Page<AuditLogView>>('/owner/audit', { query: { action, q, page: sp.page } });
  return (
    <>
      <PageHeader title="Audit log" description="An append-only record of sensitive actions: who did what, to what, and when." />
      <form method="get" className="mb-4 grid gap-3 sm:grid-cols-[1fr_260px_auto] sm:items-end">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="q">Search</Label>
          <Input id="q" name="q" defaultValue={q} placeholder="Actor email or summary" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="action">Action</Label>
          <NativeSelect id="action" name="action" defaultValue={action ?? ''}>
            <option value="">All actions</option>
            {AUDIT_ACTIONS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </NativeSelect>
        </div>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>
      <div className="overflow-hidden rounded-2xl border bg-card shadow-soft">
        <Table data-testid="audit-table">
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Actor</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Summary</TableHead>
              <TableHead className="hidden xl:table-cell">Target</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {page.items.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="whitespace-nowrap text-xs text-muted-foreground tabular">{formatDateTime(l.at)}</TableCell>
                <TableCell className="text-[13px]">
                  {l.actorEmail}
                  {l.actorRole ? <span className="block text-xs text-muted-foreground">{l.actorRole}</span> : null}
                </TableCell>
                <TableCell className="font-mono text-[11px]">{l.action}</TableCell>
                <TableCell className="text-[13px]">
                  {l.summary}
                  {Object.keys(l.metadata).length ? (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-xs text-muted-foreground">metadata</summary>
                      <pre className="mt-1 max-w-md overflow-x-auto rounded bg-secondary p-2 text-[11px]">{JSON.stringify(l.metadata, null, 2)}</pre>
                    </details>
                  ) : null}
                </TableCell>
                <TableCell className="hidden font-mono text-[11px] text-muted-foreground xl:table-cell">
                  {l.targetType}
                  {l.targetId ? `:${l.targetId.slice(-6)}` : ''}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Pagination page={page.page} pageCount={page.pageCount} total={page.total} path="/owner/audit" params={{ action, q }} />
    </>
  );
}
