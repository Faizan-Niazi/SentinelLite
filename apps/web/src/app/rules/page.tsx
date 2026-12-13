'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import type { DetectionRule, Severity, UserSummary } from '@/lib/types';
import { PageHeader, RefreshButton } from '@/components/page-header';
import { SeverityBadge } from '@/components/badges';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';

const EVENT_OPTIONS = [
  'LOGIN_FAILED','LOGIN_SUCCESS','LOGOUT','PASSWORD_RESET','ACCOUNT_LOCKED',
  'MFA_FAILED','MFA_SUCCESS','USER_CREATED','USER_UPDATED','USER_DELETED',
  'ROLE_CHANGED','BOOKING_CREATED','BOOKING_UPDATED','BOOKING_CANCELLED',
  'PAYMENT_SUCCESS','PAYMENT_FAILED','DATA_EXPORT','RATE_LIMIT_TRIGGERED',
  'INVALID_TOKEN','ACCESS_DENIED','SUSPICIOUS_REQUEST','SERVER_ERROR',
];

export default function RulesPage() {
  const qc = useQueryClient();
  const [open, setOpen]               = useState(false);
  const [name, setName]               = useState('');
  const [eventType, setEventType]     = useState('LOGIN_FAILED');
  const [threshold, setThreshold]     = useState('5');
  const [windowSeconds, setWindow]    = useState('300');
  const [severity, setSeverity]       = useState<Severity>('HIGH');
  const [description, setDescription] = useState('');
  const [deleteId, setDeleteId]       = useState<string | null>(null);

  const { data: me } = useQuery({ queryKey: ['me'], queryFn: () => api<UserSummary>('/auth/me') });
  const isAdmin = me?.role === 'ADMIN';

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['rules'],
    queryFn: () => api<DetectionRule[]>('/rules'),
  });

  const createRule = useMutation({
    mutationFn: () => api('/rules', {
      method: 'POST',
      body: JSON.stringify({ name, eventType, threshold: Number(threshold), windowSeconds: Number(windowSeconds), severity, description: description || undefined }),
    }),
    onSuccess: () => { setOpen(false); setName(''); setDescription(''); qc.invalidateQueries({ queryKey: ['rules'] }); },
  });

  const toggleRule = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      api(`/rules/${id}`, { method: 'PATCH', body: JSON.stringify({ enabled }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rules'] }),
  });

  const deleteRule = useMutation({
    mutationFn: (id: string) => api(`/rules/${id}`, { method: 'DELETE' }),
    onSuccess: () => { setDeleteId(null); qc.invalidateQueries({ queryKey: ['rules'] }); },
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Detection Rules" description="Threshold-based rules evaluated on every ingested log.">
        <RefreshButton spinning={isFetching} onClick={() => refetch()} />
        {isAdmin && (
          <Button onClick={() => setOpen(true)} className="h-8 text-[13px]">
            <Plus className="h-3.5 w-3.5" /> New Rule
          </Button>
        )}
      </PageHeader>

      {isError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded border border-severity-critical/30 bg-severity-critical/5 px-4 py-2.5 text-[13px]">
          <span className="text-severity-critical">Failed to load rules.</span>
          <Button size="sm" variant="outline" onClick={() => refetch()} className="h-7 text-[11px]">Retry</Button>
        </div>
      )}

      <Card className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="border-b border-border hover:bg-transparent">
              <TableHead className="h-8 w-24 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Severity</TableHead>
              <TableHead className="h-8 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Name</TableHead>
              <TableHead className="h-8 w-36 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Event Type</TableHead>
              <TableHead className="h-8 w-40 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Condition</TableHead>
              <TableHead className="h-8 w-24 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Status</TableHead>
              {isAdmin && <TableHead className="h-8 w-10" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <EmptyRow cols={isAdmin ? 6 : 5} text="Loading rules…" />
            ) : !data || data.length === 0 ? (
              <EmptyRow cols={isAdmin ? 6 : 5} text="No detection rules configured." />
            ) : (
              data.map((r, i) => (
                <TableRow key={r.id} className={`border-b border-border/50 hover:bg-accent ${i % 2 === 1 ? 'bg-muted/30' : ''}`}>
                  <TableCell className="py-2.5"><SeverityBadge severity={r.severity} /></TableCell>
                  <TableCell className="py-2.5">
                    <div className="text-[13px] font-medium text-foreground">{r.name}</div>
                    {r.description && <div className="text-[11px] text-muted-foreground">{r.description}</div>}
                  </TableCell>
                  <TableCell className="py-2.5 font-mono text-[11px] text-muted-foreground">{r.eventType}</TableCell>
                  <TableCell className="py-2.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                    ≥{r.threshold} in {r.windowSeconds}s
                  </TableCell>
                  <TableCell className="py-2.5">
                    {isAdmin ? (
                      <button
                        onClick={() => toggleRule.mutate({ id: r.id, enabled: !r.enabled })}
                        className={`font-mono text-[10px] font-semibold uppercase tracking-widest transition-colors ${
                          r.enabled ? 'text-emerald-600 hover:text-emerald-700' : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {r.enabled ? '● ON' : '○ OFF'}
                      </button>
                    ) : (
                      <span className={`font-mono text-[10px] uppercase ${r.enabled ? 'text-emerald-600' : 'text-muted-foreground'}`}>
                        {r.enabled ? '● ON' : '○ OFF'}
                      </span>
                    )}
                  </TableCell>
                  {isAdmin && (
                    <TableCell className="py-2.5">
                      <button
                        onClick={() => setDeleteId(r.id)}
                        aria-label={`Delete rule ${r.name}`}
                        className="rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Create dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Detection Rule</DialogTitle>
            <DialogDescription>Admin only. Triggers an alert when matching events cross the threshold.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); createRule.mutate(); }} className="space-y-4">
            <Field label="Rule Name" htmlFor="rule-name">
              <Input id="rule-name" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Brute Force Login" minLength={2} maxLength={255} required className="h-8 text-[13px]" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Event Type" htmlFor="rule-event-type">
                <select id="rule-event-type" value={eventType} onChange={e => setEventType(e.target.value)} className="h-8 w-full rounded-md border border-input bg-background px-3 text-[13px]">
                  {EVENT_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              </Field>
              <Field label="Severity" htmlFor="rule-severity">
                <select id="rule-severity" value={severity} onChange={e => setSeverity(e.target.value as Severity)} className="h-8 w-full rounded-md border border-input bg-background px-3 text-[13px]">
                  {(['LOW','MEDIUM','HIGH','CRITICAL'] as Severity[]).map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Threshold (events)" htmlFor="rule-threshold">
                <Input id="rule-threshold" type="number" min={1} max={1000} value={threshold} onChange={e => setThreshold(e.target.value)} required className="h-8 text-[13px]" />
              </Field>
              <Field label="Window (seconds)" htmlFor="rule-window">
                <Input id="rule-window" type="number" min={10} max={86400} value={windowSeconds} onChange={e => setWindow(e.target.value)} required className="h-8 text-[13px]" />
              </Field>
            </div>
            <Field label="Description (optional)" htmlFor="rule-desc">
              <Input id="rule-desc" value={description} onChange={e => setDescription(e.target.value)} placeholder="Optional description" maxLength={500} className="h-8 text-[13px]" />
            </Field>
            {createRule.isError && <p className="text-[12px] text-severity-critical">Failed to create rule.</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="h-8 text-[13px]">Cancel</Button>
              <Button type="submit" disabled={createRule.isPending} className="h-8 text-[13px]">
                {createRule.isPending ? 'Creating…' : 'Create Rule'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirm dialog */}
      <Dialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this rule?</DialogTitle>
            <DialogDescription>This cannot be undone. Alerts already raised by this rule are not affected.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteId(null)} className="h-8 text-[13px]">Cancel</Button>
            <Button
              variant="destructive"
              disabled={deleteRule.isPending}
              onClick={() => deleteId && deleteRule.mutate(deleteId)}
              className="h-8 text-[13px]"
            >
              {deleteRule.isPending ? 'Deleting…' : 'Delete Rule'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className="text-[12px] font-medium text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

function EmptyRow({ text, cols }: { text: string; cols: number }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={cols} className="py-12 text-center text-[13px] text-muted-foreground">{text}</TableCell>
    </TableRow>
  );
}
