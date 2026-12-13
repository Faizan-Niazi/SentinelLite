'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, MessageSquare, Search } from 'lucide-react';
import { api } from '@/lib/api';
import type { Incident, IncidentDetail, Severity, UserSummary } from '@/lib/types';
import { PageHeader, RefreshButton } from '@/components/page-header';
import { SeverityBadge, StatusBadge } from '@/components/badges';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import {
  Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription,
} from '@/components/ui/drawer';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';

export default function IncidentsPage() {
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle]           = useState('');
  const [description, setDesc]      = useState('');
  const [priority, setPriority]     = useState<Severity>('HIGH');
  const [comment, setComment]       = useState('');
  const [search, setSearch]         = useState('');

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['incidents'],
    queryFn: () => api<Incident[]>('/incidents'),
  });

  const { data: me } = useQuery({ queryKey: ['me'], queryFn: () => api<UserSummary>('/auth/me') });
  const canEdit = me?.role === 'ADMIN' || me?.role === 'ANALYST';

  const { data: users } = useQuery({ queryKey: ['users'], queryFn: () => api<UserSummary[]>('/auth/users') });

  const { data: detail } = useQuery({
    queryKey: ['incident', selectedId],
    queryFn: () => api<IncidentDetail>(`/incidents/${selectedId}`),
    enabled: !!selectedId,
  });

  const createIncident = useMutation({
    mutationFn: () => api('/incidents', {
      method: 'POST',
      body: JSON.stringify({ title, description: description || undefined, priority }),
    }),
    onSuccess: () => {
      setCreateOpen(false); setTitle(''); setDesc('');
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

  const addComment = useMutation({
    mutationFn: (body: string) =>
      api(`/incidents/${selectedId}/comments`, { method: 'POST', body: JSON.stringify({ body }) }),
    onSuccess: () => {
      setComment('');
      qc.invalidateQueries({ queryKey: ['incident', selectedId] });
    },
  });

  const filtered = (data ?? []).filter(i => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [i.title, i.status, i.priority, i.assignee?.email].some(v => v?.toLowerCase().includes(q));
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Incidents" description="Tracked security investigations and response cases.">
        <RefreshButton spinning={isFetching} onClick={() => refetch()} />
        {canEdit && (
          <Button onClick={() => setCreateOpen(true)} className="h-8 text-[13px]">
            <Plus className="h-3.5 w-3.5" /> New Incident
          </Button>
        )}
      </PageHeader>

      {isError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded border border-severity-critical/30 bg-severity-critical/5 px-4 py-2.5 text-[13px]">
          <span className="text-severity-critical">Failed to load incidents.</span>
          <Button size="sm" variant="outline" onClick={() => refetch()} className="h-7 text-[11px]">Retry</Button>
        </div>
      )}

      <Card className="overflow-x-auto">
        {/* Search bar */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
          <div className="relative max-w-xs flex-1">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value.slice(0, 200))}
              placeholder="Search incidents…"
              className="h-8 pl-8 text-[13px]"
              aria-label="Search incidents"
            />
          </div>
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
            {isLoading ? '…' : `${filtered.length.toLocaleString()} incident${filtered.length === 1 ? '' : 's'}`}
          </span>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="border-b border-border hover:bg-transparent">
              <TableHead className="h-8 w-24 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Priority</TableHead>
              <TableHead className="h-8 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Title</TableHead>
              <TableHead className="h-8 w-32 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Status</TableHead>
              <TableHead className="h-8 w-44 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Assignee</TableHead>
              <TableHead className="h-8 w-28 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Alerts/Notes</TableHead>
              <TableHead className="h-8 w-40 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Created</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <EmptyRow text="Loading incidents…" />
            ) : isError ? (
              <EmptyRow text="Failed to load incidents." />
            ) : filtered.length === 0 ? (
              <EmptyRow text={search ? 'No incidents match.' : 'No incidents.'} />
            ) : (
              filtered.map((inc, i) => (
                <TableRow
                  key={inc.id}
                  onClick={() => setSelectedId(inc.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(inc.id); }}}
                  role="button"
                  tabIndex={0}
                  aria-label={`Open incident ${inc.title}`}
                  className={`cursor-pointer border-b border-border/50 transition-colors hover:bg-accent ${i % 2 === 1 ? 'bg-muted/30' : ''}`}
                >
                  <TableCell className="py-2.5"><SeverityBadge severity={inc.priority} /></TableCell>
                  <TableCell className="py-2.5 text-[13px] font-medium text-foreground">{inc.title}</TableCell>
                  <TableCell className="py-2.5"><StatusBadge status={inc.status} /></TableCell>
                  <TableCell className="py-2.5 text-[12px] text-muted-foreground">{inc.assignee?.email ?? 'Unassigned'}</TableCell>
                  <TableCell className="py-2.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                    {inc._count?.alerts ?? 0} · {inc._count?.comments ?? 0}
                  </TableCell>
                  <TableCell className="py-2.5 font-mono text-[11px] text-muted-foreground">
                    {new Date(inc.createdAt).toLocaleString()}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Create dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Incident</DialogTitle>
            <DialogDescription>Open a new security investigation case.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); createIncident.mutate(); }} className="space-y-4">
            <div className="space-y-1">
              <label htmlFor="inc-title" className="text-[12px] font-medium text-muted-foreground">Title</label>
              <Input id="inc-title" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Suspected Brute Force" minLength={2} maxLength={255} required className="h-8 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="inc-priority" className="text-[12px] font-medium text-muted-foreground">Priority</label>
              <select id="inc-priority" value={priority} onChange={e => setPriority(e.target.value as Severity)} className="h-8 w-full rounded-md border border-input bg-background px-3 text-[13px]">
                {(['LOW','MEDIUM','HIGH','CRITICAL'] as Severity[]).map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="inc-desc" className="text-[12px] font-medium text-muted-foreground">Description (optional)</label>
              <Input id="inc-desc" value={description} onChange={e => setDesc(e.target.value)} placeholder="Summary of investigation" maxLength={2000} className="h-8 text-[13px]" />
            </div>
            {createIncident.isError && <p className="text-[12px] text-severity-critical">Failed to create incident.</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} className="h-8 text-[13px]">Cancel</Button>
              <Button type="submit" disabled={createIncident.isPending} className="h-8 text-[13px]">
                {createIncident.isPending ? 'Creating…' : 'Create Incident'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Detail drawer */}
      <Drawer open={!!selectedId} onOpenChange={(o) => !o && setSelectedId(null)}>
        <DrawerContent className="w-full max-w-[36rem] p-5 sm:p-6">
          {detail ? (
            <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto">
              <DrawerHeader className="p-0">
                <div className="flex items-center gap-2">
                  <SeverityBadge severity={detail.priority} />
                  <StatusBadge status={detail.status} />
                </div>
                <DrawerTitle className="mt-2 text-[15px] font-semibold leading-snug">{detail.title}</DrawerTitle>
                {detail.description && (
                  <DrawerDescription className="mt-1 text-[12px] leading-relaxed">
                    {detail.description}
                  </DrawerDescription>
                )}
              </DrawerHeader>

              {/* Controls */}
              <div className="grid grid-cols-3 gap-2 border-y border-border py-3">
                {[
                  { id: 'inc-status', label: 'Status', value: detail.status,     onChange: (v: string) => updateIncident.mutate({ status: v }),
                    options: ['OPEN','INVESTIGATING','CONTAINED','RESOLVED','CLOSED'] },
                  { id: 'inc-pri',    label: 'Priority', value: detail.priority,  onChange: (v: string) => updateIncident.mutate({ priority: v }),
                    options: ['LOW','MEDIUM','HIGH','CRITICAL'] },
                ].map(({ id, label, value, onChange, options }) => (
                  <div key={id} className="space-y-1">
                    <label htmlFor={id} className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">{label}</label>
                    <select id={id} disabled={!canEdit} value={value} onChange={e => onChange(e.target.value)}
                      className="h-8 w-full rounded border border-input bg-card px-2 text-[12px] font-medium disabled:opacity-60">
                      {options.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                ))}
                <div className="space-y-1">
                  <label htmlFor="inc-assignee" className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">Assignee</label>
                  <select id="inc-assignee" disabled={!canEdit} value={detail.assignedTo ?? ''}
                    onChange={e => updateIncident.mutate({ assignedTo: e.target.value || null })}
                    className="h-8 w-full rounded border border-input bg-card px-2 text-[12px] font-medium disabled:opacity-60">
                    <option value="">Unassigned</option>
                    {users?.map(u => <option key={u.id} value={u.id}>{u.email} ({u.role})</option>)}
                  </select>
                </div>
              </div>

              {/* Linked alerts */}
              {detail.alerts.length > 0 && (
                <div>
                  <div className="mb-1.5 text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
                    Linked alerts ({detail.alerts.length})
                  </div>
                  <div className="max-h-32 divide-y divide-border overflow-y-auto rounded border border-border">
                    {detail.alerts.map(a => (
                      <div key={a.id} className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]">
                        <span className="min-w-0 flex-1 truncate text-foreground">{a.title}</span>
                        <SeverityBadge severity={a.severity} />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Comments */}
              <div className="flex flex-1 flex-col min-h-0">
                <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
                  <MessageSquare className="h-3 w-3" />
                  Notes ({detail.comments.length})
                </div>
                <div className="max-h-48 min-h-16 divide-y divide-border overflow-y-auto rounded border border-border">
                  {detail.comments.length === 0 ? (
                    <p className="px-3 py-4 text-[12px] text-muted-foreground">No notes yet.</p>
                  ) : (
                    detail.comments.map(c => (
                      <div key={c.id} className="px-3 py-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-medium text-foreground">{c.author}</span>
                          <span className="font-mono text-[10px] text-muted-foreground">{new Date(c.createdAt).toLocaleString()}</span>
                        </div>
                        <p className="mt-1 text-[12px] text-foreground">{c.body}</p>
                      </div>
                    ))
                  )}
                </div>
                {canEdit && (
                  <form onSubmit={(e) => { e.preventDefault(); if (comment.trim()) addComment.mutate(comment.trim()); }}
                    className="mt-2.5 flex gap-2">
                    <Input
                      value={comment}
                      onChange={e => setComment(e.target.value.slice(0, 4000))}
                      placeholder="Add investigation note…"
                      className="h-8 flex-1 text-[13px]"
                    />
                    <Button type="submit" size="sm" disabled={addComment.isPending || !comment.trim()} className="h-8 text-[13px]">
                      Post
                    </Button>
                  </form>
                )}
              </div>
            </div>
          ) : (
            <p className="py-10 text-center text-[13px] text-muted-foreground">Loading…</p>
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function EmptyRow({ text }: { text: string }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={6} className="py-12 text-center text-[13px] text-muted-foreground">{text}</TableCell>
    </TableRow>
  );
}
