'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Plus, RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';
import type { Application, UserSummary } from '@/lib/types';
import { appColor } from '@/lib/format';
import { PageHeader, RefreshButton } from '@/components/page-header';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';

interface CreatedAppResponse extends Application { apiKey: string; }

export default function ApplicationsPage() {
  const qc = useQueryClient();
  const [open, setOpen]           = useState(false);
  const [name, setName]           = useState('');
  const [slug, setSlug]           = useState('');
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [copied, setCopied]       = useState(false);

  const { data: me } = useQuery({ queryKey: ['me'], queryFn: () => api<UserSummary>('/auth/me') });
  const isAdmin = me?.role === 'ADMIN';

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['applications'],
    queryFn: () => api<Application[]>('/applications'),
  });

  const registerApp = useMutation({
    mutationFn: () => api<CreatedAppResponse>('/applications', {
      method: 'POST',
      body: JSON.stringify({ name, slug: slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') }),
    }),
    onSuccess: (res) => {
      setOpen(false); setName(''); setSlug('');
      setCreatedKey(res.apiKey);
      qc.invalidateQueries({ queryKey: ['applications'] });
    },
  });

  const toggleStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACTIVE' | 'DISABLED' }) =>
      api(`/applications/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['applications'] }),
  });

  const rotateKey = useMutation({
    mutationFn: (id: string) => api<CreatedAppResponse>(`/applications/${id}/rotate`, { method: 'POST' }),
    onSuccess: (res) => {
      setCreatedKey(res.apiKey);
      qc.invalidateQueries({ queryKey: ['applications'] });
    },
  });

  function copyKey() {
    if (!createdKey) return;
    navigator.clipboard?.writeText(createdKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Applications" description="Connected sources sending security telemetry.">
        <RefreshButton spinning={isFetching} onClick={() => refetch()} />
        {isAdmin && (
          <Button onClick={() => { setCreatedKey(null); setOpen(true); }} className="h-8 text-[13px]">
            <Plus className="h-3.5 w-3.5" /> Register
          </Button>
        )}
      </PageHeader>

      {isError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded border border-severity-critical/30 bg-severity-critical/5 px-4 py-2.5 text-[13px]">
          <span className="text-severity-critical">Failed to load applications.</span>
          <Button size="sm" variant="outline" onClick={() => refetch()} className="h-7 text-[11px]">Retry</Button>
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[0,1,2].map(i => <Skeleton key={i} className="h-32 w-full" />)}
        </div>
      ) : !data || data.length === 0 ? (
        <div className="rounded border border-dashed border-border py-12 text-center text-[13px] text-muted-foreground">
          No applications registered.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {data.map(app => (
            <AppCard
              key={app.id}
              app={app}
              isAdmin={isAdmin}
              onToggle={() => toggleStatus.mutate({ id: app.id, status: app.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' })}
              onRotate={() => rotateKey.mutate(app.id)}
            />
          ))}
        </div>
      )}

      {/* Register dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Register Application</DialogTitle>
            <DialogDescription>Admin only. Issues a one-time API key for log ingestion.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); registerApp.mutate(); }} className="space-y-4">
            <div className="space-y-1">
              <label htmlFor="app-name" className="text-[12px] font-medium text-muted-foreground">Application Name</label>
              <Input id="app-name" value={name} onChange={e => setName(e.target.value.slice(0, 100))} placeholder="e.g. Payment Service" maxLength={100} required className="h-8 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="app-slug" className="text-[12px] font-medium text-muted-foreground">Slug (optional)</label>
              <Input id="app-slug" value={slug} onChange={e => setSlug(e.target.value.slice(0, 64))} placeholder="e.g. payment-service" maxLength={64} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" className="h-8 text-[13px]" />
            </div>
            {registerApp.isError && <p className="text-[12px] text-severity-critical">Failed — slug may already be in use.</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="h-8 text-[13px]">Cancel</Button>
              <Button type="submit" disabled={registerApp.isPending} className="h-8 text-[13px]">
                {registerApp.isPending ? 'Creating…' : 'Create & Generate Key'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Key display dialog */}
      <Dialog open={!!createdKey} onOpenChange={(o) => !o && setCreatedKey(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>API Key Generated</DialogTitle>
            <DialogDescription>
              Copy this key now — it is stored hashed and will not be shown again.
            </DialogDescription>
          </DialogHeader>
          {createdKey && (
            <div className="space-y-4">
              <div className="rounded border border-border bg-muted/40 p-3">
                <div className="flex items-start gap-2">
                  <code className="flex-1 break-all font-mono text-[12px] text-foreground">{createdKey}</code>
                  <Button size="sm" variant="outline" onClick={copyKey} className="h-7 shrink-0 text-[11px]">
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  </Button>
                </div>
                <p className="mt-2 font-mono text-[10px] text-muted-foreground">
                  Prefix: {createdKey.slice(0, 12)}…
                </p>
              </div>
              {copied && <p className="text-[12px] text-emerald-600">Copied to clipboard.</p>}
              <div className="flex justify-end">
                <Button onClick={() => setCreatedKey(null)} className="h-8 text-[13px]">Done</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AppCard({ app, isAdmin, onToggle, onRotate }: {
  app: Application; isAdmin: boolean; onToggle: () => void; onRotate: () => void;
}) {
  const c = appColor(app.slug);
  const active = app.status === 'ACTIVE';

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded"
            style={{ backgroundColor: c.bg }}>
            <span className="font-mono text-[10px] font-semibold" style={{ color: c.fg }}>
              {app.slug.slice(0, 2).toUpperCase()}
            </span>
          </div>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-medium text-foreground">{app.name}</div>
            <div className="font-mono text-[10px] text-muted-foreground">{app.slug}</div>
          </div>
        </div>
        <span className={`shrink-0 font-mono text-[10px] font-semibold uppercase ${active ? 'text-emerald-600' : 'text-muted-foreground'}`}>
          {active ? '● ACTIVE' : '○ DISABLED'}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-2 rounded border border-border bg-muted/40 px-2.5 py-1.5">
        <code className="flex-1 truncate font-mono text-[11px] text-foreground">{app.keyPrefix}…</code>
        <span className="shrink-0 font-mono text-[10px] text-muted-foreground">hashed</span>
      </div>

      {isAdmin && (
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant="outline" onClick={onToggle} className="h-7 flex-1 text-[11px]">
            {active ? 'Disable' : 'Enable'}
          </Button>
          <Button size="sm" variant="outline" onClick={onRotate} className="h-7 flex-1 text-[11px]">
            <RefreshCw className="h-3 w-3" /> Rotate Key
          </Button>
        </div>
      )}
    </Card>
  );
}
