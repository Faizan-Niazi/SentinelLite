'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, ShieldAlert, Siren } from 'lucide-react';
import { api } from '@/lib/api';
import type { EventInvestigation } from '@/lib/types';
import { ApplicationBadge, SeverityBadge, StatusBadge } from '@/components/badges';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function InvestigationPage({
  params,
}: {
  params: { id: string };
}) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['event', params.id],
    queryFn: () => api<EventInvestigation>(`/events/${params.id}`),
  });

  if (isLoading) return <Skeleton className="h-[60vh] w-full" />;
  if (isError || !data) {
    return (
      <p className="text-sm text-severity-critical">
        Failed to load event investigation.
      </p>
    );
  }

  const { event, related } = data;

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Link href="/events" className="hover:text-foreground">
            Events
          </Link>
          <ChevronRight className="h-3 w-3" />
          <span>Investigation Timeline</span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <h1 className="font-mono text-xl font-semibold tracking-tight">
            {event.eventType}
          </h1>
          <SeverityBadge severity={event.severity} />
          {event.application && (
            <ApplicationBadge
              name={event.application.name}
              slug={event.application.slug}
            />
          )}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {new Date(event.timestamp).toLocaleString()} · Event ID{' '}
          <span className="font-mono">{event.id}</span>
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-sm">
              Correlated Events (Same IP / Actor)
            </CardTitle>
          </CardHeader>
          <CardContent>
            {related.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No correlated events found for this IP or actor.
              </p>
            ) : (
              <div className="space-y-2">
                {related.map((r) => (
                  <Link
                    key={r.id}
                    href={`/events/${r.id}`}
                    className="flex flex-col items-start justify-between gap-2 rounded-md border border-border px-3 py-2 text-xs transition-colors hover:bg-accent sm:flex-row sm:items-center"
                  >
                    <div className="flex items-center gap-2.5">
                      <SeverityBadge severity={r.severity} />
                      <span className="font-mono font-medium">{r.eventType}</span>
                      <span className="text-muted-foreground">
                        {r.ipAddress ?? r.email ?? '—'}
                      </span>
                    </div>
                    <span className="font-mono text-muted-foreground">
                      {new Date(r.timestamp).toLocaleTimeString()}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Triggered Alerts &amp; Incidents</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {event.alerts.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No alerts raised directly by this event.
                </p>
              ) : (
                event.alerts.map((al) => (
                  <div
                    key={al.id}
                    className="space-y-1.5 rounded-md border border-border p-2.5 text-xs"
                  >
                    <Link
                      href={`/alerts/${al.id}`}
                      className="flex items-center gap-1.5 font-medium hover:text-primary"
                    >
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{al.title}</span>
                    </Link>
                    <div className="flex items-center gap-1.5">
                      <SeverityBadge severity={al.severity} />
                      <StatusBadge status={al.status} />
                    </div>
                    {al.incident && (
                      <Link
                        href="/incidents"
                        className="mt-1 flex items-center gap-1 text-[11px] text-primary hover:underline"
                      >
                        <Siren className="h-3 w-3" />
                        Incident: {al.incident.title} ({al.incident.status})
                      </Link>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Event Metadata</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">IP Address</span>
                <span className="font-mono">{event.ipAddress ?? '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Actor</span>
                <span>{event.email ?? event.userId ?? '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Endpoint</span>
                <span className="font-mono">
                  {event.endpoint
                    ? `${event.method ?? ''} ${event.endpoint}`.trim()
                    : '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">HTTP Status</span>
                <span className="font-mono">{event.statusCode ?? '—'}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
