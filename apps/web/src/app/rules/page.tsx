'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowRight,
  Cpu,
  Database,
  KeyRound,
  LayoutGrid,
  List,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { DetectionRule, Severity, UserSummary } from '@/lib/types';
import { cn } from '@/lib/utils';
import { PageHeader, RefreshButton } from '@/components/page-header';
import { SeverityBadge } from '@/components/badges';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

type TacticCode = 'TA0006' | 'TA0004' | 'TA0010' | 'TA0040';
type ViewMode = 'cards' | 'table';

const EVENT_OPTIONS = [
  'LOGIN_FAILED',
  'LOGIN_SUCCESS',
  'LOGOUT',
  'PASSWORD_RESET',
  'ACCOUNT_LOCKED',
  'MFA_FAILED',
  'MFA_SUCCESS',
  'USER_CREATED',
  'USER_UPDATED',
  'USER_DELETED',
  'ROLE_CHANGED',
  'BOOKING_CREATED',
  'BOOKING_UPDATED',
  'BOOKING_CANCELLED',
  'PAYMENT_SUCCESS',
  'PAYMENT_FAILED',
  'DATA_EXPORT',
  'RATE_LIMIT_TRIGGERED',
  'INVALID_TOKEN',
  'ACCESS_DENIED',
  'SUSPICIOUS_REQUEST',
  'SERVER_ERROR',
];

const MITRE_TACTICS: {
  code: TacticCode;
  name: string;
  description: string;
  icon: typeof Shield;
  coreCount: number;
}[] = [
  {
    code: 'TA0006',
    name: 'Credential Access',
    description: 'Brute force, MFA attacks & lockout bursts',
    icon: KeyRound,
    coreCount: 2,
  },
  {
    code: 'TA0004',
    name: 'Privilege Escalation',
    description: 'Role elevation & IAM permission abuse',
    icon: ShieldAlert,
    coreCount: 1,
  },
  {
    code: 'TA0010',
    name: 'Exfiltration',
    description: 'Bulk data exports & abnormal transfers',
    icon: Database,
    coreCount: 1,
  },
  {
    code: 'TA0040',
    name: 'Application Anomaly',
    description: 'Rate floods, probes & server error spikes',
    icon: Activity,
    coreCount: 0,
  },
];

function classifyEventTactic(eventType: string): TacticCode {
  if (
    [
      'LOGIN_FAILED',
      'LOGIN_SUCCESS',
      'MFA_FAILED',
      'MFA_SUCCESS',
      'ACCOUNT_LOCKED',
      'PASSWORD_RESET',
      'INVALID_TOKEN',
    ].includes(eventType)
  ) {
    return 'TA0006';
  }
  if (
    ['ROLE_CHANGED', 'USER_CREATED', 'USER_UPDATED', 'USER_DELETED', 'ACCESS_DENIED'].includes(
      eventType,
    )
  ) {
    return 'TA0004';
  }
  if (eventType === 'DATA_EXPORT') {
    return 'TA0010';
  }
  return 'TA0040';
}

const CORE_RULES: {
  id: string;
  title: string;
  tactic: TacticCode;
  tacticName: string;
  severity: Severity;
  formula: string;
  description: string;
}[] = [
  {
    id: 'auth.brute_force',
    title: 'Brute Force & Credential Stuffing',
    tactic: 'TA0006',
    tacticName: 'Credential Access',
    severity: 'CRITICAL',
    formula: 'count(LOGIN_FAILED) >= 5 within 60s · >= 50 within 300s',
    description:
      'Correlates repeated LOGIN_FAILED bursts from the same source IP per application.',
  },
  {
    id: 'auth.brute_force_success',
    title: 'Login Success After Brute Force',
    tactic: 'TA0006',
    tacticName: 'Credential Access',
    severity: 'CRITICAL',
    formula: 'LOGIN_SUCCESS after count(LOGIN_FAILED) >= 5 within 600s',
    description:
      'Detects potential account compromise when authentication succeeds after failed attempts.',
  },
  {
    id: 'authz.privilege_escalation',
    title: 'Privilege Escalation to Admin',
    tactic: 'TA0004',
    tacticName: 'Privilege Escalation',
    severity: 'HIGH',
    formula: 'count(ROLE_CHANGED[target=ADMIN]) >= 1 within 0s',
    description: 'Flags immediate elevation of an account to administrative privileges.',
  },
  {
    id: 'data.mass_export',
    title: 'Possible Data Exfiltration',
    tactic: 'TA0010',
    tacticName: 'Exfiltration',
    severity: 'HIGH',
    formula: 'count(DATA_EXPORT) >= 5 within 600s per actor',
    description: 'Alerts when a single user executes bulk data exports inside a short window.',
  },
];

interface RulePreset {
  label: string;
  name: string;
  eventType: string;
  threshold: number;
  windowSeconds: number;
  severity: Severity;
  description: string;
}

const QUICK_PRESETS: RulePreset[] = [
  {
    label: 'MFA Brute Force',
    name: 'MFA Verification Brute Force',
    eventType: 'MFA_FAILED',
    threshold: 5,
    windowSeconds: 120,
    severity: 'CRITICAL',
    description: 'Repeated invalid TOTP or backup code attempts targeting an operator account.',
  },
  {
    label: 'API Rate Limit Flood',
    name: 'API Rate Limit Flood',
    eventType: 'RATE_LIMIT_TRIGGERED',
    threshold: 15,
    windowSeconds: 60,
    severity: 'HIGH',
    description: 'Sustained request throttling indicative of automated scraping or DoS.',
  },
  {
    label: 'SQLi / Suspicious Probe',
    name: 'SQLi / Suspicious Request Probe',
    eventType: 'SUSPICIOUS_REQUEST',
    threshold: 3,
    windowSeconds: 300,
    severity: 'CRITICAL',
    description: 'Multiple malformed or injection-signature payloads from application telemetry.',
  },
  {
    label: 'Server 500 Spike',
    name: 'Application Server 500 Spike',
    eventType: 'SERVER_ERROR',
    threshold: 10,
    windowSeconds: 180,
    severity: 'MEDIUM',
    description: 'Elevated internal server error rate that may indicate instability or fuzzing.',
  },
];

export default function RulesPage() {
  const qc = useQueryClient();
  const [viewMode, setViewMode] = useState<ViewMode>('cards');
  const [tacticFilter, setTacticFilter] = useState<'ALL' | TacticCode>('ALL');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [eventType, setEventType] = useState('LOGIN_FAILED');
  const [threshold, setThreshold] = useState('5');
  const [windowSeconds, setWindow] = useState('300');
  const [severity, setSeverity] = useState<Severity>('HIGH');
  const [description, setDescription] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => api<UserSummary>('/auth/me'),
  });
  const isAdmin = me?.role === 'ADMIN';

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['rules'],
    queryFn: () => api<DetectionRule[]>('/rules'),
  });

  const createRule = useMutation({
    mutationFn: () =>
      api('/rules', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          eventType,
          threshold: Number(threshold),
          windowSeconds: Number(windowSeconds),
          severity,
          description: description.trim() || undefined,
        }),
      }),
    onSuccess: () => {
      setOpen(false);
      setName('');
      setDescription('');
      qc.invalidateQueries({ queryKey: ['rules'] });
    },
  });

  const toggleRule = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      api(`/rules/${id}`, { method: 'PATCH', body: JSON.stringify({ enabled }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rules'] }),
  });

  const deleteRule = useMutation({
    mutationFn: (id: string) => api(`/rules/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setDeleteId(null);
      qc.invalidateQueries({ queryKey: ['rules'] });
    },
  });

  function applyPreset(preset: RulePreset) {
    setName(preset.name);
    setEventType(preset.eventType);
    setThreshold(String(preset.threshold));
    setWindow(String(preset.windowSeconds));
    setSeverity(preset.severity);
    setDescription(preset.description);
  }

  const allRules = data ?? [];

  const tacticCounts = useMemo(() => {
    const map: Record<TacticCode, { active: number; total: number }> = {
      TA0006: { active: 2, total: 2 },
      TA0004: { active: 1, total: 1 },
      TA0010: { active: 1, total: 1 },
      TA0040: { active: 0, total: 0 },
    };
    for (const r of allRules) {
      const code = classifyEventTactic(r.eventType);
      map[code].total += 1;
      if (r.enabled) map[code].active += 1;
    }
    return map;
  }, [allRules]);

  const filteredRules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRules.filter((r) => {
      if (tacticFilter !== 'ALL' && classifyEventTactic(r.eventType) !== tacticFilter) {
        return false;
      }
      if (!q) return true;
      return [r.name, r.eventType, r.description, r.severity].some((v) =>
        v?.toLowerCase().includes(q),
      );
    });
  }, [allRules, tacticFilter, search]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Detection Rules"
        description="MITRE ATT&CK detection engineering studio for core signatures and dynamic threshold rules."
      >
        <RefreshButton spinning={isFetching} onClick={() => refetch()} />
        {isAdmin && (
          <Button onClick={() => setOpen(true)} size="sm" className="h-8">
            <Plus className="h-3.5 w-3.5" /> New Rule
          </Button>
        )}
      </PageHeader>

      {/* MITRE ATT&CK Coverage Matrix Bar */}
      <section aria-label="MITRE ATT&CK Coverage Matrix" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              MITRE ATT&amp;CK Coverage Matrix
            </h2>
          </div>
          {tacticFilter !== 'ALL' && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setTacticFilter('ALL')}
              className="h-6 px-2 font-mono text-[10px] text-primary"
            >
              Clear filter ({tacticFilter})
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {MITRE_TACTICS.map((tactic) => {
            const Icon = tactic.icon;
            const stats = tacticCounts[tactic.code];
            const selected = tacticFilter === tactic.code;
            const coveragePct =
              stats.total > 0 ? Math.round((stats.active / stats.total) * 100) : 0;
            return (
              <button
                key={tactic.code}
                type="button"
                onClick={() => setTacticFilter((prev) => (prev === tactic.code ? 'ALL' : tactic.code))}
                className={cn(
                  'surface-tactical flex flex-col justify-between gap-3 rounded-lg p-4 text-left transition-colors duration-200',
                  selected
                    ? 'border-primary bg-primary/5'
                    : 'hover:border-primary/40 hover:bg-accent/30',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-flex rounded border border-primary/25 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary">
                      {tactic.code}
                    </span>
                    <h3 className="mt-1.5 font-display text-sm font-semibold text-foreground">
                      {tactic.name}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {tactic.description}
                    </p>
                  </div>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-muted/60 text-primary">
                    <Icon className="h-4 w-4" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between font-mono text-[11px]">
                    <span className="text-muted-foreground">Active coverage</span>
                    <span className="tabular-nums text-foreground">
                      <strong className="font-display text-base">{stats.active}</strong>
                      <span className="text-muted-foreground">/{stats.total} rules</span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-200',
                        stats.active > 0 ? 'bg-primary' : 'bg-border',
                      )}
                      style={{ width: `${coveragePct}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Core Correlation Engine Signatures */}
      <section aria-label="Core Correlation Engine Signatures" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-primary" />
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Core Correlation Engine Signatures
            </h2>
          </div>
          <span className="font-mono text-[11px] text-muted-foreground">
            Compiled in API · Always active
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {CORE_RULES.map((rule) => (
            <Card key={rule.id} className="surface-tactical flex flex-col justify-between p-4">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <SeverityBadge severity={rule.severity} />
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-success">
                    <span className="h-1.5 w-1.5 rounded-full bg-success" />
                    CORE ENGINE
                  </span>
                </div>
                <div>
                  <h3 className="font-display text-sm font-semibold text-foreground">
                    {rule.title}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10px] text-muted-foreground">{rule.id}</span>
                    <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                      {rule.tactic}
                    </span>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {rule.description}
                </p>
              </div>

              <div className="mt-3 rounded-md border border-border bg-muted/50 px-2.5 py-2">
                <div className="mb-0.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  Detection Formula
                </div>
                <code className="block break-words font-mono text-[11px] text-primary">
                  {rule.formula}
                </code>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Dynamic Threshold Rules Studio */}
      <section aria-label="Dynamic Threshold Rules Studio" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Dynamic Threshold Rules Studio
            </h2>
            <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
              {isLoading ? '…' : `${filteredRules.length} shown`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter rules…"
                className="h-8 pl-8 text-xs"
                aria-label="Filter dynamic rules"
              />
            </div>

            <div
              role="group"
              aria-label="Rules view mode"
              className="inline-flex h-8 items-center rounded-md border border-border bg-card p-0.5"
            >
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={cn(
                  'inline-flex h-full items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors',
                  viewMode === 'cards'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Rule Cards
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={cn(
                  'inline-flex h-full items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors',
                  viewMode === 'table'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <List className="h-3.5 w-3.5" />
                Table
              </button>
            </div>
          </div>
        </div>

        {isError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-lg border border-severity-critical/30 bg-severity-critical/10 px-4 py-3 text-sm"
          >
            <span className="text-severity-critical">Failed to load dynamic rules.</span>
            <Button size="sm" variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        )}

        {viewMode === 'cards' ? (
          isLoading ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-44 w-full" />
              ))}
            </div>
          ) : filteredRules.length === 0 ? (
            <Card className="border-dashed py-12 text-center text-sm text-muted-foreground">
              {search || tacticFilter !== 'ALL'
                ? 'No dynamic rules match your active filters.'
                : 'No dynamic threshold rules configured yet.'}
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {filteredRules.map((r) => {
                const tactic = classifyEventTactic(r.eventType);
                return (
                  <Card
                    key={r.id}
                    className={cn(
                      'surface-tactical flex flex-col justify-between gap-3 p-4 transition-colors',
                      !r.enabled && 'opacity-75',
                    )}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <SeverityBadge severity={r.severity} />
                          <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {tactic}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {isAdmin ? (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={r.enabled}
                              aria-label={`Toggle rule ${r.name}`}
                              disabled={toggleRule.isPending}
                              onClick={() =>
                                toggleRule.mutate({ id: r.id, enabled: !r.enabled })
                              }
                              className={cn(
                                'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50',
                                r.enabled
                                  ? 'border-success/50 bg-success'
                                  : 'border-border bg-muted',
                              )}
                            >
                              <span
                                className={cn(
                                  'inline-block h-3.5 w-3.5 rounded-full bg-card transition-transform',
                                  r.enabled ? 'translate-x-4' : 'translate-x-0.5',
                                )}
                              />
                            </button>
                          ) : (
                            <span
                              className={cn(
                                'font-mono text-[10px] font-semibold uppercase tracking-wider',
                                r.enabled ? 'text-success' : 'text-muted-foreground',
                              )}
                            >
                              {r.enabled ? 'ON' : 'OFF'}
                            </span>
                          )}
                          {isAdmin && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setDeleteId(r.id)}
                              aria-label={`Delete rule ${r.name}`}
                              className="h-7 w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>

                      <div>
                        <h3 className="font-display text-sm font-semibold text-foreground">
                          {r.name}
                        </h3>
                        {r.description && (
                          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                            {r.description}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Visual Logic Pipeline Pills */}
                    <div className="rounded-md border border-border bg-muted/40 p-2.5">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                        <span className="rounded border border-border bg-card px-2 py-0.5 font-semibold text-foreground">
                          {r.eventType}
                        </span>
                        <ArrowRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                        <span className="rounded border border-primary/30 bg-primary/10 px-2 py-0.5 font-semibold tabular-nums text-primary">
                          ≥ {r.threshold} hits
                        </span>
                        <ArrowRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                        <span className="rounded border border-border bg-card px-2 py-0.5 tabular-nums text-muted-foreground">
                          within {r.windowSeconds}s
                        </span>
                        <ArrowRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                        <span className="rounded border border-severity-high/30 bg-severity-high/10 px-2 py-0.5 font-semibold text-severity-high">
                          EMIT {r.severity}
                        </span>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )
        ) : (
          <Card className="surface-tactical overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="border-b border-border hover:bg-transparent">
                  <TableHead className="h-9 w-28 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Severity
                  </TableHead>
                  <TableHead className="h-9 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Rule Name
                  </TableHead>
                  <TableHead className="h-9 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Logic Pipeline
                  </TableHead>
                  <TableHead className="h-9 w-28 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Status
                  </TableHead>
                  {isAdmin && <TableHead className="h-9 w-12" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array.from({ length: 4 }).map((_, idx) => (
                    <TableRow key={idx} className="hover:bg-transparent">
                      <TableCell colSpan={isAdmin ? 5 : 4} className="py-2.5">
                        <Skeleton className="h-8 w-full" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : filteredRules.length === 0 ? (
                  <TableRow className="hover:bg-transparent">
                    <TableCell
                      colSpan={isAdmin ? 5 : 4}
                      className="py-12 text-center text-sm text-muted-foreground"
                    >
                      No dynamic threshold rules match your filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredRules.map((r, i) => (
                    <TableRow
                      key={r.id}
                      className={cn(
                        'border-b border-border/50 transition-colors hover:bg-accent/60',
                        i % 2 === 1 && 'bg-muted/25',
                      )}
                    >
                      <TableCell className="py-3">
                        <SeverityBadge severity={r.severity} />
                      </TableCell>
                      <TableCell className="py-3">
                        <div className="font-display text-xs font-semibold text-foreground">
                          {r.name}
                        </div>
                        {r.description && (
                          <div className="mt-0.5 text-[11px] text-muted-foreground">
                            {r.description}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="py-3">
                        <div className="flex flex-wrap items-center gap-1 font-mono text-[10px]">
                          <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-foreground">
                            {r.eventType}
                          </span>
                          <ArrowRight className="h-3 w-3 text-muted-foreground" />
                          <span className="rounded border border-primary/25 bg-primary/10 px-1.5 py-0.5 tabular-nums text-primary">
                            ≥ {r.threshold} / {r.windowSeconds}s
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="py-3">
                        {isAdmin ? (
                          <button
                            type="button"
                            role="switch"
                            aria-checked={r.enabled}
                            disabled={toggleRule.isPending}
                            onClick={() =>
                              toggleRule.mutate({ id: r.id, enabled: !r.enabled })
                            }
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider transition-colors disabled:opacity-60',
                              r.enabled
                                ? 'border-success/30 bg-success/10 text-success'
                                : 'border-border bg-muted text-muted-foreground',
                            )}
                          >
                            <span
                              className={cn(
                                'h-1.5 w-1.5 rounded-full',
                                r.enabled ? 'bg-success' : 'bg-muted-foreground',
                              )}
                            />
                            {r.enabled ? 'ENABLED' : 'DISABLED'}
                          </button>
                        ) : (
                          <span
                            className={cn(
                              'font-mono text-[10px] font-semibold uppercase tracking-wider',
                              r.enabled ? 'text-success' : 'text-muted-foreground',
                            )}
                          >
                            {r.enabled ? 'ENABLED' : 'DISABLED'}
                          </span>
                        )}
                      </TableCell>
                      {isAdmin && (
                        <TableCell className="py-3 text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleteId(r.id)}
                            aria-label={`Delete rule ${r.name}`}
                            className="h-7 w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>
        )}
      </section>

      {/* Create Rule Dialog with Quick Preset Templates */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display">Create Detection Rule</DialogTitle>
            <DialogDescription>
              Admin only. Select a quick preset template or author a custom threshold rule.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              Quick Preset Templates
            </div>
            <div className="grid grid-cols-2 gap-2">
              {QUICK_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="flex flex-col items-start rounded-md border border-border bg-muted/40 px-2.5 py-2 text-left transition-colors hover:border-primary/40 hover:bg-primary/5"
                >
                  <span className="text-xs font-medium text-foreground">{preset.label}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    ≥{preset.threshold} / {preset.windowSeconds}s · {preset.severity}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              createRule.mutate();
            }}
            className="space-y-3.5 border-t border-border pt-3"
          >
            <Field label="Rule Name" htmlFor="rule-name">
              <Input
                id="rule-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Spike in Payment Failures"
                minLength={2}
                maxLength={255}
                required
              />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Event Type" htmlFor="rule-event-type">
                <select
                  id="rule-event-type"
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                >
                  {EVENT_OPTIONS.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Severity" htmlFor="rule-severity">
                <select
                  id="rule-severity"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as Severity)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                >
                  {(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as Severity[]).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Threshold (events)" htmlFor="rule-threshold">
                <Input
                  id="rule-threshold"
                  type="number"
                  min={1}
                  max={1000}
                  value={threshold}
                  onChange={(e) => setThreshold(e.target.value)}
                  required
                />
              </Field>
              <Field label="Window (seconds)" htmlFor="rule-window">
                <Input
                  id="rule-window"
                  type="number"
                  min={10}
                  max={86400}
                  value={windowSeconds}
                  onChange={(e) => setWindow(e.target.value)}
                  required
                />
              </Field>
            </div>
            <Field label="Description (optional)" htmlFor="rule-desc">
              <Input
                id="rule-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain what this detection catches"
                maxLength={500}
              />
            </Field>
            {createRule.isError && (
              <p role="alert" className="text-xs text-severity-critical">
                Failed to create rule.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createRule.isPending}>
                {createRule.isPending ? 'Creating…' : 'Create Rule'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm Dialog */}
      <Dialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display">Delete Detection Rule?</DialogTitle>
            <DialogDescription>
              This action cannot be undone. Historical alerts raised by this rule remain preserved.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteId(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={deleteRule.isPending}
              onClick={() => deleteId && deleteRule.mutate(deleteId)}
            >
              {deleteRule.isPending ? 'Deleting…' : 'Delete Rule'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}
