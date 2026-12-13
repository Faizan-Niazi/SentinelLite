'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { api } from '@/lib/api';
import type { Overview } from '@/lib/types';
import { PageHeader, RefreshButton } from '@/components/page-header';
import { SeverityCards } from '@/components/severity-cards';
import { SeverityBadge, StatusBadge } from '@/components/badges';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { relativeTime } from '@/lib/format';

const AlertTypesDonut = dynamic(
  () => import('@/components/charts/alert-types-donut').then((m) => m.AlertTypesDonut),
  { ssr: false, loading: () => <Skeleton className="h-[260px] w-full" /> },
);
const LogSourcesArea = dynamic(
  () => import('@/components/charts/log-sources-area').then((m) => m.LogSourcesArea),
  { ssr: false, loading: () => <Skeleton className="h-[220px] w-full" /> },
);

export default function OverviewPage() {
  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['overview'],
    queryFn: () => api<Overview>('/overview'),
    retry: 2,
  });

  return (
    <div className="space-y-5">
      <PageHeader title="Overview" description="Security posture across all connected sources.">
        <RefreshButton spinning={isFetching} onClick={() => refetch()} />
      </PageHeader>

      {/* Alert severity tiles */}
      <SeverityCards alerts={data?.alerts} loading={isLoading} />

      {isError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded border border-severity-critical/30 bg-severity-critical/5 px-4 py-2.5 text-[13px]">
          <span className="flex items-center gap-2 text-severity-critical">
            <AlertTriangle className="h-3.5 w-3.5" />
            Failed to load overview data.
          </span>
          <Button size="sm" variant="outline" onClick={() => refetch()} className="h-7 text-[12px]">Retry</Button>
        </div>
      )}

      {/* Stats row */}
      {!isError && (
        <div className="grid grid-cols-3 gap-px border border-border bg-border">
          {[
            { label: 'Events (24h)',      value: data?.totals.events24h },
            { label: 'Failed logins',     value: data?.totals.failedLogins24h },
            { label: 'Open incidents',    value: data?.totals.openIncidents ?? data?.totals.incidents },
          ].map(({ label, value }) => (
            <div key={label} className="bg-card px-5 py-4">
              <div className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">{label}</div>
              {isLoading ? (
                <Skeleton className="mt-2 h-6 w-10" />
              ) : (
                <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-foreground">
                  {value?.toLocaleString() ?? '—'}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Charts + IPs */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Event volume */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-[12px] font-medium uppercase tracking-widest text-muted-foreground">
              Event volume · last 24h
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isError ? (
              <EmptyState text="Data unavailable" />
            ) : isLoading || !data ? (
              <Skeleton className="h-[220px] w-full" />
            ) : data.logSources.series.length === 0 ? (
              <EmptyState text="No events in the last 24 hours" />
            ) : (
              <LogSourcesArea hours={data.logSources.hours} series={data.logSources.series} />
            )}
          </CardContent>
        </Card>

        {/* Event type breakdown */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-[12px] font-medium uppercase tracking-widest text-muted-foreground">
              Event types
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isError ? (
              <EmptyState text="Data unavailable" />
            ) : isLoading || !data ? (
              <Skeleton className="h-[220px] w-full" />
            ) : data.eventTypes.length === 0 ? (
              <EmptyState text="No events yet" />
            ) : (
              <AlertTypesDonut data={data.eventTypes} />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Top IPs + Recent alerts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Top IPs */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-[12px] font-medium uppercase tracking-widest text-muted-foreground">
              Top source IPs
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="space-y-px p-4">
                {[0,1,2].map(i => <Skeleton key={i} className="h-8 w-full" />)}
              </div>
            ) : isError || !data ? (
              <EmptyState text="Data unavailable" className="py-8" />
            ) : data.topIps.length === 0 ? (
              <EmptyState text="No IP activity recorded" className="py-8" />
            ) : (
              <div className="divide-y divide-border">
                {data.topIps.map((item, i) => (
                  <div key={item.ip} className="flex items-center justify-between gap-4 px-5 py-2.5">
                    <div className="flex items-center gap-3">
                      <span className="w-4 font-mono text-[11px] text-muted-foreground">{i + 1}</span>
                      <span className="max-w-[180px] truncate font-mono text-[12px] text-foreground" title={item.ip}>
                        {item.ip}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                      {item.count.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent alerts */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-[12px] font-medium uppercase tracking-widest text-muted-foreground">
              Recent alerts
            </CardTitle>
            <Link
              href="/alerts"
              className="flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
            >
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="space-y-px divide-y divide-border">
                {[0,1,2,3].map(i => <Skeleton key={i} className="h-10 w-full rounded-none" />)}
              </div>
            ) : isError ? (
              <EmptyState text="Failed to load alerts" className="py-8" />
            ) : !data || data.recentAlerts.length === 0 ? (
              <EmptyState text="No alerts yet" className="py-8" />
            ) : (
              <div className="divide-y divide-border">
                {data.recentAlerts.map((al) => (
                  <Link
                    key={al.id}
                    href={`/alerts/${al.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-2.5 transition-colors hover:bg-accent"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <SeverityBadge severity={al.severity} />
                      <span className="truncate text-[13px] text-foreground">{al.title}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <StatusBadge status={al.status} />
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {relativeTime(al.createdAt)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function EmptyState({ text, className }: { text: string; className?: string }) {
  return (
    <div className={`flex items-center justify-center text-[12px] text-muted-foreground ${className ?? 'h-[220px]'}`}>
      {text}
    </div>
  );
}
