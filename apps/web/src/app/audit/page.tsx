'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { api } from '@/lib/api';
import type { AuditLog } from '@/lib/types';
import { PageHeader, RefreshButton } from '@/components/page-header';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';

const PAGE_SIZE = 100;

export default function AuditPage() {
  const [search, setSearch] = useState('');
  const [page, setPage]     = useState(1);

  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if (search.trim()) params.set('q', search.trim().slice(0, 200));

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['audit-logs', page, search],
    queryFn: () => api<{ items: AuditLog[]; total: number; page: number; pageSize: number }>(`/audit-logs?${params}`),
  });

  const rows = data?.items ?? [];

  return (
    <div className="space-y-4">
      <PageHeader title="Audit Log" description="Immutable record of administrative and analyst actions.">
        <RefreshButton spinning={isFetching} onClick={() => refetch()} />
      </PageHeader>

      {isError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded border border-severity-critical/30 bg-severity-critical/5 px-4 py-2.5 text-[13px]">
          <span className="text-severity-critical">Failed to load audit logs.</span>
          <Button size="sm" variant="outline" onClick={() => refetch()} className="h-7 text-[11px]">Retry</Button>
        </div>
      )}

      <Card className="overflow-x-auto">
        {/* Toolbar */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
          <div className="relative max-w-xs flex-1">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="audit-search"
              placeholder="Search actor, action, target…"
              value={search}
              onChange={(e) => { setSearch(e.target.value.slice(0, 200)); setPage(1); }}
              maxLength={200}
              className="h-8 pl-8 text-[13px]"
              aria-label="Search audit logs"
            />
          </div>
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
            {isLoading ? '…' : `${data?.total.toLocaleString() ?? 0} entries`}
          </span>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="border-b border-border hover:bg-transparent">
              <TableHead className="h-8 w-40 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Time</TableHead>
              <TableHead className="h-8 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Actor</TableHead>
              <TableHead className="h-8 w-48 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Action</TableHead>
              <TableHead className="h-8 w-32 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Target</TableHead>
              <TableHead className="h-8 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <EmptyRow text="Loading audit logs…" />
            ) : rows.length === 0 ? (
              <EmptyRow text={search ? 'No entries match.' : 'No audit entries recorded yet.'} />
            ) : (
              rows.map((log, i) => (
                <TableRow key={log.id} className={`border-b border-border/50 hover:bg-accent ${i % 2 === 1 ? 'bg-muted/30' : ''}`}>
                  <TableCell className="py-2 font-mono text-[11px] text-muted-foreground">
                    {new Date(log.createdAt).toLocaleString()}
                  </TableCell>
                  <TableCell className="py-2 text-[12px] font-medium text-foreground">
                    {log.actorEmail}
                  </TableCell>
                  <TableCell className="py-2 font-mono text-[11px] font-medium text-primary">
                    {log.action}
                  </TableCell>
                  <TableCell className="py-2 font-mono text-[11px] text-muted-foreground">
                    {log.targetType}
                    {log.targetId ? ` · ${log.targetId.slice(0, 8)}` : ''}
                  </TableCell>
                  <TableCell className="py-2 max-w-[260px] truncate text-[11px] text-muted-foreground" title={log.details ?? undefined}>
                    {log.details ?? '—'}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        {/* Pagination */}
        {data && data.total > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-border px-4 py-2.5">
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
              Page {page} · {data.total.toLocaleString()} total
            </span>
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="h-7 text-[11px]">Prev</Button>
              <Button size="sm" variant="outline" disabled={page * PAGE_SIZE >= data.total} onClick={() => setPage(p => p + 1)} className="h-7 text-[11px]">Next</Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

function EmptyRow({ text }: { text: string }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={5} className="py-12 text-center text-[13px] text-muted-foreground">{text}</TableCell>
    </TableRow>
  );
}
