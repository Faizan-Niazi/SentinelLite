'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessageSquare,
  Search,
  Siren,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import type {
  Alert,
  AlertDetail,
  AlertDisposition,
  Paginated,
  Severity,
  UserSummary,
} from '@/lib/types';
import { relativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PageHeader, RefreshButton } from '@/components/page-header';
import { ApplicationBadge, SeverityBadge, StatusBadge } from '@/components/badges';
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
const PAGE_SIZE = 15;
const HIGH_RISK_COUNTRIES = ['Russia', 'North Korea', 'Iran', 'Nigeria'];

const STATUS_TABS: { value: string; label: string }[] = [
  { value: ALL, label: 'All' },
  { value: 'OPEN', label: 'Open' },
  { value: 'ACKNOWLEDGED', label: 'Acknowledged' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'FALSE_POSITIVE', label: 'False Positive' },
];

const DISPOSITION_LABEL: Record<AlertDisposition, string> = {
  BENIGN: 'Benign',
  FALSE_POSITIVE: 'False Positive',
  TRUE_POSITIVE_NO_IMPACT: 'TP · No Impact',
  TRUE_POSITIVE: 'True Positive',
};

const DISPOSITIONS: { value: AlertDisposition; tone: string }[] = [
  { value: 'BENIGN', tone: 'border-success/40 bg-success/10 text-success' },
  { value: 'FALSE_POSITIVE', tone: 'border-border bg-muted text-foreground' },
  {
    value: 'TRUE_POSITIVE_NO_IMPACT',
    tone: 'border-severity-medium/40 bg-severity-medium/10 text-severity-medium',
  },
  {
    value: 'TRUE_POSITIVE',
    tone: 'border-severity-critical/40 bg-severity-critical/10 text-severity-critical',
  },
];

const SEV_RAIL: Record<Severity, string> = {
  CRITICAL: 'bg-severity-critical',
  HIGH: 'bg-severity-high',
  MEDIUM: 'bg-severity-medium',
  LOW: 'bg-severity-low',
};

interface StatusCounts {
  all: number;
  OPEN: number;
  ACKNOWLEDGED: number;
  RESOLVED: number;
  FALSE_POSITIVE: number;
}

export default function AlertsPage() {
  const [q, setQ] = useState('');
  const [severity, setSeverity] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => api<UserSummary>('/auth/me'),
  });
  const canEdit = me?.role === 'ADMIN' || me?.role === 'ANALYST';

  useEffect(() => {
    setPage(1);
  }, [q, severity, status]);

  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(PAGE_SIZE),
  });
  if (q.trim()) params.set('q', q.trim().slice(0, 200));
  if (severity !== ALL) params.set('severity', severity);
  if (status !== ALL) params.set('status', status);

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['alerts', page, q, severity, status],
    queryFn: () => api<Paginated<Alert>>(`/alerts?${params}`),
  });

  const { data: counts, refetch: refetchCounts } = useQuery({
    queryKey: ['alerts-status-counts'],
    queryFn: async (): Promise<StatusCounts> => {
      const [allRes, openRes, ackRes, resRes, fpRes] = await Promise.all([
        api<Paginated<Alert>>('/alerts?page=1&pageSize=1'),
        api<Paginated<Alert>>('/alerts?page=1&pageSize=1&status=OPEN'),
        api<Paginated<Alert>>('/alerts?page=1&pageSize=1&status=ACKNOWLEDGED'),
        api<Paginated<Alert>>('/alerts?page=1&pageSize=1&status=RESOLVED'),
        api<Paginated<Alert>>('/alerts?page=1&pageSize=1&status=FALSE_POSITIVE'),
      ]);
      return {
        all: allRes.total,
        OPEN: openRes.total,
        ACKNOWLEDGED: ackRes.total,
        RESOLVED: resRes.total,
        FALSE_POSITIVE: fpRes.total,
      };
    },
  });

  const rows = data?.items ?? [];
  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const curPage = Math.min(page, pageCount);
  const hasFilters = Boolean(q || severity !== ALL || status !== ALL);

  // Auto-select first alert on desktop when none selected or list changed
  useEffect(() => {
    if (rows.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !rows.some((r) => r.id === selectedId)) {
      setSelectedId(rows[0].id);
    }
  }, [rows, selectedId]);

  function tabCount(val: string): number | undefined {
    if (!counts) return undefined;
    if (val === ALL) return counts.all;
    return counts[val as keyof Omit<StatusCounts, 'all'>];
  }

  function handleSelect(id: string) {
    setSelectedId(id);
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
      setDrawerOpen(true);
    }
  }

  const pipeTotal = Math.max(1, counts?.all ?? 0);
  const segments = [
    {
      key: 'OPEN',
      label: 'Open',
      count: counts?.OPEN ?? 0,
      bar: 'bg-severity-high',
      dot: 'bg-severity-high',
    },
    {
      key: 'ACKNOWLEDGED',
      label: 'Acknowledged',
      count: counts?.ACKNOWLEDGED ?? 0,
      bar: 'bg-severity-medium',
      dot: 'bg-severity-medium',
    },
    {
      key: 'RESOLVED',
      label: 'Resolved',
      count: counts?.RESOLVED ?? 0,
      bar: 'bg-success',
      dot: 'bg-success',
    },
    {
      key: 'FALSE_POSITIVE',
      label: 'False Positive',
      count: counts?.FALSE_POSITIVE ?? 0,
      bar: 'bg-muted-foreground/60',
      dot: 'bg-muted-foreground/60',
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Alert Triage Workbench"
        description="Split-pane detection queue with live case preview and rapid disposition controls."
      >
        <RefreshButton
          spinning={isFetching}
          onClick={() => {
            refetch();
            refetchCounts();
          }}
        />
      </PageHeader>

      {/* Top Triage Pipeline Ribbon */}
      <div className="surface-tactical space-y-3 rounded-lg p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Triage Pipeline Distribution
          </span>
          <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] tabular-nums text-muted-foreground">
            {segments.map((seg) => (
              <span key={seg.key} className="inline-flex items-center gap-1.5">
                <span className={cn('h-2 w-2 rounded-full', seg.dot)} />
                <span>{seg.label}</span>
                <span className="font-semibold text-foreground">
                  {counts ? `${Math.round((seg.count / pipeTotal) * 100)}%` : '—'}
                </span>
              </span>
            ))}
          </div>
        </div>

        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
          {counts && counts.all > 0 ? (
            segments.map((seg) =>
              seg.count > 0 ? (
                <div
                  key={seg.key}
                  className={cn('h-full transition-all duration-200', seg.bar)}
                  style={{ width: `${(seg.count / pipeTotal) * 100}%` }}
                  title={`${seg.label}: ${seg.count}`}
                />
              ) : null,
            )
          ) : (
            <div className="h-full w-full bg-border/60" />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {STATUS_TABS.map((tab) => {
            const active = status === tab.value;
            const cnt = tabCount(tab.value);
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatus(tab.value)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'border-primary/40 bg-primary/10 text-primary'
                    : 'border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    'rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums',
                    active ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground',
                  )}
                >
                  {cnt != null ? cnt.toLocaleString() : '—'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Search & severity bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search alert title, rule ID, or description…"
            className="h-9 pl-8 text-[13px]"
            aria-label="Search alerts"
          />
        </div>
        <Select value={severity} onValueChange={setSeverity}>
          <SelectTrigger className="h-9 w-full text-xs sm:w-[170px]">
            <SelectValue placeholder="All severities" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All severities</SelectItem>
            {SEVERITIES.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="h-9 px-2.5 text-xs"
            onClick={() => {
              setQ('');
              setSeverity(ALL);
              setStatus(ALL);
            }}
          >
            Clear filters
          </Button>
        )}
        <span className="ml-auto font-mono text-xs tabular-nums text-muted-foreground">
          {isLoading ? (
            'Loading…'
          ) : isFetching ? (
            <span className="text-primary">Updating…</span>
          ) : (
            `${total === 0 ? '0' : `${(curPage - 1) * PAGE_SIZE + 1}–${Math.min(curPage * PAGE_SIZE, total)}`} of ${total.toLocaleString()}`
          )}
        </span>
      </div>

      {isError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-severity-critical/30 bg-severity-critical/5 px-4 py-2.5 text-xs text-severity-critical"
        >
          <span>Failed to load alerts.</span>
          <Button size="sm" variant="outline" onClick={() => refetch()} className="h-7 text-[11px]">
            Retry
          </Button>
        </div>
      )}

      {/* Desktop Master-Detail Split-Pane */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:items-start">
        {/* Left: Dense Alert Triage Queue */}
        <div
          className={cn(
            'surface-tactical overflow-hidden rounded-lg',
            selectedId ? 'xl:col-span-7' : 'xl:col-span-12',
          )}
        >
          <div className="flex items-center justify-between border-b border-border/70 bg-muted/30 px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span>Alert Triage Queue</span>
            <span>Select case to preview</span>
          </div>

          {isLoading ? (
            <div className="space-y-1.5 p-3">
              {Array.from({ length: 7 }).map((_, idx) => (
                <Skeleton key={idx} className="h-16 w-full rounded-md" />
              ))}
            </div>
          ) : isError ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Failed to load alerts.
            </div>
          ) : rows.length === 0 ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              {hasFilters ? 'No alerts match the current filters.' : 'No alerts raised yet.'}
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {rows.map((a) => {
                const isSelected = selectedId === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => handleSelect(a.id)}
                    aria-label={`Preview alert ${a.title}`}
                    className={cn(
                      'group relative flex w-full flex-col gap-2 py-3 pl-4 pr-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                      isSelected
                        ? 'bg-accent/80 ring-1 ring-inset ring-primary/30'
                        : 'hover:bg-accent/40',
                    )}
                  >
                    <span className={cn('absolute inset-y-0 left-0 w-1', SEV_RAIL[a.severity])} />
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 flex-1 text-[13px] font-semibold text-foreground group-hover:text-primary">
                        {a.title}
                      </p>
                      <span
                        className="shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground"
                        title={new Date(a.createdAt).toLocaleString()}
                      >
                        {relativeTime(a.createdAt)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <SeverityBadge severity={a.severity} />
                        {a.ruleId && (
                          <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {a.ruleId}
                          </span>
                        )}
                        {a.disposition && (
                          <span className="rounded border border-primary/25 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-primary">
                            {DISPOSITION_LABEL[a.disposition]}
                          </span>
                        )}
                      </div>
                      <StatusBadge status={a.status} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Persistent Live Case Preview & Rapid Triage Panel (xl+) */}
        {selectedId && (
          <aside className="surface-tactical hidden rounded-lg p-4 xl:sticky xl:top-6 xl:col-span-5 xl:block">
            <AlertPreviewPanel alertId={selectedId} canEdit={canEdit} />
          </aside>
        )}
      </div>

      {total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="font-mono tabular-nums">
            Page {curPage} of {pageCount}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              disabled={curPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              disabled={curPage >= pageCount}
              onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* Mobile Drawer Preview (<xl) */}
      <Drawer open={drawerOpen && Boolean(selectedId)} onOpenChange={setDrawerOpen}>
        <DrawerContent className="w-full max-w-xl p-5 sm:p-6">
          {selectedId && (
            <div className="flex h-full min-h-0 flex-col overflow-y-auto">
              <div className="relative mb-4">
                <DrawerHeader className="p-0 pr-10">
                  <DrawerTitle className="font-display text-base font-bold">
                    Case Preview
                  </DrawerTitle>
                  <DrawerDescription className="font-mono text-[11px]">
                    {selectedId}
                  </DrawerDescription>
                </DrawerHeader>
                <DrawerClose asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-8 w-8"
                    aria-label="Close alert preview"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </DrawerClose>
              </div>
              <AlertPreviewPanel alertId={selectedId} canEdit={canEdit} />
            </div>
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function AlertPreviewPanel({
  alertId,
  canEdit,
}: {
  alertId: string;
  canEdit: boolean;
}) {
  const qc = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['alert', alertId],
    queryFn: () => api<AlertDetail>(`/alerts/${alertId}`),
  });

  const patch = useMutation({
    mutationFn: (body: { status?: string; disposition?: string }) =>
      api(`/alerts/${alertId}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['alert', alertId] });
      qc.invalidateQueries({ queryKey: ['alerts'] });
      qc.invalidateQueries({ queryKey: ['alerts-status-counts'] });
      qc.invalidateQueries({ queryKey: ['overview'] });
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="py-10 text-center text-xs">
        <p className="text-severity-critical">Failed to load alert details.</p>
        <Button size="sm" variant="outline" className="mt-3" onClick={() => refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  const ev = data.event;
  const meta: Record<string, unknown> = ev?.metadata ?? {};
  const country = typeof meta.country === 'string' ? meta.country : undefined;
  const city = typeof meta.city === 'string' ? meta.city : undefined;
  const place = [city, country].filter(Boolean).join(', ');
  const flagged = meta.flagged === true || meta.malicious === true;
  const riskTags = buildRiskTags(data, country, flagged);
  const isFinalState = data.status === 'RESOLVED' || data.status === 'FALSE_POSITIVE';
  const busy = patch.isPending;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="border-b border-border/70 pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <SeverityBadge severity={data.severity} />
          <StatusBadge status={data.status} />
          {data.ruleId && (
            <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              {data.ruleId}
            </span>
          )}
        </div>
        <h3 className="mt-2 font-display text-base font-bold leading-snug tracking-tight text-foreground">
          {data.title}
        </h3>
        <div className="mt-1 flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
          <Clock className="h-3 w-3" />
          <span>{relativeTime(data.createdAt)}</span>
          <span>·</span>
          <span>{new Date(data.createdAt).toLocaleString()}</span>
        </div>
      </div>

      {/* Risk tags */}
      {riskTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {riskTags.map((t) => (
            <span
              key={t.label}
              className={cn(
                'inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-medium',
                t.tone,
              )}
            >
              {t.label}
            </span>
          ))}
        </div>
      )}

      {/* Triggering Event Facts */}
      {ev ? (
        <dl className="grid grid-cols-2 gap-2.5 rounded-md border border-border bg-muted/30 p-3 text-xs">
          <FactMini label="Event Type" value={ev.eventType} mono className="col-span-2" />
          <FactMini label="Actor" value={ev.email ?? ev.userId ?? '—'} mono />
          <FactMini
            label="Source IP"
            value={
              ev.ipAddress ? (
                <Link
                  href={`/events?q=${encodeURIComponent(ev.ipAddress)}`}
                  className="font-mono text-[11px] text-primary hover:underline"
                >
                  {ev.ipAddress}
                </Link>
              ) : (
                '—'
              )
            }
          />
          {ev.application && (
            <FactMini
              label="Source"
              value={<ApplicationBadge name={ev.application.name} slug={ev.application.slug} />}
            />
          )}
          {place && <FactMini label="Location" value={place} />}
          {ev.endpoint && (
            <FactMini
              label="Endpoint"
              value={`${ev.method ?? ''} ${ev.endpoint}`.trim()}
              mono
              className="col-span-2"
            />
          )}
        </dl>
      ) : (
        <p className="rounded-md border border-border bg-muted/20 p-3 text-xs text-muted-foreground">
          No triggering event linked.
        </p>
      )}

      {/* Linked Incident */}
      {data.incident && (
        <Link
          href="/incidents"
          className="flex items-center justify-between gap-2 rounded-md border border-primary/25 bg-primary/10 px-3 py-2 text-xs font-medium text-primary hover:bg-primary/15"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Siren className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{data.incident.title}</span>
          </span>
          <span className="shrink-0 font-mono text-[10px]">{data.incident.status}</span>
        </Link>
      )}

      {/* Inline Rapid Triage (role-gated) */}
      {canEdit && (
        <div className="space-y-2.5 rounded-md border border-border bg-card p-3">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Rapid Triage
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              disabled={busy || data.status === 'ACKNOWLEDGED' || isFinalState}
              onClick={() => patch.mutate({ status: 'ACKNOWLEDGED' })}
            >
              {data.status === 'ACKNOWLEDGED' ? 'Acknowledged' : 'Acknowledge'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              disabled={busy || isFinalState}
              onClick={() => patch.mutate({ status: 'RESOLVED' })}
            >
              {data.status === 'RESOLVED' ? 'Resolved' : 'Resolve'}
            </Button>
          </div>
          {isFinalState && (
            <p className="text-[11px] text-muted-foreground">
              Alert is in a final state ({data.status.replace(/_/g, ' ')}) and cannot be reopened.
            </p>
          )}
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            {DISPOSITIONS.map((d) => {
              const fpBlocked = d.value === 'FALSE_POSITIVE' && data.status === 'RESOLVED';
              return (
                <button
                  key={d.value}
                  type="button"
                  disabled={busy || fpBlocked}
                  onClick={() =>
                    patch.mutate(
                      d.value === 'FALSE_POSITIVE' && !isFinalState
                        ? { disposition: d.value, status: 'FALSE_POSITIVE' }
                        : { disposition: d.value },
                    )
                  }
                  className={cn(
                    'flex items-center justify-between gap-1 rounded border px-2 py-1.5 text-left text-[11px] font-medium transition-colors disabled:opacity-50',
                    data.disposition === d.value ? d.tone : 'border-border hover:bg-accent',
                  )}
                >
                  <span className="truncate">{DISPOSITION_LABEL[d.value]}</span>
                  {data.disposition === d.value && (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
          {patch.isError && (
            <p role="alert" className="text-[11px] text-severity-critical">
              {patch.error instanceof Error ? patch.error.message : 'Failed to update triage.'}
            </p>
          )}
        </div>
      )}

      {/* Recent Comments */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <MessageSquare className="h-3 w-3" />
          Recent Notes ({data.comments.length})
        </div>
        {data.comments.length === 0 ? (
          <p className="text-xs text-muted-foreground">No analyst notes yet.</p>
        ) : (
          <div className="space-y-1.5">
            {data.comments.slice(-3).map((c) => (
              <div
                key={c.id}
                className="rounded-md border border-border/60 bg-muted/25 px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-[10px] font-semibold text-foreground">
                    {c.author}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                    {relativeTime(c.createdAt)}
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">{c.body}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Primary Workspace CTA */}
      <Button asChild className="w-full" size="sm">
        <Link href={`/alerts/${data.id}`}>
          Open Full Case Workspace <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </Button>
    </div>
  );
}

function buildRiskTags(data: AlertDetail, country: string | undefined, flagged: boolean) {
  const tags: { label: string; tone: string }[] = [];
  const criticalTone = 'border-severity-critical/30 bg-severity-critical/10 text-severity-critical';
  const mediumTone = 'border-severity-medium/30 bg-severity-medium/10 text-severity-medium';
  if (flagged) tags.push({ label: 'Malicious IP', tone: criticalTone });
  if (data.event?.eventType === 'LOGIN_FAILED') {
    tags.push({ label: 'Failed logins', tone: criticalTone });
  }
  if (data.ruleId?.includes('brute')) {
    tags.push({ label: 'Brute force', tone: criticalTone });
  }
  if (data.ruleId?.includes('privilege')) {
    tags.push({ label: 'Privilege escalation', tone: mediumTone });
  }
  if (data.ruleId?.includes('export')) {
    tags.push({ label: 'Data exfiltration', tone: mediumTone });
  }
  if (data.ruleId?.includes('takeover') || data.ruleId?.includes('mfa')) {
    tags.push({ label: 'Account takeover risk', tone: criticalTone });
  }
  if (country && HIGH_RISK_COUNTRIES.includes(country)) {
    tags.push({ label: 'High-risk country', tone: mediumTone });
  }
  return tags;
}

function FactMini({
  label,
  value,
  mono,
  className,
}: {
  label: string;
  value: React.ReactNode;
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
