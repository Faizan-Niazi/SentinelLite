'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Cpu,
  KeyRound,
  PauseCircle,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Webhook,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { Application, UserSummary } from '@/lib/types';
import { stringToHue } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PageHeader, RefreshButton } from '@/components/page-header';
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

interface CreatedAppResponse extends Application {
  apiKey: string;
}

type SdkTab = 'curl' | 'node' | 'python';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

const PIPELINE_NODES = [
  {
    icon: Server,
    title: 'Connected App',
    subtitle: 'Service telemetry',
  },
  {
    icon: KeyRound,
    title: 'Bearer sk_live_•••',
    subtitle: 'SHA-256 verified',
  },
  {
    icon: Webhook,
    title: 'NestJS API',
    subtitle: '/api/v1/logs',
  },
  {
    icon: Cpu,
    title: 'Correlation Engine',
    subtitle: 'Rules & alerts',
  },
];

function buildSnippets(app: Application): Record<SdkTab, string> {
  const keyPlaceholder = `${app.keyPrefix}YOUR_SECRET_KEY`;
  return {
    curl: `curl -X POST ${API_BASE}/api/v1/logs \\
  -H "Authorization: Bearer ${keyPlaceholder}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "eventType": "LOGIN_FAILED",
    "severity": "MEDIUM",
    "ipAddress": "203.0.113.10",
    "email": "operator@example.com",
    "endpoint": "/api/auth/login",
    "method": "POST",
    "statusCode": 401,
    "metadata": { "service": "${app.slug}" }
  }'`,
    node: `await fetch('${API_BASE}/api/v1/logs', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer ${keyPlaceholder}',
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    eventType: 'LOGIN_FAILED',
    severity: 'MEDIUM',
    ipAddress: '203.0.113.10',
    email: 'operator@example.com',
    endpoint: '/api/auth/login',
    method: 'POST',
    statusCode: 401,
    metadata: { service: '${app.slug}' },
  }),
});`,
    python: `import requests

requests.post(
    "${API_BASE}/api/v1/logs",
    headers={
        "Authorization": "Bearer ${keyPlaceholder}",
        "Content-Type": "application/json",
    },
    json={
        "eventType": "LOGIN_FAILED",
        "severity": "MEDIUM",
        "ipAddress": "203.0.113.10",
        "email": "operator@example.com",
        "endpoint": "/api/auth/login",
        "method": "POST",
        "statusCode": 401,
        "metadata": {"service": "${app.slug}"},
    },
    timeout=5,
)`,
  };
}

export default function ApplicationsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [rotateTarget, setRotateTarget] = useState<Application | null>(null);
  const [sdkApp, setSdkApp] = useState<Application | null>(null);
  const [sdkTab, setSdkTab] = useState<SdkTab>('curl');
  const [sdkCopied, setSdkCopied] = useState(false);
  const [copied, setCopied] = useState(false);

  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => api<UserSummary>('/auth/me'),
  });
  const isAdmin = me?.role === 'ADMIN';

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['applications'],
    queryFn: () => api<Application[]>('/applications'),
  });

  const registerApp = useMutation({
    mutationFn: () =>
      api<CreatedAppResponse>('/applications', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          slug:
            slug.trim() ||
            name
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, ''),
        }),
      }),
    onSuccess: (res) => {
      setOpen(false);
      setName('');
      setSlug('');
      setCopied(false);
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
    mutationFn: (id: string) =>
      api<CreatedAppResponse>(`/applications/${id}/rotate`, { method: 'POST' }),
    onSuccess: (res) => {
      setRotateTarget(null);
      setCopied(false);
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

  function copySdkSnippet(code: string) {
    navigator.clipboard?.writeText(code);
    setSdkCopied(true);
    setTimeout(() => setSdkCopied(false), 1800);
  }

  const apps = data ?? [];
  const activeCount = apps.filter((a) => a.status === 'ACTIVE').length;
  const pausedCount = apps.length - activeCount;

  const activeSnippets = sdkApp ? buildSnippets(sdkApp) : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Applications"
        description="Telemetry ingestion pipeline, connector vaults, and SHA-256 API key provisioning."
      >
        <RefreshButton spinning={isFetching} onClick={() => refetch()} />
        {isAdmin && (
          <Button
            onClick={() => {
              setCreatedKey(null);
              setOpen(true);
            }}
            size="sm"
            className="h-8"
          >
            <Plus className="h-3.5 w-3.5" /> Register Source
          </Button>
        )}
      </PageHeader>

      {/* 4-Node Ingestion Pipeline Hero Banner */}
      <section className="surface-hero rounded-lg p-5">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-primary">
                Live Ingestion Pipeline Architecture
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {PIPELINE_NODES.map((node, idx) => {
                const Icon = node.icon;
                return (
                  <div key={node.title} className="flex items-center gap-2">
                    <div className="surface-tactical flex items-center gap-2.5 rounded-md px-3 py-2">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-primary/25 bg-primary/10 text-primary">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="font-display text-xs font-semibold text-foreground">
                          {node.title}
                        </div>
                        <div className="font-mono text-[10px] text-muted-foreground">
                          {node.subtitle}
                        </div>
                      </div>
                    </div>
                    {idx < PIPELINE_NODES.length - 1 && (
                      <ArrowRight className="hidden h-4 w-4 shrink-0 text-primary/60 sm:block" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-3 gap-3 border-t border-border/70 pt-4 xl:border-l xl:border-t-0 xl:pl-6 xl:pt-0">
            <KpiStat label="Sources" value={apps.length} loading={isLoading} icon={Server} />
            <KpiStat
              label="Active"
              value={activeCount}
              loading={isLoading}
              icon={CheckCircle2}
              tone="text-success"
            />
            <KpiStat
              label="Paused"
              value={pausedCount}
              loading={isLoading}
              icon={PauseCircle}
              tone="text-muted-foreground"
            />
          </div>
        </div>
      </section>

      {isError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-severity-critical/30 bg-severity-critical/10 px-4 py-3 text-sm"
        >
          <span className="text-severity-critical">Failed to load applications.</span>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-48 w-full" />
          ))}
        </div>
      ) : apps.length === 0 ? (
        <Card className="border-dashed py-14 text-center text-sm text-muted-foreground">
          No applications registered yet.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {apps.map((app) => {
            const hue = stringToHue(app.slug);
            const active = app.status === 'ACTIVE';
            return (
              <Card key={app.id} className="surface-tactical flex flex-col justify-between p-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div
                        className="app-badge flex h-9 w-9 shrink-0 items-center justify-center rounded-md border"
                        style={{ '--app-hue': hue } as React.CSSProperties}
                      >
                        <span className="font-mono text-xs font-semibold">
                          {app.slug.slice(0, 2).toUpperCase()}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-display text-sm font-semibold text-foreground">
                          {app.name}
                        </div>
                        <div className="truncate font-mono text-[11px] text-muted-foreground">
                          {app.slug}
                        </div>
                      </div>
                    </div>
                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider',
                        active
                          ? 'border-success/30 bg-success/10 text-success'
                          : 'border-border bg-muted text-muted-foreground',
                      )}
                    >
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          active ? 'animate-pulse bg-success' : 'bg-muted-foreground',
                        )}
                      />
                      {active ? 'ACTIVE' : 'PAUSED'}
                    </span>
                  </div>

                  {/* Key Prefix Vault Chip */}
                  <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/45 px-3 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <KeyRound className="h-3.5 w-3.5 shrink-0 text-primary" />
                      <code className="truncate font-mono text-[11px] font-medium text-foreground">
                        {app.keyPrefix}••••••••
                      </code>
                    </div>
                    <span className="shrink-0 rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                      SHA-256
                    </span>
                  </div>

                  <p className="font-mono text-[10px] text-muted-foreground">
                    Registered {new Date(app.createdAt).toLocaleDateString()}
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap gap-2 border-t border-border/70 pt-3">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setSdkTab('curl');
                      setSdkCopied(false);
                      setSdkApp(app);
                    }}
                    className="h-7 flex-1 text-[11px]"
                  >
                    <Code2 className="h-3.5 w-3.5" /> Integration SDK
                  </Button>
                  {isAdmin && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={toggleStatus.isPending}
                        onClick={() =>
                          toggleStatus.mutate({
                            id: app.id,
                            status: active ? 'DISABLED' : 'ACTIVE',
                          })
                        }
                        className="h-7 text-[11px]"
                      >
                        {active ? 'Pause' : 'Resume'}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setRotateTarget(app)}
                        className="h-7 text-[11px]"
                        aria-label={`Rotate API key for ${app.name}`}
                      >
                        <RefreshCw className="h-3 w-3" /> Rotate
                      </Button>
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Integration SDK Drawer */}
      <Drawer open={!!sdkApp} onOpenChange={(o) => !o && setSdkApp(null)}>
        <DrawerContent className="w-full max-w-xl p-5 sm:p-6">
          {sdkApp && activeSnippets && (
            <div className="flex h-full min-h-0 flex-col gap-5 overflow-y-auto pr-1">
              <div className="relative">
                <DrawerHeader className="p-0 pb-4 pr-10">
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-primary">
                      POST /api/v1/logs
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {sdkApp.slug}
                    </span>
                  </div>
                  <DrawerTitle className="mt-2 font-display text-lg">
                    Integration SDK — {sdkApp.name}
                  </DrawerTitle>
                  <DrawerDescription>
                    Stream structured security telemetry authenticated via Bearer API key.
                  </DrawerDescription>
                </DrawerHeader>
                <DrawerClose asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-8 w-8"
                    aria-label="Close integration SDK drawer"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </DrawerClose>
              </div>

              <div className="surface-tactical flex items-center justify-between gap-3 rounded-lg px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <KeyRound className="h-4 w-4 shrink-0 text-primary" />
                  <span className="truncate font-mono text-xs text-foreground">
                    Prefix: {sdkApp.keyPrefix}…
                  </span>
                </div>
                <span className="font-mono text-[10px] text-muted-foreground">
                  Hashed with SHA-256
                </span>
              </div>

              {/* Language Tabs */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div
                    role="tablist"
                    aria-label="SDK language"
                    className="inline-flex rounded-md border border-border bg-muted/40 p-0.5"
                  >
                    {(
                      [
                        { id: 'curl', label: 'cURL' },
                        { id: 'node', label: 'Node.js fetch' },
                        { id: 'python', label: 'Python requests' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={sdkTab === tab.id}
                        onClick={() => {
                          setSdkTab(tab.id);
                          setSdkCopied(false);
                        }}
                        className={cn(
                          'rounded px-2.5 py-1 text-xs font-medium transition-colors',
                          sdkTab === tab.id
                            ? 'bg-primary text-primary-foreground'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => copySdkSnippet(activeSnippets[sdkTab])}
                    className="h-7 text-xs"
                  >
                    {sdkCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-success" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copy
                      </>
                    )}
                  </Button>
                </div>

                <pre className="overflow-x-auto rounded-lg border border-shell-border bg-shell p-4 font-mono text-xs leading-relaxed text-shell-foreground">
                  {activeSnippets[sdkTab]}
                </pre>
              </div>

              <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-4 text-xs">
                <div className="font-display text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Required Headers &amp; Fields
                </div>
                <ul className="space-y-1.5 font-mono text-[11px] text-foreground">
                  <li>
                    <span className="text-primary">Authorization</span>: Bearer sk_live_…
                  </li>
                  <li>
                    <span className="text-primary">eventType</span>: LOGIN_FAILED, ROLE_CHANGED,
                    DATA_EXPORT, etc.
                  </li>
                  <li>
                    <span className="text-primary">severity</span>: LOW | MEDIUM | HIGH | CRITICAL
                  </li>
                  <li>
                    <span className="text-primary">ipAddress</span>: Source IPv4/IPv6 for
                    correlation grouping
                  </li>
                </ul>
              </div>
            </div>
          )}
        </DrawerContent>
      </Drawer>

      {/* Register Application Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display">Register Telemetry Source</DialogTitle>
            <DialogDescription>
              Admin only. Provisions a new application connector and issues a one-time API key.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              registerApp.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label htmlFor="app-name" className="text-xs font-medium text-muted-foreground">
                Application Name
              </label>
              <Input
                id="app-name"
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 100))}
                placeholder="e.g. Payment Gateway API"
                maxLength={100}
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="app-slug" className="text-xs font-medium text-muted-foreground">
                Slug (optional)
              </label>
              <Input
                id="app-slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value.slice(0, 64))}
                placeholder="e.g. payment-gateway"
                maxLength={64}
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                className="font-mono text-xs"
              />
            </div>
            {registerApp.isError && (
              <p role="alert" className="text-xs text-severity-critical">
                Failed to register source — slug may already be in use.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={registerApp.isPending}>
                {registerApp.isPending ? 'Creating…' : 'Create & Generate Key'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Rotate Key Confirmation Dialog */}
      <Dialog open={!!rotateTarget} onOpenChange={(o) => !o && setRotateTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display">Rotate API Key?</DialogTitle>
            <DialogDescription>
              Rotating the key for{' '}
              <span className="font-semibold text-foreground">{rotateTarget?.name}</span>{' '}
              immediately invalidates{' '}
              <span className="font-mono">{rotateTarget?.keyPrefix}…</span>. Connected services
              must be updated to avoid 401 responses.
            </DialogDescription>
          </DialogHeader>
          {rotateKey.isError && (
            <p role="alert" className="text-xs text-severity-critical">
              Failed to rotate API key.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRotateTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={rotateKey.isPending}
              onClick={() => rotateTarget && rotateKey.mutate(rotateTarget.id)}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', rotateKey.isPending && 'animate-spin')} />
              {rotateKey.isPending ? 'Rotating…' : 'Rotate Key'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* One-time API Key Reveal Dialog */}
      <Dialog open={!!createdKey} onOpenChange={(o) => !o && setCreatedKey(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display">One-Time Ingestion API Key</DialogTitle>
            <DialogDescription>
              Store this secret in your application vault now.
            </DialogDescription>
          </DialogHeader>
          {createdKey && (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-lg border border-severity-medium/40 bg-severity-medium/10 p-3 text-xs text-foreground">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-severity-medium" />
                <span>
                  This secret is stored as a one-way SHA-256 hash and will{' '}
                  <strong>never be displayed again</strong> after closing this dialog.
                </span>
              </div>

              <div className="rounded-lg border border-shell-border bg-shell p-3">
                <div className="flex items-start gap-2">
                  <code className="flex-1 break-all font-mono text-xs text-shell-foreground">
                    {createdKey}
                  </code>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={copyKey}
                    className="h-8 shrink-0 text-xs"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-success" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copy
                      </>
                    )}
                  </Button>
                </div>
                <p className="mt-2 font-mono text-[10px] text-shell-muted">
                  Prefix: {createdKey.slice(0, 12)}…
                </p>
              </div>
              <div className="flex justify-end">
                <Button onClick={() => setCreatedKey(null)}>I have saved this key</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function KpiStat({
  label,
  value,
  loading,
  icon: Icon,
  tone = 'text-primary',
}: {
  label: string;
  value: number;
  loading: boolean;
  icon: typeof Server;
  tone?: string;
}) {
  return (
    <div className="min-w-20 text-left">
      <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        <Icon className={cn('h-3 w-3', tone)} />
        {label}
      </div>
      {loading ? (
        <Skeleton className="mt-1 h-7 w-10" />
      ) : (
        <div className="mt-0.5 font-display text-2xl font-bold tabular-nums text-foreground">
          {value}
        </div>
      )}
    </div>
  );
}
