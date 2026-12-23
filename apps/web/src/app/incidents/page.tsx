'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  ArrowUpRight,
  KanbanSquare,
  List,
  MessageSquare,
  Plus,
  Search,
  ShieldAlert,
  User,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { Incident, IncidentDetail, Severity, UserSummary } from '@/lib/types';
import { relativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PageHeader, RefreshButton } from '@/components/page-header';
import { SeverityBadge, StatusBadge } from '@/components/badges';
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

const STAGES = ['OPEN', 'INVESTIGATING', 'CONTAINED', 'RESOLVED', 'CLOSED'] as const;
type Stage = (typeof STAGES)[number];
type ViewMode = 'kanban' | 'table';

const STAGE_META: Record<
  Stage,
  { label: string; dot: string; accent: string; countTone: string }
> = {
  OPEN: {
    label: 'Open',
    dot: 'bg-severity-high',
    accent: 'border-t-severity-high',
    countTone: 'bg-severity-high/15 text-severity-high border-severity-high/30',
  },
  INVESTIGATING: {
    label: 'Investigating',
    dot: 'bg-primary',
    accent: 'border-t-primary',
    countTone: 'bg-primary/15 text-primary border-primary/30',
  },
  CONTAINED: {
    label: 'Contained',
    dot: 'bg-severity-medium',
    accent: 'border-t-severity-medium',
    countTone: 'bg-severity-medium/15 text-severity-medium border-severity-medium/30',
  },
  RESOLVED: {
    label: 'Resolved',
    dot: 'bg-success',
    accent: 'border-t-success',
    countTone: 'bg-success/15 text-success border-success/30',
  },
  CLOSED: {
    label: 'Closed',
    dot: 'bg-muted-foreground',
    accent: 'border-t-muted-foreground',
    countTone: 'bg-muted text-muted-foreground border-border',
  },
};

function caseCode(id: string): string {
  return `CASE-${id.slice(-5).toUpperCase()}`;
}

function nextStage(current: string): Stage | null {
  const idx = STAGES.indexOf(current as Stage);
  if (idx === -1 || idx >= STAGES.length - 1) return null;
  return STAGES[idx + 1];
}

function initialsFromEmail(email: string): string {
  const local = email.split('@')[0] ?? email;
  const parts = local.split(/[._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return local.slice(0, 2).toUpperCase();
}

export default function IncidentsPage() {
  const qc = useQueryClient();
  const [viewMode, setViewMode] = useState<ViewMode>('kanban');
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | Severity>('ALL');
  const [title, setTitle] = useState('');
  const [description, setDesc] = useState('');
  const [priority, setPriority] = useState<Severity>('HIGH');
  const [comment, setComment] = useState('');
  const [search, setSearch] = useState('');
  const [advancingId, setAdvancingId] = useState<string | null>(null);

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['incidents'],
    queryFn: () => api<Incident[]>('/incidents'),
  });

  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => api<UserSummary>('/auth/me'),
  });
  const canEdit = me?.role === 'ADMIN' || me?.role === 'ANALYST';

  const { data: users } = useQuery({
    queryKey: ['users'],
    queryFn: () => api<UserSummary[]>('/auth/users'),
  });

  const {
    data: detail,
    isLoading: detailLoading,
    isError: detailError,
  } = useQuery({
    queryKey: ['incident', selectedId],
    queryFn: () => api<IncidentDetail>(`/incidents/${selectedId}`),
    enabled: !!selectedId,
  });

  const createIncident = useMutation({
    mutationFn: () =>
      api('/incidents', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || undefined,
          priority,
        }),
      }),
    onSuccess: () => {
      setCreateOpen(false);
      setTitle('');
      setDesc('');
      qc.invalidateQueries({ queryKey: ['incidents'] });
      qc.invalidateQueries({ queryKey: ['overview'] });
    },
  });

  const updateIncident = useMutation({
    mutationFn: (body: { status?: string; priority?: string; assignedTo?: string | null }) =>
      api(`/incidents/${selectedId}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['incident', selectedId] });
      qc.invalidateQueries({ queryKey: ['incidents'] });
      qc.invalidateQueries({ queryKey: ['overview'] });
    },
  });

  const advanceStage = useMutation({
    mutationFn: ({ id, status }: { id: string; status: Stage }) => {
      setAdvancingId(id);
      return api(`/incidents/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
    },
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: ['incidents'] });
      qc.invalidateQueries({ queryKey: ['overview'] });
      if (selectedId === variables.id) {
        qc.invalidateQueries({ queryKey: ['incident', selectedId] });
      }
    },
    onSettled: () => setAdvancingId(null),
  });

  const addComment = useMutation({
    mutationFn: (body: string) =>
      api(`/incidents/${selectedId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      }),
    onSuccess: () => {
      setComment('');
      qc.invalidateQueries({ queryKey: ['incident', selectedId] });
      qc.invalidateQueries({ queryKey: ['incidents'] });
    },
  });

  const allIncidents = data ?? [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allIncidents.filter((inc) => {
      if (priorityFilter !== 'ALL' && inc.priority !== priorityFilter) return false;
      if (!q) return true;
      return [
        caseCode(inc.id),
        inc.title,
        inc.description,
        inc.status,
        inc.priority,
        inc.assignee?.email,
      ].some((v) => v?.toLowerCase().includes(q));
    });
  }, [allIncidents, priorityFilter, search]);

  const byStage = useMemo(() => {
    const grouped: Record<Stage, Incident[]> = {
      OPEN: [],
      INVESTIGATING: [],
      CONTAINED: [],
      RESOLVED: [],
      CLOSED: [],
    };
    for (const inc of filtered) {
      if (STAGES.includes(inc.status as Stage)) {
        grouped[inc.status as Stage].push(inc);
      } else {
        grouped.OPEN.push(inc);
      }
    }
    return grouped;
  }, [filtered]);

  const activeCount =
    byStage.OPEN.length + byStage.INVESTIGATING.length + byStage.CONTAINED.length;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Incidents"
        description="Tactical war-room board for coordinated investigations, containment, and closure."
      >
        <div
          role="group"
          aria-label="View mode"
          className="inline-flex h-8 items-center rounded-md border border-border bg-card p-0.5"
        >
          <button
            type="button"
            onClick={() => setViewMode('kanban')}
            className={cn(
              'inline-flex h-full items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors',
              viewMode === 'kanban'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <KanbanSquare className="h-3.5 w-3.5" />
            Kanban Board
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
            Table View
          </button>
        </div>
        <RefreshButton spinning={isFetching} onClick={() => refetch()} />
        {canEdit && (
          <Button onClick={() => setCreateOpen(true)} size="sm" className="h-8">
            <Plus className="h-3.5 w-3.5" /> Declare Incident
          </Button>
        )}
      </PageHeader>

      {/* Command Toolbar */}
      <div className="surface-tactical flex flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-3">
        <div className="flex min-w-[220px] flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] max-w-sm flex-1">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value.slice(0, 200))}
              placeholder="Search case ID, title, assignee…"
              className="h-8 pl-8 text-xs"
              aria-label="Search incidents"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(['ALL', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((sev) => {
              const active = priorityFilter === sev;
              return (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setPriorityFilter(sev)}
                  className={cn(
                    'rounded border px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider transition-colors',
                    active
                      ? 'border-primary/40 bg-primary/15 text-primary'
                      : 'border-border bg-muted/40 text-muted-foreground hover:text-foreground',
                  )}
                >
                  {sev}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-muted-foreground">
          <span>
            <strong className="font-display text-sm text-foreground">{activeCount}</strong> active
          </span>
          <span className="h-3 w-px bg-border" />
          <span>
            <strong className="font-display text-sm text-foreground">{filtered.length}</strong>{' '}
            total
          </span>
        </div>
      </div>

      {isError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-severity-critical/30 bg-severity-critical/10 px-4 py-3 text-sm"
        >
          <span className="text-severity-critical">Failed to load incidents.</span>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      )}

      {viewMode === 'kanban' ? (
        isLoading ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
            {STAGES.map((stage) => (
              <div key={stage} className="space-y-2.5 rounded-lg border border-border bg-muted/30 p-3">
                <Skeleton className="h-7 w-full" />
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-28 w-full" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
            {STAGES.map((stage) => {
              const meta = STAGE_META[stage];
              const items = byStage[stage];
              return (
                <section
                  key={stage}
                  aria-label={`${meta.label} column`}
                  className={cn(
                    'flex min-h-[420px] flex-col rounded-lg border border-t-2 border-border bg-muted/25',
                    meta.accent,
                  )}
                >
                  {/* Tactical Column Header */}
                  <div className="flex items-center justify-between border-b border-border/80 bg-card/70 px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className={cn('h-2 w-2 rounded-full', meta.dot)} />
                      <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-foreground">
                        {meta.label}
                      </h2>
                    </div>
                    <span
                      className={cn(
                        'inline-flex h-5 min-w-[20px] items-center justify-center rounded border px-1.5 font-mono text-[10px] font-semibold tabular-nums',
                        meta.countTone,
                      )}
                    >
                      {items.length}
                    </span>
                  </div>

                  {/* Cards Stack */}
                  <div className="flex flex-1 flex-col gap-2.5 p-2.5">
                    {items.length === 0 ? (
                      <div className="flex flex-1 items-center justify-center rounded-md border border-dashed border-border/80 px-3 py-8 text-center text-[11px] text-muted-foreground">
                        No {meta.label.toLowerCase()} cases
                      </div>
                    ) : (
                      items.map((inc) => {
                        const targetStage = nextStage(inc.status);
                        const isAdvancing = advancingId === inc.id;
                        return (
                          <div
                            key={inc.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => setSelectedId(inc.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedId(inc.id);
                              }
                            }}
                            aria-label={`Open ${caseCode(inc.id)}: ${inc.title}`}
                            className="surface-tactical group flex cursor-pointer flex-col gap-2.5 rounded-md p-3 transition-colors duration-200 hover:border-primary/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            {/* Top Row: Short Case ID + Severity */}
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[10px] font-semibold tracking-wider text-muted-foreground">
                                {caseCode(inc.id)}
                              </span>
                              <SeverityBadge severity={inc.priority} />
                            </div>

                            {/* Title & Snippet */}
                            <div className="space-y-1">
                              <h3 className="font-display text-xs font-semibold leading-snug text-foreground group-hover:text-primary">
                                {inc.title}
                              </h3>
                              {inc.description && (
                                <p className="line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                                  {inc.description}
                                </p>
                              )}
                            </div>

                            {/* Assignee Chip */}
                            <div className="flex items-center justify-between gap-2">
                              {inc.assignee ? (
                                <span className="inline-flex max-w-full items-center gap-1.5 rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                                  <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm bg-primary/15 text-[9px] font-bold text-primary">
                                    {initialsFromEmail(inc.assignee.email)}
                                  </span>
                                  <span className="truncate">{inc.assignee.email.split('@')[0]}</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                                  <User className="h-3 w-3" />
                                  Unassigned
                                </span>
                              )}
                            </div>

                            {/* Counts + Relative Time */}
                            <div className="flex items-center justify-between border-t border-border/60 pt-2">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="inline-flex items-center gap-1 rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-foreground"
                                  title="Linked alerts"
                                >
                                  <ShieldAlert className="h-2.5 w-2.5 text-severity-high" />
                                  {inc._count?.alerts ?? 0}
                                </span>
                                <span
                                  className="inline-flex items-center gap-1 rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground"
                                  title="Analyst notes"
                                >
                                  <MessageSquare className="h-2.5 w-2.5" />
                                  {inc._count?.comments ?? 0}
                                </span>
                              </div>
                              <span
                                className="font-mono text-[10px] tabular-nums text-muted-foreground"
                                title={new Date(inc.updatedAt).toLocaleString()}
                              >
                                {relativeTime(inc.updatedAt)}
                              </span>
                            </div>

                            {/* 1-Click Stage Advance */}
                            {canEdit && targetStage && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isAdvancing}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  advanceStage.mutate({ id: inc.id, status: targetStage });
                                }}
                                className="h-7 w-full justify-between px-2 font-mono text-[10px] uppercase tracking-wider hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
                              >
                                <span>
                                  {isAdvancing
                                    ? 'Advancing…'
                                    : `Advance → ${STAGE_META[targetStage].label}`}
                                </span>
                                <ArrowRight className="h-3 w-3" />
                              </Button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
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
                  Case ID
                </TableHead>
                <TableHead className="h-9 w-28 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Priority
                </TableHead>
                <TableHead className="h-9 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Incident
                </TableHead>
                <TableHead className="h-9 w-36 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Stage
                </TableHead>
                <TableHead className="h-9 w-48 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Assignee
                </TableHead>
                <TableHead className="h-9 w-20 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Alerts
                </TableHead>
                <TableHead className="h-9 w-20 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Notes
                </TableHead>
                <TableHead className="h-9 w-28 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Updated
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <TableRow key={idx} className="hover:bg-transparent">
                    <TableCell colSpan={8} className="py-2.5">
                      <Skeleton className="h-8 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : filtered.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={8} className="py-12 text-center text-sm text-muted-foreground">
                    {search || priorityFilter !== 'ALL'
                      ? 'No incidents match your filters.'
                      : 'No security incidents declared yet.'}
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((inc, i) => (
                  <TableRow
                    key={inc.id}
                    onClick={() => setSelectedId(inc.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedId(inc.id);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    aria-label={`Open incident ${inc.title}`}
                    className={cn(
                      'cursor-pointer border-b border-border/50 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                      i % 2 === 1 && 'bg-muted/25',
                    )}
                  >
                    <TableCell className="py-3 font-mono text-[11px] font-semibold text-muted-foreground">
                      {caseCode(inc.id)}
                    </TableCell>
                    <TableCell className="py-3">
                      <SeverityBadge severity={inc.priority} />
                    </TableCell>
                    <TableCell className="py-3">
                      <div className="font-display text-xs font-semibold text-foreground">
                        {inc.title}
                      </div>
                      {inc.description && (
                        <div className="mt-0.5 max-w-md truncate text-[11px] text-muted-foreground">
                          {inc.description}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="py-3">
                      <StatusBadge status={inc.status} />
                    </TableCell>
                    <TableCell className="py-3">
                      {inc.assignee ? (
                        <span className="inline-flex items-center gap-1.5 rounded border border-border bg-muted/50 px-2 py-0.5 font-mono text-[11px] text-foreground">
                          <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm bg-primary/15 text-[9px] font-bold text-primary">
                            {initialsFromEmail(inc.assignee.email)}
                          </span>
                          <span className="max-w-[140px] truncate">{inc.assignee.email}</span>
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">Unassigned</span>
                      )}
                    </TableCell>
                    <TableCell className="py-3">
                      <span className="inline-flex items-center gap-1 rounded border border-border bg-muted px-2 py-0.5 font-mono text-[11px] tabular-nums text-foreground">
                        <ShieldAlert className="h-3 w-3 text-severity-high" />
                        {inc._count?.alerts ?? 0}
                      </span>
                    </TableCell>
                    <TableCell className="py-3">
                      <span className="inline-flex items-center gap-1 rounded border border-border bg-muted px-2 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                        <MessageSquare className="h-3 w-3" />
                        {inc._count?.comments ?? 0}
                      </span>
                    </TableCell>
                    <TableCell
                      className="whitespace-nowrap py-3 font-mono text-[11px] tabular-nums text-muted-foreground"
                      title={new Date(inc.updatedAt).toLocaleString()}
                    >
                      {relativeTime(inc.updatedAt)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* Declare Incident Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display">Declare Security Incident</DialogTitle>
            <DialogDescription>
              Open a tracked investigation case on the war-room board and assign priority.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createIncident.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label htmlFor="inc-title" className="text-xs font-medium text-muted-foreground">
                Title
              </label>
              <Input
                id="inc-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Suspected Credential Stuffing Campaign"
                minLength={2}
                maxLength={255}
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="inc-priority" className="text-xs font-medium text-muted-foreground">
                Priority
              </label>
              <select
                id="inc-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as Severity)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
              >
                {(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as Severity[]).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="inc-desc" className="text-xs font-medium text-muted-foreground">
                Description (optional)
              </label>
              <textarea
                id="inc-desc"
                value={description}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="Summary of scope, affected accounts, and containment steps…"
                maxLength={2000}
                className="min-h-20 w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/30"
              />
            </div>
            {createIncident.isError && (
              <p role="alert" className="text-xs text-severity-critical">
                Failed to declare incident.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createIncident.isPending}>
                {createIncident.isPending ? 'Declaring…' : 'Declare Incident'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Incident Command Drawer */}
      <Drawer open={!!selectedId} onOpenChange={(o) => !o && setSelectedId(null)}>
        <DrawerContent className="w-full max-w-xl p-5 sm:p-6">
          {detailLoading ? (
            <div className="space-y-4 py-4">
              <Skeleton className="h-12 w-3/4" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-36 w-full" />
              <Skeleton className="h-44 w-full" />
            </div>
          ) : detailError || !detail ? (
            <div className="flex h-full flex-col items-center justify-center gap-3">
              <p className="text-sm text-severity-critical">Failed to load incident details.</p>
              <Button variant="outline" size="sm" onClick={() => setSelectedId(null)}>
                Close
              </Button>
            </div>
          ) : (
            <div className="flex h-full min-h-0 flex-col gap-5 overflow-y-auto pr-1">
              <div className="relative">
                <DrawerHeader className="p-0 pb-4 pr-10">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-primary">
                      {caseCode(detail.id)}
                    </span>
                    <SeverityBadge severity={detail.priority} />
                    <StatusBadge status={detail.status} />
                  </div>
                  <DrawerTitle className="mt-2 font-display text-lg font-semibold leading-snug">
                    {detail.title}
                  </DrawerTitle>
                  {detail.description && (
                    <DrawerDescription className="mt-1 text-xs leading-relaxed">
                      {detail.description}
                    </DrawerDescription>
                  )}
                </DrawerHeader>
                <DrawerClose asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-8 w-8"
                    aria-label="Close incident command drawer"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </DrawerClose>
              </div>

              {/* Response Stage & Ownership Controls */}
              <div className="surface-tactical grid grid-cols-1 gap-3 rounded-lg p-3.5 sm:grid-cols-3">
                <div className="space-y-1">
                  <label
                    htmlFor="inc-status"
                    className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    Stage
                  </label>
                  <select
                    id="inc-status"
                    disabled={!canEdit || updateIncident.isPending}
                    value={detail.status}
                    onChange={(e) => updateIncident.mutate({ status: e.target.value })}
                    className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground disabled:opacity-60"
                  >
                    {STAGES.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="inc-pri"
                    className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    Priority
                  </label>
                  <select
                    id="inc-pri"
                    disabled={!canEdit || updateIncident.isPending}
                    value={detail.priority}
                    onChange={(e) => updateIncident.mutate({ priority: e.target.value })}
                    className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground disabled:opacity-60"
                  >
                    {(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as Severity[]).map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="inc-assignee"
                    className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    Owner
                  </label>
                  <select
                    id="inc-assignee"
                    disabled={!canEdit || updateIncident.isPending}
                    value={detail.assignedTo ?? ''}
                    onChange={(e) =>
                      updateIncident.mutate({ assignedTo: e.target.value || null })
                    }
                    className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground disabled:opacity-60"
                  >
                    <option value="">Unassigned</option>
                    {users?.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.email} ({u.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Quick Stage Advance Banner */}
              {canEdit && nextStage(detail.status) && (
                <div className="surface-hero flex items-center justify-between gap-3 rounded-lg px-3.5 py-2.5">
                  <span className="text-xs text-muted-foreground">
                    Ready to escalate this case to the next stage?
                  </span>
                  <Button
                    size="sm"
                    disabled={advanceStage.isPending}
                    onClick={() => {
                      const target = nextStage(detail.status);
                      if (target) advanceStage.mutate({ id: detail.id, status: target });
                    }}
                    className="h-7 shrink-0 text-xs"
                  >
                    {`Move to ${STAGE_META[nextStage(detail.status)!].label}`}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}

              {/* Linked Alerts */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Linked Alerts
                  </span>
                  <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
                    {detail.alerts.length}
                  </span>
                </div>
                {detail.alerts.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                    No alerts linked to this incident.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detail.alerts.map((a) => (
                      <Link
                        key={a.id}
                        href={`/alerts/${a.id}`}
                        className="group flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3 transition-colors hover:border-primary/40 hover:bg-accent"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <SeverityBadge severity={a.severity} />
                            <StatusBadge status={a.status} />
                            {a.ruleId && (
                              <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                                {a.ruleId}
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs font-medium text-foreground group-hover:text-primary">
                            {a.title}
                          </p>
                        </div>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Analyst Timeline Notes */}
              <div className="flex min-h-0 flex-1 flex-col space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <MessageSquare className="h-3.5 w-3.5" />
                    War-Room Timeline Notes
                  </span>
                  <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
                    {detail.comments.length}
                  </span>
                </div>

                <div className="max-h-64 min-h-20 space-y-3 overflow-y-auto rounded-lg border border-border bg-muted/20 p-3">
                  {detail.comments.length === 0 ? (
                    <p className="py-4 text-center text-xs text-muted-foreground">
                      No analyst notes recorded yet.
                    </p>
                  ) : (
                    <div className="relative space-y-3 border-l border-border pl-4">
                      {detail.comments.map((c) => (
                        <div key={c.id} className="relative">
                          <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-primary" />
                          <div className="rounded-md border border-border/70 bg-card px-3 py-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-mono text-[11px] font-medium text-foreground">
                                {c.author}
                              </span>
                              <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                                {new Date(c.createdAt).toLocaleString()}
                              </span>
                            </div>
                            <p className="mt-1 whitespace-pre-wrap text-xs text-foreground">
                              {c.body}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {canEdit && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (comment.trim()) addComment.mutate(comment.trim());
                    }}
                    className="flex gap-2 pt-1"
                  >
                    <Input
                      value={comment}
                      onChange={(e) => setComment(e.target.value.slice(0, 4000))}
                      placeholder="Add containment update or investigation note…"
                      className="h-9 flex-1 text-xs"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={addComment.isPending || !comment.trim()}
                      className="h-9"
                    >
                      {addComment.isPending ? 'Posting…' : 'Post Note'}
                    </Button>
                  </form>
                )}
              </div>
            </div>
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}
