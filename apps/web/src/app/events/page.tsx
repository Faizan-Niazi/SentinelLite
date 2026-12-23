'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Filter,
  Globe,
  Search,
  Server,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { EventFacets, Paginated, SecurityEvent, Severity } from '@/lib/types';
import { relativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PageHeader, RefreshButton } from '@/components/page-header';
import { SeverityBadge, ApplicationBadge } from '@/components/badges';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';

const SEVERITIES: Severity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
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

function isFailureEvent(e: SecurityEvent): boolean {
  if (e.statusCode != null && e.statusCode >= 400) return true;
  return FAILURE_RE.test(e.eventType.toUpperCase());
}

const SEV_RANK: Record<Severity, number> = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  CRITICAL: 4,
};

const SEV_RAIL: Record<Severity, string> = {
  CRITICAL: 'bg-severity-critical',
  HIGH: 'bg-severity-high',
  MEDIUM: 'bg-severity-medium',
  LOW: 'bg-severity-low',
};

const SEV_PILL_ACTIVE: Record<Severity, string> = {
  CRITICAL: 'border-severity-critical/40 bg-severity-critical/10 text-severity-critical',
  HIGH: 'border-severity-high/40 bg-severity-high/10 text-severity-high',
  MEDIUM: 'border-severity-medium/40 bg-severity-medium/10 text-severity-medium',
  LOW: 'border-severity-low/40 bg-severity-low/10 text-severity-low',
};

function MethodStatusPill({ event }: { event: SecurityEvent }) {
  const code = event.statusCode;
  const method = event.method?.toUpperCase();
  if (code != null) {
    const cls =
      code >= 500
        ? 'border-severity-critical/30 bg-severity-critical/10 text-severity-critical'
        : code >= 400
          ? 'border-severity-medium/30 bg-severity-medium/10 text-severity-medium'
          : 'border-success/30 bg-success/10 text-success';
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums',
          cls,
        )}
      >
        {method ? <span>{method}</span> : null}
        <span>{code}</span>
      </span>
    );
  }
  const fail = FAILURE_RE.test(event.eventType.toUpperCase());
  return (
    <span
      className={cn(
        'inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold',
        fail
          ? 'border-severity-medium/30 bg-severity-medium/10 text-severity-medium'
          : 'border-success/30 bg-success/10 text-success',
      )}
    >
      {method ? `${method} · ` : ''}
      {fail ? 'FAIL' : 'OK'}
    </span>
  );
}

function EventsPageContent() {
  const searchParams = useSearchParams();
  const initialQ = (searchParams.get('q') ?? '').slice(0, 200);

  const [q, setQ] = useState(initialQ);
  const [app, setApp] = useState(ALL);
  const [severity, setSeverity] = useState<string>(ALL);
  const [eventType, setEventType] = useState(ALL);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<SecurityEvent | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const paramQ = (searchParams.get('q') ?? '').slice(0, 200);
    if (paramQ) setQ(paramQ);
  }, [searchParams]);

  const dq = useDebounced(q.trim().slice(0, 200));

  useEffect(() => {
    setPage(1);
  }, [dq, app, severity, eventType]);

  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(PAGE_SIZE),
  });
  if (dq) params.set('q', dq);
  if (app !== ALL) params.set('application', app);
  if (severity !== ALL) params.set('severity', severity);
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

  const rows = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const shownPage = data?.page ?? page;
  const hasFilters = Boolean(q || app !== ALL || severity !== ALL || eventType !== ALL);

  useEffect(() => {
    if (data && page > totalPages) setPage(totalPages);
  }, [data, page, totalPages]);

  // Auto-select first event on desktop load / when current selection leaves the stream
  useEffect(() => {
    if (rows.length === 0) {
      setSelected(null);
      return;
    }
    const stillVisible = selected && rows.some((r) => r.id === selected.id);
    if (!stillVisible) {
      setSelected(rows[0]);
      setCopied(false);
    }
  }, [rows, selected]);

  const pageStats = useMemo(() => {
    const failures = rows.filter(isFailureEvent).length;
    const ips = new Set(rows.map((r) => r.ipAddress).filter((ip): ip is string => Boolean(ip)));
    const sources = new Set(rows.map((r) => r.application?.slug ?? r.applicationId));
    return { failures, uniqueIps: ips.size, activeSources: sources.size };
  }, [rows]);

  // 24-bar distribution across loaded stream ordered oldest -> newest
  const distBars = useMemo(() => {
    const BAR_COUNT = 24;
    if (rows.length === 0) {
      return Array.from({ length: BAR_COUNT }, (_, i) => ({
        idx: i,
        count: 0,
        severity: null as Severity | null,
      }));
    }
    const ordered = [...rows].reverse();
    const minT = new Date(ordered[0].timestamp).getTime();
    const maxT = new Date(ordered[ordered.length - 1].timestamp).getTime();
    const span = Math.max(1, maxT - minT);

    const buckets = Array.from({ length: BAR_COUNT }, (_, i) => ({
      idx: i,
      count: 0,
      severity: null as Severity | null,
    }));

    ordered.forEach((ev, idx) => {
      const t = new Date(ev.timestamp).getTime();
      const bIdx =
        maxT === minT
          ? Math.min(BAR_COUNT - 1, Math.floor((idx / Math.max(1, ordered.length)) * BAR_COUNT))
          : Math.min(BAR_COUNT - 1, Math.floor(((t - minT) / span) * BAR_COUNT));
      const b = buckets[bIdx];
      b.count += 1;
      if (!b.severity || SEV_RANK[ev.severity] > SEV_RANK[b.severity]) {
        b.severity = ev.severity;
      }
    });
    return buckets;
  }, [rows]);

  const maxBar = distBars.reduce((m, b) => Math.max(m, b.count), 1);

  function selectEvent(ev: SecurityEvent) {
    setCopied(false);
    setSelected(ev);
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
      setDrawerOpen(true);
    }
  }

  function copyRawJson() {
    if (!selected) return;
    navigator.clipboard?.writeText(JSON.stringify(selected, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function filterByIp(ip: string) {
    setQ(ip);
    setDrawerOpen(false);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Event Explorer"
        description="Split-pane forensic log workbench across all connected telemetry sources."
      >
        <RefreshButton spinning={isFetching} onClick={() => refetch()} />
      </PageHeader>

      {/* Top Telemetry Strip */}
      <div className="surface-tactical grid grid-cols-1 gap-4 rounded-lg p-4 lg:grid-cols-12 lg:items-center">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
          <MiniStat
            label="Matched Events"
            value={isLoading ? '—' : total.toLocaleString()}
            icon={Activity}
            tone="text-primary"
          />
          <MiniStat
            label="Failures / 4xx-5xx"
            value={isLoading ? '—' : pageStats.failures.toLocaleString()}
            sub="on page"
            icon={AlertTriangle}
            tone={pageStats.failures > 0 ? 'text-severity-high' : 'text-success'}
          />
          <MiniStat
            label="Unique IPs"
            value={isLoading ? '—' : pageStats.uniqueIps.toLocaleString()}
            sub="on page"
            icon={Globe}
            tone="text-foreground"
          />
          <MiniStat
            label="Active Sources"
            value={isLoading ? '—' : pageStats.activeSources.toLocaleString()}
            sub="on page"
            icon={Server}
            tone="text-success"
          />
        </div>

        {/* 24-Bar Visual Severity / Activity Distribution Strip */}
        <div className="border-t border-border/60 pt-3 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
          <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <span>Stream Activity (24 buckets)</span>
            <span className="tabular-nums">
              {rows.length} loaded
            </span>
          </div>
          <div className="flex h-12 items-end gap-1 rounded-md border border-border/60 bg-muted/30 px-2 py-1.5">
            {distBars.map((b) => {
              const heightPct = b.count > 0 ? Math.max(20, Math.round((b.count / maxBar) * 100)) : 10;
              return (
                <div
                  key={b.idx}
                  className={cn(
                    'flex-1 rounded-sm transition-colors duration-200',
                    b.severity ? SEV_RAIL[b.severity] : 'bg-border/70',
                  )}
                  style={{ height: `${heightPct}%` }}
                  title={
                    b.count > 0
                      ? `Bucket ${b.idx + 1}: ${b.count} event${b.count === 1 ? '' : 's'} (max ${b.severity})`
                      : `Bucket ${b.idx + 1}: 0 events`
                  }
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Tactical Query Bar */}
      <div className="surface-tactical space-y-3 rounded-lg p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value.slice(0, 200))}
              placeholder="Filter event type, actor email, IP address, endpoint…"
              className="h-9 pl-8 font-mono text-xs"
              maxLength={200}
              aria-label="Search security events"
            />
          </div>
          <FSel
            value={app}
            onChange={setApp}
            placeholder="All sources"
            options={(facets?.applications ?? []).map((a) => ({
              value: a.slug,
              label: a.name,
            }))}
          />
          <FSel
            value={eventType}
            onChange={setEventType}
            placeholder="All event types"
            options={(facets?.eventTypes ?? []).map((t) => ({
              value: t,
              label: t,
            }))}
          />
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              className="h-9 px-2.5 text-xs"
              onClick={() => {
                setQ('');
                setApp(ALL);
                setSeverity(ALL);
                setEventType(ALL);
              }}
            >
              Clear
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSeverity(ALL)}
              className={cn(
                'rounded-md border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider transition-colors',
                severity === ALL
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              All
            </button>
            {SEVERITIES.map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverity(sev)}
                className={cn(
                  'rounded-md border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider transition-colors',
                  severity === sev
                    ? SEV_PILL_ACTIVE[sev]
                    : 'border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                {sev}
              </button>
            ))}
          </div>

          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            {isLoading ? (
              'Querying telemetry…'
            ) : isFetching ? (
              <span className="text-primary">Refreshing stream…</span>
            ) : total === 0 ? (
              '0 events'
            ) : (
              `${(shownPage - 1) * PAGE_SIZE + 1}–${(shownPage - 1) * PAGE_SIZE + rows.length} of ${total.toLocaleString()}`
            )}
          </span>
        </div>
      </div>

      {isError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-severity-critical/30 bg-severity-critical/5 px-4 py-2.5 text-xs text-severity-critical"
        >
          <span>Failed to load security events.</span>
          <Button size="sm" variant="outline" onClick={() => refetch()} className="h-7 text-[11px]">
            Retry
          </Button>
        </div>
      )}

      {/* Desktop Master-Detail Split-Pane */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:items-start">
        {/* Left: High-density Log Stream */}
        <div
          className={cn(
            'surface-tactical overflow-hidden rounded-lg',
            selected ? 'xl:col-span-7' : 'xl:col-span-12',
          )}
        >
          <div className="flex items-center justify-between border-b border-border/70 bg-muted/30 px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span>Live Log Stream</span>
            <span>Click row to inspect</span>
          </div>

          {isLoading ? (
            <div className="space-y-1.5 p-3">
              {Array.from({ length: 10 }).map((_, idx) => (
                <Skeleton key={idx} className="h-14 w-full rounded-md" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              {hasFilters
                ? 'No security events match your active filters.'
                : 'No telemetry events ingested yet.'}
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {rows.map((e) => {
                const isSelected = selected?.id === e.id;
                return (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => selectEvent(e)}
                    aria-label={`Inspect event ${e.eventType}`}
                    className={cn(
                      'group relative flex w-full flex-col gap-1.5 py-2.5 pl-4 pr-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                      isSelected
                        ? 'bg-accent/80 ring-1 ring-inset ring-primary/30'
                        : 'hover:bg-accent/40',
                    )}
                  >
                    <span
                      className={cn('absolute inset-y-0 left-0 w-1', SEV_RAIL[e.severity])}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span
                          className="shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground"
                          title={new Date(e.timestamp).toISOString()}
                        >
                          {relativeTime(e.timestamp)}
                        </span>
                        <MethodStatusPill event={e} />
                        <span className="truncate font-mono text-xs font-semibold text-foreground group-hover:text-primary">
                          {e.eventType}
                        </span>
                      </div>
                      <SeverityBadge severity={e.severity} />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-muted-foreground">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="truncate">{e.email ?? e.userId ?? 'anonymous'}</span>
                        <span>·</span>
                        <span className="tabular-nums text-foreground">
                          {e.ipAddress ?? '—'}
                        </span>
                        {e.endpoint && (
                          <>
                            <span className="hidden sm:inline">·</span>
                            <span className="hidden max-w-[200px] truncate sm:inline">
                              {e.endpoint}
                            </span>
                          </>
                        )}
                      </div>
                      {e.application && (
                        <ApplicationBadge name={e.application.name} slug={e.application.slug} />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Persistent Docked Forensic Telemetry Inspector (xl+) */}
        {selected && (
          <aside className="surface-tactical hidden rounded-lg p-4 xl:sticky xl:top-20 xl:col-span-5 xl:block xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto">
            <ForensicInspector
              event={selected}
              copied={copied}
              onCopy={copyRawJson}
              onFilterIp={filterByIp}
            />
          </aside>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="font-mono tabular-nums">
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              disabled={page <= 1 || isFetching}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              disabled={page >= totalPages || isFetching}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* Slide-Over Event Inspector Drawer (<xl viewports) */}
      <Drawer open={drawerOpen && Boolean(selected)} onOpenChange={setDrawerOpen}>
        <DrawerContent className="w-full max-w-xl p-5 sm:p-6">
          {selected && (
            <div className="flex h-full min-h-0 flex-col overflow-y-auto">
              <div className="relative mb-4">
                <DrawerHeader className="p-0 pr-10">
                  <DrawerTitle className="font-display text-base font-bold">
                    Forensic Inspector
                  </DrawerTitle>
                  <DrawerDescription className="font-mono text-[11px]">
                    {selected.id}
                  </DrawerDescription>
                </DrawerHeader>
                <DrawerClose asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-8 w-8"
                    aria-label="Close event inspector"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </DrawerClose>
              </div>
              <ForensicInspector
                event={selected}
                copied={copied}
                onCopy={copyRawJson}
                onFilterIp={filterByIp}
              />
            </div>
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function ForensicInspector({
  event,
  copied,
  onCopy,
  onFilterIp,
}: {
  event: SecurityEvent;
  copied: boolean;
  onCopy: () => void;
  onFilterIp: (ip: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="border-b border-border/70 pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <SeverityBadge severity={event.severity} />
          <MethodStatusPill event={event} />
          {event.application && (
            <ApplicationBadge name={event.application.name} slug={event.application.slug} />
          )}
        </div>
        <h3 className="mt-2 break-all font-display text-base font-bold tracking-tight text-foreground">
          {event.eventType}
        </h3>
        <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
          {new Date(event.timestamp).toLocaleString()} · {event.id}
        </p>
      </div>

      {/* Quick actions */}
      <div className="flex flex-wrap items-center gap-2">
        {event.ipAddress && (
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => onFilterIp(event.ipAddress ?? '')}
          >
            <Filter className="h-3.5 w-3.5" /> Filter this IP
          </Button>
        )}
        <Button asChild size="sm" className="h-8 text-xs">
          <Link href={`/events/${event.id}`}>
            Full Forensics View <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>

      {/* Structured fact grid */}
      <dl className="grid grid-cols-1 gap-3 rounded-md border border-border bg-muted/30 p-3.5 text-xs sm:grid-cols-2">
        <FactItem label="Source IP" value={event.ipAddress ?? '—'} mono />
        <FactItem label="Actor" value={event.email ?? event.userId ?? '—'} mono />
        <FactItem
          label="Endpoint"
          value={event.endpoint ? `${event.method ?? ''} ${event.endpoint}`.trim() : '—'}
          mono
          className="sm:col-span-2"
        />
        <FactItem
          label="HTTP Status"
          value={event.statusCode != null ? String(event.statusCode) : '—'}
          mono
        />
        <FactItem
          label="Observed (ISO)"
          value={new Date(event.timestamp).toISOString()}
          mono
        />
        {event.userAgent && (
          <FactItem label="User Agent" value={event.userAgent} className="sm:col-span-2" />
        )}
      </dl>

      {/* Raw JSON viewer */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Raw JSON Payload
          </span>
          <Button size="sm" variant="outline" onClick={onCopy} className="h-7 text-[11px]">
            {copied ? (
              <>
                <Check className="h-3 w-3 text-success" /> Copied
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" /> Copy JSON
              </>
            )}
          </Button>
        </div>
        <pre className="max-h-72 overflow-auto rounded-md border border-border bg-muted/40 p-3 font-mono text-[11px] leading-relaxed text-foreground">
          {JSON.stringify(event, null, 2)}
        </pre>
      </div>
    </div>
  );
}

export default function EventsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[70vh] w-full" />}>
      <EventsPageContent />
    </Suspense>
  );
}

function MiniStat({
  label,
  value,
  sub,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
}) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        <Icon className={cn('h-3 w-3 shrink-0', tone)} />
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span className="font-display text-2xl font-bold leading-none tabular-nums text-foreground">
          {value}
        </span>
        {sub && <span className="font-mono text-[10px] text-muted-foreground">{sub}</span>}
      </div>
    </div>
  );
}

function FactItem({
  label,
  value,
  mono,
  className,
}: {
  label: string;
  value: string;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="font-mono text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </dt>
      <dd className={cn('mt-0.5 break-all text-foreground', mono && 'font-mono text-[11px]')}>
        {value}
      </dd>
    </div>
  );
}

function FSel({
  value,
  onChange,
  placeholder,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  options: { value: string; label: string }[];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-9 w-full text-xs sm:w-[175px]">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{placeholder}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
