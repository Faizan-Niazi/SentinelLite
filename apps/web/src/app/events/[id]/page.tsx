'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Filter,
  ShieldAlert,
  Siren,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { EventInvestigation } from '@/lib/types';
import { relativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ApplicationBadge, SeverityBadge, StatusBadge } from '@/components/badges';
import { CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

export default function InvestigationPage({
  params,
}: {
  params: { id: string };
}) {
  const [copied, setCopied] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['event', params.id],
    queryFn: () => api<EventInvestigation>(`/events/${params.id}`),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full rounded-lg" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Skeleton className="h-96 rounded-lg lg:col-span-7" />
          <Skeleton className="h-96 rounded-lg lg:col-span-5" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="surface-tactical rounded-lg p-8 text-center">
        <p className="text-sm font-medium text-severity-critical">
          Failed to load event investigation.
        </p>
        <div className="mt-4 flex items-center justify-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/events">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Events
            </Link>
          </Button>
          <Button size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const { event, related } = data;

  function copyJson() {
    navigator.clipboard?.writeText(JSON.stringify(event, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-5">
      {/* Forensic Hero Header */}
      <header className="surface-hero rounded-lg p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
              <Link href="/events" className="hover:text-foreground">
                Events
              </Link>
              <ChevronRight className="h-3 w-3" />
              <span>Forensic Investigation</span>
            </div>
            <h1 className="mt-2 break-all font-display text-2xl font-bold tracking-tight text-foreground">
              {event.eventType}
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <SeverityBadge severity={event.severity} />
              {event.application && (
                <ApplicationBadge name={event.application.name} slug={event.application.slug} />
              )}
              {event.statusCode != null && (
                <span
                  className={cn(
                    'rounded border px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums',
                    event.statusCode >= 500
                      ? 'border-severity-critical/30 bg-severity-critical/10 text-severity-critical'
                      : event.statusCode >= 400
                        ? 'border-severity-medium/30 bg-severity-medium/10 text-severity-medium'
                        : 'border-success/30 bg-success/10 text-success',
                  )}
                >
                  {event.method ? `${event.method} ` : ''}HTTP {event.statusCode}
                </span>
              )}
            </div>
            <p className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              <span>{new Date(event.timestamp).toLocaleString()}</span>
              <span>·</span>
              <span>{relativeTime(event.timestamp)}</span>
              <span>·</span>
              <span className="break-all">ID: {event.id}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={copyJson}>
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-success" /> Copied JSON
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" /> Copy Raw JSON
                </>
              )}
            </Button>
            {event.ipAddress && (
              <Button asChild size="sm">
                <Link href={`/events?q=${encodeURIComponent(event.ipAddress)}`}>
                  <Filter className="h-3.5 w-3.5" /> Pivot on IP
                </Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* 2-Pane Forensic Payload + Vertical Correlation Timeline */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Forensic Facts + Raw Payload + Linked Alerts */}
        <div className="space-y-4 lg:col-span-7">
          <div className="surface-tactical rounded-lg">
            <CardHeader className="border-b border-border/60 pb-3">
              <CardTitle className="font-display text-sm font-bold">
                Forensic Event Facts
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <MetaCell label="Source IP" value={event.ipAddress ?? '—'} mono />
                <MetaCell label="Actor" value={event.email ?? event.userId ?? '—'} mono />
                <MetaCell
                  label="Endpoint"
                  value={event.endpoint ? `${event.method ?? ''} ${event.endpoint}`.trim() : '—'}
                  mono
                  className="sm:col-span-2"
                />
                <MetaCell
                  label="HTTP Status"
                  value={event.statusCode != null ? String(event.statusCode) : '—'}
                  mono
                />
                <MetaCell
                  label="Observed (ISO)"
                  value={new Date(event.timestamp).toISOString()}
                  mono
                />
                <MetaCell
                  label="User Agent"
                  value={event.userAgent ?? '—'}
                  className="sm:col-span-2"
                />
              </dl>
            </CardContent>
          </div>

          <div className="surface-tactical rounded-lg">
            <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-border/60 pb-3">
              <CardTitle className="font-display text-sm font-bold">
                Raw Event Payload
              </CardTitle>
              <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={copyJson}>
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-success" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" /> Copy
                  </>
                )}
              </Button>
            </CardHeader>
            <CardContent className="pt-4">
              <pre className="max-h-96 overflow-auto rounded-md border border-border bg-muted/40 p-3.5 font-mono text-[11px] leading-relaxed text-foreground">
                {JSON.stringify(event, null, 2)}
              </pre>
            </CardContent>
          </div>

          <div className="surface-tactical rounded-lg">
            <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-border/60 pb-3">
              <CardTitle className="font-display text-sm font-bold">
                Linked Alerts &amp; Incidents
              </CardTitle>
              <span className="rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                {event.alerts.length}
              </span>
            </CardHeader>
            <CardContent className="space-y-2.5 pt-4">
              {event.alerts.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No detection alerts raised directly by this event.
                </p>
              ) : (
                event.alerts.map((al) => (
                  <div
                    key={al.id}
                    className="space-y-2 rounded-md border border-border bg-muted/20 p-3 text-xs"
                  >
                    <Link
                      href={`/alerts/${al.id}`}
                      className="flex items-start gap-2 font-medium text-foreground hover:text-primary"
                    >
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-severity-high" />
                      <span>{al.title}</span>
                    </Link>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <SeverityBadge severity={al.severity} />
                      <StatusBadge status={al.status} />
                      {al.ruleId && (
                        <span className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                          {al.ruleId}
                        </span>
                      )}
                    </div>
                    {al.incident && (
                      <Link
                        href="/incidents"
                        className="flex items-center gap-1.5 rounded border border-primary/20 bg-primary/10 px-2 py-1 text-[11px] font-medium text-primary hover:bg-primary/15"
                      >
                        <Siren className="h-3 w-3 shrink-0" />
                        <span className="truncate">
                          {al.incident.title} ({al.incident.status})
                        </span>
                      </Link>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </div>
        </div>

        {/* Right: Vertical Correlation Timeline */}
        <div className="surface-tactical rounded-lg lg:col-span-5">
          <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-border/60 pb-3">
            <div>
              <CardTitle className="font-display text-sm font-bold">
                Correlation Timeline
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Events sharing source IP or actor identity
              </p>
            </div>
            <span className="rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
              {related.length} related
            </span>
          </CardHeader>
          <CardContent className="pt-4">
            {related.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">
                No correlated events found for this source IP or actor.
              </p>
            ) : (
              <div className="relative space-y-2.5 border-l border-border pl-5">
                {related.map((r) => (
                  <Link
                    key={r.id}
                    href={`/events/${r.id}`}
                    className="group relative block rounded-md border border-border bg-card px-3.5 py-2.5 transition-colors hover:border-primary/40 hover:bg-accent/50"
                  >
                    <span
                      className={cn(
                        'absolute -left-[25px] top-4 h-2.5 w-2.5 rounded-full border-2 border-background',
                        r.severity === 'CRITICAL'
                          ? 'bg-severity-critical'
                          : r.severity === 'HIGH'
                            ? 'bg-severity-high'
                            : r.severity === 'MEDIUM'
                              ? 'bg-severity-medium'
                              : 'bg-severity-low',
                      )}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <SeverityBadge severity={r.severity} />
                      <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                        {new Date(r.timestamp).toLocaleTimeString()} · {relativeTime(r.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1.5 font-mono text-xs font-semibold text-foreground group-hover:text-primary">
                      {r.eventType}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
                      <span>{r.ipAddress ?? r.email ?? '—'}</span>
                      {r.statusCode != null && (
                        <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] tabular-nums">
                          {r.method ? `${r.method} ` : ''}
                          {r.statusCode}
                        </span>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </div>
      </div>
    </div>
  );
}

function MetaCell({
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
    <div className={cn('rounded-md border border-border/60 bg-muted/25 p-3', className)}>
      <dt className="font-mono text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </dt>
      <dd className={cn('mt-1 break-all text-xs text-foreground', mono && 'font-mono')}>
        {value}
      </dd>
    </div>
  );
}
