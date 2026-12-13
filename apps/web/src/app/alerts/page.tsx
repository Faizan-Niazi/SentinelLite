'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, ChevronRight as ChevronRight2, Search } from 'lucide-react';
import { api } from '@/lib/api';
import type { Alert, Severity } from '@/lib/types';
import { relativeTime } from '@/lib/format';
import { PageHeader, RefreshButton } from '@/components/page-header';
import { SeverityBadge, StatusBadge } from '@/components/badges';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';

const SEVERITIES: Severity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
const STATUSES = ['OPEN', 'ACKNOWLEDGED', 'RESOLVED', 'FALSE_POSITIVE'];
const ALL = '__all__';
const PAGE_SIZE = 15;

const DISPOSITION_LABEL: Record<string, string> = {
  BENIGN:                  'Benign',
  FALSE_POSITIVE:          'False Positive',
  TRUE_POSITIVE_NO_IMPACT: 'TP · No Impact',
  TRUE_POSITIVE:           'True Positive',
};

export default function AlertsPage() {
  const router = useRouter();
  const [q, setQ]               = useState('');
  const [severity, setSeverity] = useState(ALL);
  const [status, setStatus]     = useState(ALL);
  const [page, setPage]         = useState(1);

  useEffect(() => { setPage(1); }, [q, severity, status]);

  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (q.trim()) params.set('q', q.trim().slice(0, 200));
  if (severity !== ALL) params.set('severity', severity);
  if (status !== ALL)   params.set('status', status);

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['alerts', page, q, severity, status],
    queryFn: () => api<{ items: Alert[]; total: number; page: number; pageSize: number }>(`/alerts?${params}`),
  });

  const rows      = data?.items ?? [];
  const total     = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const curPage   = Math.min(page, pageCount);
  const hasFilters = q || severity !== ALL || status !== ALL;

  return (
    <div className="space-y-4">
      <PageHeader title="Alerts" description="Detections raised by the rule engine.">
        <RefreshButton spinning={isFetching} onClick={() => refetch()} />
      </PageHeader>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search title or rule…"
            className="h-8 pl-8 text-[13px]"
          />
        </div>
        <FSel value={severity} onChange={setSeverity} placeholder="All severities" options={SEVERITIES.map(s => ({ value: s, label: s }))} />
        <FSel value={status}   onChange={setStatus}   placeholder="All statuses"   options={STATUSES.map(s => ({ value: s, label: s.replace(/_/g, ' ') }))} />
        {hasFilters && (
          <Button variant="ghost" size="sm" className="h-8 px-2 text-[12px]"
            onClick={() => { setQ(''); setSeverity(ALL); setStatus(ALL); }}>
            Clear
          </Button>
        )}
      </div>

      {/* Count */}
      <div className="flex items-center justify-between">
        <span className="text-[12px] text-muted-foreground">
          {isLoading ? 'Loading…' : isFetching ? (
            <span className="text-primary">Updating…</span>
          ) : (
            `${total === 0 ? '0' : `${(curPage - 1) * PAGE_SIZE + 1}–${Math.min(curPage * PAGE_SIZE, total)}`} of ${total.toLocaleString()} alert${total === 1 ? '' : 's'}`
          )}
        </span>
        {isError && (
          <span className="flex items-center gap-2 text-[12px] text-severity-critical">
            Failed to load.
            <Button size="sm" variant="outline" onClick={() => refetch()} className="h-7 text-[11px]">Retry</Button>
          </span>
        )}
      </div>

      <Card className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="border-b border-border hover:bg-transparent">
              <TableHead className="h-8 w-24 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Severity</TableHead>
              <TableHead className="h-8 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Title</TableHead>
              <TableHead className="h-8 w-32 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Status</TableHead>
              <TableHead className="h-8 w-32 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Age</TableHead>
              <TableHead className="h-8 w-6" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <EmptyRow text="Loading…" />
            ) : isError ? (
              <EmptyRow text="Failed to load alerts." />
            ) : rows.length === 0 ? (
              <EmptyRow text={hasFilters ? 'No alerts match.' : 'No alerts yet.'} />
            ) : (
              rows.map((a, i) => (
                <TableRow
                  key={a.id}
                  onClick={() => router.push(`/alerts/${a.id}`)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); router.push(`/alerts/${a.id}`); }}}
                  role="button"
                  tabIndex={0}
                  aria-label={`Open alert ${a.title}`}
                  className={`cursor-pointer border-b border-border/50 transition-colors hover:bg-accent ${i % 2 === 1 ? 'bg-muted/30' : ''}`}
                >
                  <TableCell className="py-2.5">
                    <SeverityBadge severity={a.severity} />
                  </TableCell>
                  <TableCell className="py-2.5">
                    <div className="text-[13px] font-medium text-foreground">{a.title}</div>
                    {a.disposition && (
                      <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                        {DISPOSITION_LABEL[a.disposition] ?? a.disposition}
                      </div>
                    )}
                    {a.ruleId && (
                      <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">{a.ruleId}</div>
                    )}
                  </TableCell>
                  <TableCell className="py-2.5">
                    <StatusBadge status={a.status} />
                  </TableCell>
                  <TableCell className="py-2.5 font-mono text-[11px] text-muted-foreground" title={new Date(a.createdAt).toLocaleString()}>
                    {relativeTime(a.createdAt)}
                  </TableCell>
                  <TableCell className="py-2.5">
                    <ChevronRight2 className="h-3.5 w-3.5 text-muted-foreground" />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-[12px] text-muted-foreground">
          <span className="font-mono tabular-nums">{curPage} / {pageCount}</span>
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="sm" className="h-7 text-[11px]"
              disabled={curPage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </Button>
            <Button variant="outline" size="sm" className="h-7 text-[11px]"
              disabled={curPage >= pageCount} onClick={() => setPage(p => Math.min(pageCount, p + 1))}>
              Next <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function FSel({ value, onChange, placeholder, options }: {
  value: string; onChange: (v: string) => void;
  placeholder: string; options: { value: string; label: string }[];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-8 w-full text-[12px] sm:w-[160px]">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{placeholder}</SelectItem>
        {options.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function EmptyRow({ text }: { text: string }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={5} className="py-12 text-center text-[13px] text-muted-foreground">{text}</TableCell>
    </TableRow>
  );
}
