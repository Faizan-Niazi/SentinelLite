'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Check,
  Copy,
  FileSearch,
  KeyRound,
  Search,
  Settings2,
  ShieldAlert,
  Siren,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { AuditLog } from '@/lib/types';
import { cn } from '@/lib/utils';
import { PageHeader, RefreshButton } from '@/components/page-header';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const PAGE_SIZE = 100;

type AuditCategory = 'ALL' | 'AUTH_MFA' | 'ALERTS' | 'INCIDENTS' | 'RULES_IAM';

const CATEGORY_CARDS: {
  value: AuditCategory;
  label: string;
  subtitle: string;
  icon: typeof FileSearch;
  badgeTone: string;
}[] = [
  {
    value: 'ALL',
    label: 'All Records',
    subtitle: 'Full ledger',
    icon: FileSearch,
    badgeTone: 'border-border bg-muted text-foreground',
  },
  {
    value: 'AUTH_MFA',
    label: 'Auth & MFA',
    subtitle: 'Logins, TOTP, JTI',
    icon: KeyRound,
    badgeTone: 'border-primary/30 bg-primary/10 text-primary',
  },
  {
    value: 'ALERTS',
    label: 'Alert Triage',
    subtitle: 'Dispositions & notes',
    icon: ShieldAlert,
    badgeTone: 'border-severity-high/30 bg-severity-high/10 text-severity-high',
  },
  {
    value: 'INCIDENTS',
    label: 'Incident Ops',
    subtitle: 'Cases & containment',
    icon: Siren,
    badgeTone: 'border-severity-medium/30 bg-severity-medium/10 text-severity-medium',
  },
  {
    value: 'RULES_IAM',
    label: 'Rules & IAM',
    subtitle: 'Config, keys & users',
    icon: Settings2,
    badgeTone: 'border-success/30 bg-success/10 text-success',
  },
];

function classifyAudit(log: AuditLog): Exclude<AuditCategory, 'ALL'> {
  const action = log.action.toUpperCase();
  const target = log.targetType.toUpperCase();
  if (
    action.includes('LOGIN') ||
    action.includes('LOGOUT') ||
    action.includes('MFA') ||
    action.includes('PASSWORD') ||
    action.includes('SESSION') ||
    action.includes('LOCKED')
  ) {
    return 'AUTH_MFA';
  }
  if (action.includes('ALERT') || target.includes('ALERT')) {
    return 'ALERTS';
  }
  if (action.includes('INCIDENT') || target.includes('INCIDENT')) {
    return 'INCIDENTS';
  }
  return 'RULES_IAM';
}

function categoryMeta(cat: Exclude<AuditCategory, 'ALL'>) {
  return CATEGORY_CARDS.find((c) => c.value === cat) ?? CATEGORY_CARDS[4];
}

function actionBadgeTone(log: AuditLog): string {
  const action = log.action.toUpperCase();
  if (action.includes('FAILED') || action.includes('LOCKED') || action.includes('DELETED')) {
    return 'border-severity-critical/30 bg-severity-critical/10 text-severity-critical';
  }
  return categoryMeta(classifyAudit(log)).badgeTone;
}

function initialsFromEmail(email: string): string {
  const local = email.split('@')[0] ?? email;
  const parts = local.split(/[._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return local.slice(0, 2).toUpperCase();
}

function parseDetails(raw: string | null): {
  isJson: boolean;
  entries: [string, string][];
  pretty: string;
  rawValue: unknown;
} {
  if (!raw) {
    return { isJson: false, entries: [], pretty: '', rawValue: null };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const entries = Object.entries(parsed as Record<string, unknown>).map(([k, v]) => [
        k,
        typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v),
      ]) as [string, string][];
      return {
        isJson: true,
        entries,
        pretty: JSON.stringify(parsed, null, 2),
        rawValue: parsed,
      };
    }
    return {
      isJson: true,
      entries: [],
      pretty: JSON.stringify(parsed, null, 2),
      rawValue: parsed,
    };
  } catch {
    return { isJson: false, entries: [], pretty: raw, rawValue: raw };
  }
}

export default function AuditPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<AuditCategory>('ALL');
  const [page, setPage] = useState(1);
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);

  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if (search.trim()) params.set('q', search.trim().slice(0, 200));

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['audit-logs', page, search],
    queryFn: () =>
      api<{ items: AuditLog[]; total: number; page: number; pageSize: number }>(
        `/audit-logs?${params}`,
      ),
  });

  const allRows = data?.items ?? [];

  const counts = useMemo(() => {
    const map: Record<AuditCategory, number> = {
      ALL: data?.total ?? allRows.length,
      AUTH_MFA: 0,
      ALERTS: 0,
      INCIDENTS: 0,
      RULES_IAM: 0,
    };
    for (const log of allRows) {
      map[classifyAudit(log)] += 1;
    }
    return map;
  }, [allRows, data?.total]);

  const rows =
    category === 'ALL'
      ? allRows
      : allRows.filter((log) => classifyAudit(log) === category);

  const parsedSelected = useMemo(
    () => (selectedLog ? parseDetails(selectedLog.details) : null),
    [selectedLog],
  );

  function copyRecordJson() {
    if (!selectedLog || !parsedSelected) return;
    const payload = {
      id: selectedLog.id,
      createdAt: selectedLog.createdAt,
      category: classifyAudit(selectedLog),
      actorEmail: selectedLog.actorEmail,
      action: selectedLog.action,
      targetType: selectedLog.targetType,
      targetId: selectedLog.targetId,
      details: parsedSelected.rawValue,
    };
    navigator.clipboard?.writeText(JSON.stringify(payload, null, 2));
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 1800);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Audit Log"
        description="Forensic compliance ledger of authentication, MFA, triage, and IAM actions."
      >
        <RefreshButton spinning={isFetching} onClick={() => refetch()} />
      </PageHeader>

      {/* 5 Interactive Category KPI Filter Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {CATEGORY_CARDS.map((card) => {
          const Icon = card.icon;
          const active = category === card.value;
          return (
            <button
              key={card.value}
              type="button"
              onClick={() => setCategory(card.value)}
              className={cn(
                'surface-tactical flex flex-col justify-between gap-2 rounded-lg p-3.5 text-left transition-colors duration-200',
                active
                  ? 'border-primary bg-primary/5'
                  : 'hover:border-primary/40 hover:bg-accent/30',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-muted-foreground">{card.label}</span>
                <div
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded border',
                    card.badgeTone,
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                </div>
              </div>
              <div>
                {isLoading ? (
                  <Skeleton className="h-7 w-12" />
                ) : (
                  <div className="font-display text-2xl font-bold tabular-nums text-foreground">
                    {counts[card.value].toLocaleString()}
                  </div>
                )}
                <div className="font-mono text-[10px] text-muted-foreground">{card.subtitle}</div>
              </div>
            </button>
          );
        })}
      </div>

      {isError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-severity-critical/30 bg-severity-critical/10 px-4 py-3 text-sm"
        >
          <span className="text-severity-critical">Failed to load audit logs.</span>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      )}

      <Card className="surface-tactical overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-2.5">
          <div className="relative min-w-[200px] max-w-sm flex-1">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="audit-search"
              placeholder="Search actor, action, target ID…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value.slice(0, 200));
                setPage(1);
              }}
              maxLength={200}
              className="h-8 pl-8 text-xs"
              aria-label="Search audit logs"
            />
          </div>
          <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
            {isLoading
              ? 'Loading…'
              : category === 'ALL'
                ? `${data?.total.toLocaleString() ?? 0} entries`
                : `${rows.length} shown on page`}
          </span>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="border-b border-border hover:bg-transparent">
              <TableHead className="h-9 w-44 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Timestamp
              </TableHead>
              <TableHead className="h-9 w-32 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Category
              </TableHead>
              <TableHead className="h-9 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Actor
              </TableHead>
              <TableHead className="h-9 w-52 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Action
              </TableHead>
              <TableHead className="h-9 w-40 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Target
              </TableHead>
              <TableHead className="h-9 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Summary
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 8 }).map((_, idx) => (
                <TableRow key={idx} className="hover:bg-transparent">
                  <TableCell colSpan={6} className="py-2.5">
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={6} className="py-12 text-center text-sm text-muted-foreground">
                  {search || category !== 'ALL'
                    ? 'No audit entries match your filters.'
                    : 'No audit entries recorded yet.'}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((log, i) => {
                const cat = classifyAudit(log);
                const meta = categoryMeta(cat);
                return (
                  <TableRow
                    key={log.id}
                    tabIndex={0}
                    role="button"
                    onClick={() => {
                      setCopiedJson(false);
                      setSelectedLog(log);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setCopiedJson(false);
                        setSelectedLog(log);
                      }
                    }}
                    className={cn(
                      'cursor-pointer border-b border-border/50 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                      i % 2 === 1 && 'bg-muted/25',
                    )}
                  >
                    <TableCell className="whitespace-nowrap py-2.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                      {new Date(log.createdAt).toLocaleString()}
                    </TableCell>
                    <TableCell className="whitespace-nowrap py-2.5">
                      <span
                        className={cn(
                          'inline-flex rounded border px-1.5 py-0.5 text-[10px] font-medium',
                          meta.badgeTone,
                        )}
                      >
                        {meta.label}
                      </span>
                    </TableCell>
                    <TableCell className="py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-border bg-muted font-mono text-[10px] font-semibold text-foreground">
                          {initialsFromEmail(log.actorEmail)}
                        </span>
                        <span className="max-w-[180px] truncate font-mono text-[11px] text-foreground">
                          {log.actorEmail}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="py-2.5">
                      <span
                        className={cn(
                          'inline-flex items-center rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide',
                          actionBadgeTone(log),
                        )}
                      >
                        {log.action}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap py-2.5">
                      <span className="inline-flex items-center gap-1 rounded border border-border bg-muted/60 px-2 py-0.5 font-mono text-[10px]">
                        <span className="text-foreground">{log.targetType}</span>
                        {log.targetId && (
                          <span className="text-muted-foreground">
                            · {log.targetId.slice(0, 8)}
                          </span>
                        )}
                      </span>
                    </TableCell>
                    <TableCell
                      className="max-w-[240px] truncate py-2.5 text-xs text-muted-foreground"
                      title={log.details ?? undefined}
                    >
                      {log.details ?? '—'}
                    </TableCell>
                  </TableRow>
                );
              })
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
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="h-7 text-[11px]"
              >
                Prev
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page * PAGE_SIZE >= data.total}
                onClick={() => setPage((p) => p + 1)}
                className="h-7 text-[11px]"
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Full Forensic Record Drawer */}
      <Drawer
        open={!!selectedLog}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
      >
        <DrawerContent className="w-full max-w-xl p-5 sm:p-6">
          {selectedLog && parsedSelected && (
            <div className="flex h-full min-h-0 flex-col">
              <div className="relative">
                <DrawerHeader className="p-0 pb-4 pr-10">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        'inline-flex rounded border px-2 py-0.5 text-[10px] font-medium',
                        categoryMeta(classifyAudit(selectedLog)).badgeTone,
                      )}
                    >
                      {categoryMeta(classifyAudit(selectedLog)).label}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide',
                        actionBadgeTone(selectedLog),
                      )}
                    >
                      {selectedLog.action}
                    </span>
                  </div>
                  <DrawerTitle className="mt-2 font-display text-lg text-foreground">
                    Forensic Record
                  </DrawerTitle>
                  <DrawerDescription>
                    Recorded {new Date(selectedLog.createdAt).toLocaleString()}
                  </DrawerDescription>
                </DrawerHeader>
                <DrawerClose asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-8 w-8"
                    aria-label="Close forensic record drawer"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </DrawerClose>
              </div>

              <div className="mt-5 flex-1 space-y-5 overflow-y-auto pr-1">
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={copyRecordJson}
                    className="h-8 text-xs"
                  >
                    {copiedJson ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-success" /> Copied JSON
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copy JSON
                      </>
                    )}
                  </Button>
                </div>

                <dl className="surface-tactical grid grid-cols-1 gap-4 rounded-lg p-4 sm:grid-cols-2">
                  <DetailField label="Actor" value={selectedLog.actorEmail} mono />
                  <DetailField label="Target Type" value={selectedLog.targetType} mono />
                  <DetailField
                    label="Target ID"
                    value={selectedLog.targetId ?? '—'}
                    mono
                    className="sm:col-span-2"
                  />
                  <DetailField
                    label="Audit Entry ID"
                    value={selectedLog.id}
                    mono
                    className="sm:col-span-2"
                  />
                  <DetailField
                    label="Timestamp (ISO-8601)"
                    value={new Date(selectedLog.createdAt).toISOString()}
                    mono
                    className="sm:col-span-2"
                  />
                </dl>

                {parsedSelected.entries.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Unwrapped Details
                    </div>
                    <dl className="divide-y divide-border rounded-lg border border-border bg-card">
                      {parsedSelected.entries.map(([key, val]) => (
                        <div
                          key={key}
                          className="flex flex-col gap-0.5 px-3.5 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                        >
                          <dt className="font-mono text-[11px] text-muted-foreground">{key}</dt>
                          <dd className="break-all font-mono text-xs text-foreground">{val}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {parsedSelected.isJson ? 'Formatted JSON Payload' : 'Raw Details'}
                  </div>
                  <pre className="whitespace-pre-wrap break-words rounded-lg border border-shell-border bg-shell p-4 font-mono text-xs leading-relaxed text-shell-foreground">
                    {parsedSelected.pretty || 'No additional details recorded.'}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function DetailField({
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
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </dt>
      <dd className={cn('mt-1 break-all text-sm text-foreground', mono && 'font-mono text-xs')}>
        {value}
      </dd>
    </div>
  );
}
