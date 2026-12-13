'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { api } from '@/lib/api';
import type { EventFacets, Paginated, SecurityEvent, Severity } from '@/lib/types';
import { relativeTime } from '@/lib/format';
import { PageHeader, RefreshButton } from '@/components/page-header';
import { SeverityBadge, ApplicationBadge } from '@/components/badges';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle,
} from '@/components/ui/drawer';

const SEVERITIES: Severity[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const ALL = '__all__';
const PAGE_SIZE = 25;

function useDebounced<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

const FAILURE_RE = /(FAILED|DENIED|INVALID|LOCKED|SUSPICIOUS|ERROR|RATE_LIMIT|BLOCKED)/;

function Outcome({ event, code }: { event: string; code: number | null }) {
  if (code != null) {
    const cls =
      code >= 500 ? 'text-severity-critical' :
      code >= 400 ? 'text-severity-medium' :
      'text-emerald-600';
    return <span className={`font-mono text-[11px] ${cls}`}>{code}</span>;
  }
  const fail = FAILURE_RE.test(event.toUpperCase());
  return (
    <span className={`font-mono text-[10px] font-medium ${fail ? 'text-severity-medium' : 'text-emerald-600'}`}>
      {fail ? 'FAIL' : 'OK'}
    </span>
  );
}

export default function EventsPage() {
  const [q, setQ]               = useState('');
  const [app, setApp]           = useState(ALL);
  const [severity, setSeverity] = useState(ALL);
  const [eventType, setEventType] = useState(ALL);
  const [page, setPage]         = useState(1);
  const [selected, setSelected] = useState<SecurityEvent | null>(null);
  const dq = useDebounced(q.trim().slice(0, 200));

  useEffect(() => { setPage(1); }, [dq, app, severity, eventType]);

  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (dq)         params.set('q', dq);
  if (app !== ALL)       params.set('application', app);
  if (severity !== ALL)  params.set('severity', severity);
  if (eventType !== ALL) params.set('eventType', eventType);

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['events', page, dq, app, severity, eventType],
    queryFn: () => api<Paginated<SecurityEvent>>(`/events?${params}`),
    placeholderData: keepPreviousData,
  });

  const { data: facets } = useQuery({
    queryKey: ['event-facets'],
    queryFn: () => api<EventFacets>('/events/facets'),
  });

  const rows       = data?.items ?? [];
  const total      = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const shownPage  = data?.page ?? page;
  const hasFilters = q || app !== ALL || severity !== ALL || eventType !== ALL;

  useEffect(() => {
    if (data && page > totalPages) setPage(totalPages);
  }, [data, page, totalPages]);

  return (
    <div className="space-y-4">
      <PageHeader title="Events" description="Security event stream across all sources.">
        <RefreshButton spinning={isFetching} onClick={() => refetch()} />
      </PageHeader>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value.slice(0, 200))}
            placeholder="Search event, email, IP…"
            className="h-8 pl-8 text-[13px]"
            maxLength={200}
          />
        </div>
        <FSel value={app}       onChange={setApp}       placeholder="All applications" options={(facets?.applications ?? []).map(a => ({ value: a.slug, label: a.name }))} />
        <FSel value={severity}  onChange={setSeverity}  placeholder="All severities"  options={SEVERITIES.map(s => ({ value: s, label: s }))} />
        <FSel value={eventType} onChange={setEventType} placeholder="All events"      options={(facets?.eventTypes ?? []).map(t => ({ value: t, label: t }))} />
        {hasFilters && (
          <Button variant="ghost" size="sm" className="h-8 px-2 text-[12px]"
            onClick={() => { setQ(''); setApp(ALL); setSeverity(ALL); setEventType(ALL); }}>
            Clear
          </Button>
        )}
      </div>

      {/* Count + error */}
      <div className="flex items-center justify-between">
        <span className="text-[12px] text-muted-foreground">
          {isLoading ? 'Loading…' : isFetching ? (
            <span className="text-primary">Updating…</span>
          ) : total === 0 ? '0 events' : (
            `${(shownPage - 1) * PAGE_SIZE + 1}–${(shownPage - 1) * PAGE_SIZE + rows.length} of ${total.toLocaleString()}`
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
              <TableHead className="h-8 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Time</TableHead>
              <TableHead className="h-8 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Sev</TableHead>
              <TableHead className="h-8 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Event</TableHead>
              <TableHead className="h-8 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Actor</TableHead>
              <TableHead className="h-8 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">IP</TableHead>
              <TableHead className="h-8 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Result</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <EmptyRow text="Loading…" />
            ) : rows.length === 0 ? (
              <EmptyRow text={hasFilters ? 'No events match.' : 'No events yet.'} />
            ) : (
              rows.map((e, i) => (
                <TableRow
                  key={e.id}
                  onClick={() => setSelected(e)}
                  onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); setSelected(e); }}}
                  role="button"
                  tabIndex={0}
                  aria-label={`Inspect event ${e.eventType}`}
                  className={`cursor-pointer border-b border-border/50 transition-colors hover:bg-accent ${i % 2 === 1 ? 'bg-muted/30' : ''}`}
                >
                  <TableCell className="py-2 font-mono text-[11px] text-muted-foreground" title={new Date(e.timestamp).toLocaleString()}>
                    {relativeTime(e.timestamp)}
                  </TableCell>
                  <TableCell className="py-2"><SeverityBadge severity={e.severity} /></TableCell>
                  <TableCell className="py-2">
                    <div className="font-mono text-[12px] font-medium text-foreground">{e.eventType}</div>
                    {e.application && (
                      <div className="mt-0.5">
                        <ApplicationBadge name={e.application.name} slug={e.application.slug} />
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="py-2 text-[12px] text-muted-foreground">
                    {e.email ?? e.userId ?? '—'}
                  </TableCell>
                  <TableCell className="py-2 font-mono text-[11px] text-muted-foreground">
                    {e.ipAddress ?? '—'}
                  </TableCell>
                  <TableCell className="py-2">
                    <Outcome event={e.eventType} code={e.statusCode} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-[12px] text-muted-foreground">
          <span className="font-mono tabular-nums">{page} / {totalPages}</span>
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="sm" className="h-7 text-[11px]"
              disabled={page <= 1 || isFetching}
              onClick={() => setPage(p => Math.max(1, p - 1))}>
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </Button>
            <Button variant="outline" size="sm" className="h-7 text-[11px]"
              disabled={page >= totalPages || isFetching}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}>
              Next <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* Inspector drawer */}
      <Drawer open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DrawerContent className="w-full max-w-xl p-5 sm:p-6">
          {selected && (
            <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto">
              <DrawerHeader className="p-0">
                <div className="flex items-center gap-2">
                  <SeverityBadge severity={selected.severity} />
                  {selected.application && (
                    <ApplicationBadge name={selected.application.name} slug={selected.application.slug} />
                  )}
                </div>
                <DrawerTitle className="mt-2 font-mono text-[14px] font-semibold">
                  {selected.eventType}
                </DrawerTitle>
                <DrawerDescription className="font-mono text-[11px]">
                  {new Date(selected.timestamp).toLocaleString()} · {selected.id}
                </DrawerDescription>
              </DrawerHeader>

              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-y border-border py-4 text-[12px]">
                {[
                  ['IP Address',  selected.ipAddress],
                  ['Actor',       selected.email ?? selected.userId],
                  ['Endpoint',    selected.endpoint ? `${selected.method ?? ''} ${selected.endpoint}`.trim() : null],
                  ['HTTP Status', selected.statusCode != null ? String(selected.statusCode) : null],
                ].map(([label, value]) => value ? (
                  <div key={label as string}>
                    <dt className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</dt>
                    <dd className="mt-0.5 font-mono font-medium text-foreground">{value}</dd>
                  </div>
                ) : null)}
              </dl>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">Raw payload</span>
                  <Link href={`/events/${selected.id}`} className="text-[11px] font-medium text-primary hover:underline">
                    Full timeline →
                  </Link>
                </div>
                <pre className="max-h-72 overflow-auto rounded border border-border bg-muted/40 p-3 font-mono text-[10px] leading-relaxed">
                  {JSON.stringify(selected, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </DrawerContent>
      </Drawer>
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
      <TableCell colSpan={6} className="py-12 text-center text-[13px] text-muted-foreground">{text}</TableCell>
    </TableRow>
  );
}
