'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Crosshair,
  EyeOff,
  KeyRound,
  Lock,
  Radar,
  Server,
  ShieldAlert,
  ShieldCheck,
  Siren,
  UploadCloud,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { Overview, UserProfile } from '@/lib/types';
import { relativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PageHeader, RefreshButton } from '@/components/page-header';
import { SeverityCards } from '@/components/severity-cards';
import { SeverityBadge, StatusBadge } from '@/components/badges';
import { CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';

const AlertTypesDonut = dynamic(
  () => import('@/components/charts/alert-types-donut').then((m) => m.AlertTypesDonut),
  { ssr: false, loading: () => <Skeleton className="h-[240px] w-full" /> },
);
const LogSourcesArea = dynamic(
  () => import('@/components/charts/log-sources-area').then((m) => m.LogSourcesArea),
  { ssr: false, loading: () => <Skeleton className="h-[240px] w-full" /> },
);

interface MitreTactic {
  id: string;
  name: string;
  shortLabel: string;
  pattern: RegExp;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MITRE_TACTICS: MitreTactic[] = [
  {
    id: 'TA0006',
    name: 'Credential Access',
    shortLabel: 'Auth / Brute Force',
    pattern: /(LOGIN|AUTH|PASSWORD|BRUTE|MFA|CREDENTIAL|TOKEN|SESSION)/i,
    href: '/events?q=LOGIN_FAILED',
    icon: Lock,
  },
  {
    id: 'TA0004',
    name: 'Privilege Escalation',
    shortLabel: 'IAM / Role Shifts',
    pattern: /(PRIV|ROLE|ADMIN|SUDO|ESCALAT|PERMISSION|IAM|USER_UPDATE)/i,
    href: '/alerts',
    icon: ShieldAlert,
  },
  {
    id: 'TA0010',
    name: 'Exfiltration',
    shortLabel: 'Bulk Export / Read',
    pattern: /(EXPORT|DOWNLOAD|EXFIL|DUMP|BACKUP|TRANSFER|BULK)/i,
    href: '/events?q=EXPORT',
    icon: UploadCloud,
  },
  {
    id: 'TA0005',
    name: 'Defense Evasion',
    shortLabel: 'Policy / Bypass',
    pattern: /(BYPASS|DISABLE|TAMPER|EVAS|DELETE|RULE|SUSPICIOUS|POLICY|CONFIG|BLOCKED|RATE_LIMIT)/i,
    href: '/alerts',
    icon: EyeOff,
  },
];

const SEV_STRIPE: Record<string, string> = {
  CRITICAL: 'bg-severity-critical',
  HIGH: 'bg-severity-high',
  MEDIUM: 'bg-severity-medium',
  LOW: 'bg-severity-low',
};

function computePosture(data: Overview | undefined, mfaEnabled: boolean | undefined) {
  const critOpen = data?.alerts.criticalOpen ?? 0;
  const highOpen = data?.alerts.highOpen ?? 0;
  const medOpen = data?.alerts.mediumOpen ?? 0;
  const openInc = data?.totals.openIncidents ?? 0;
  const mfaPenalty = mfaEnabled === false ? 12 : 0;

  const raw =
    100 -
    Math.min(40, critOpen * 12) -
    Math.min(25, highOpen * 5) -
    Math.min(10, medOpen * 2) -
    Math.min(15, openInc * 5) -
    mfaPenalty;
  const score = Math.max(0, Math.min(100, raw));

  if (score >= 85) {
    return {
      score,
      defcon: 'DEFCON 5',
      status: 'NOMINAL',
      text: 'text-success',
      badge: 'border-success/30 bg-success/10 text-success',
      mfaPenalty,
    };
  }
  if (score >= 65) {
    return {
      score,
      defcon: 'DEFCON 4',
      status: 'GUARDED',
      text: 'text-primary',
      badge: 'border-primary/30 bg-primary/10 text-primary',
      mfaPenalty,
    };
  }
  if (score >= 45) {
    return {
      score,
      defcon: 'DEFCON 3',
      status: 'ELEVATED',
      text: 'text-severity-medium',
      badge: 'border-severity-medium/30 bg-severity-medium/10 text-severity-medium',
      mfaPenalty,
    };
  }
  if (score >= 25) {
    return {
      score,
      defcon: 'DEFCON 2',
      status: 'HIGH RISK',
      text: 'text-severity-high',
      badge: 'border-severity-high/30 bg-severity-high/10 text-severity-high',
      mfaPenalty,
    };
  }
  return {
    score,
    defcon: 'DEFCON 1',
    status: 'CRITICAL',
    text: 'text-severity-critical',
    badge: 'border-severity-critical/30 bg-severity-critical/10 text-severity-critical',
    mfaPenalty,
  };
}

function PostureGauge({
  score,
  toneClass,
}: {
  score: number;
  toneClass: string;
}) {
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const arcFraction = 0.75; // 270 deg radial gauge
  const arcLength = circumference * arcFraction;
  const filledLength = (score / 100) * arcLength;

  return (
    <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
      <svg
        viewBox="0 0 140 140"
        className="h-full w-full -rotate-[225deg]"
        role="img"
        aria-label={`Threat readiness score ${score} out of 100`}
      >
        <circle
          cx="70"
          cy="70"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${arcLength} ${circumference}`}
          className="text-muted"
        />
        <circle
          cx="70"
          cy="70"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${filledLength} ${circumference}`}
          className={cn('transition-all duration-300', toneClass)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
        <span className={cn('font-display text-4xl font-bold leading-none tabular-nums', toneClass)}>
          {score}
        </span>
        <span className="mt-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          / 100 Score
        </span>
      </div>
    </div>
  );
}

export default function OverviewPage() {
  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => api<UserProfile>('/auth/me'),
    staleTime: 30_000,
  });

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['overview'],
    queryFn: () => api<Overview>('/overview'),
    retry: 2,
  });

  const posture = computePosture(data, me?.mfaEnabled);
  const maxIpCount = data?.topIps.reduce((max, item) => Math.max(max, item.count), 0) ?? 0;

  const mitreCounts = MITRE_TACTICS.map((tactic) => {
    const eventHits = (data?.eventTypes ?? []).reduce(
      (sum, et) => (tactic.pattern.test(et.type) ? sum + et.count : sum),
      0,
    );
    const alertHits = (data?.recentAlerts ?? []).reduce(
      (sum, al) =>
        tactic.pattern.test(`${al.ruleId ?? ''} ${al.title}`) ? sum + 1 : sum,
      0,
    );
    return {
      ...tactic,
      eventHits,
      alertHits,
      total: eventHits + alertHits,
    };
  });
  const activeTacticsCount = mitreCounts.filter((t) => t.total > 0).length;

  const events24h = data?.totals.events24h ?? 0;
  const totalEvents = data?.totals.events ?? 0;
  const failed24h = data?.totals.failedLogins24h ?? 0;
  const openInc = data?.totals.openIncidents ?? data?.totals.incidents ?? 0;
  const totalInc = data?.totals.incidents ?? 0;

  const velocityTiles = [
    {
      label: 'Events (24h)',
      value: data?.totals.events24h,
      ratio: totalEvents > 0 ? Math.min(100, Math.round((events24h / totalEvents) * 100)) : 0,
      sub: data ? `${totalEvents.toLocaleString()} indexed` : '—',
      icon: Activity,
      bar: 'bg-primary',
      tone: 'border-primary/25 bg-primary/10 text-primary',
    },
    {
      label: 'Auth Failures',
      value: data?.totals.failedLogins24h,
      ratio: events24h > 0 ? Math.min(100, Math.round((failed24h / events24h) * 100)) : 0,
      sub: data && events24h > 0 ? `${Math.round((failed24h / events24h) * 100)}% of 24h flow` : '24h window',
      icon: KeyRound,
      bar: 'bg-severity-high',
      tone: 'border-severity-high/25 bg-severity-high/10 text-severity-high',
    },
    {
      label: 'Active Incidents',
      value: data ? openInc : undefined,
      ratio: totalInc > 0 ? Math.min(100, Math.round((openInc / totalInc) * 100)) : 0,
      sub: data ? `${totalInc.toLocaleString()} total cases` : '—',
      icon: Siren,
      bar: 'bg-severity-critical',
      tone: 'border-severity-critical/25 bg-severity-critical/10 text-severity-critical',
    },
    {
      label: 'Connected Sources',
      value: data?.totals.applications,
      ratio: data && data.totals.applications > 0 ? 100 : 0,
      sub: data
        ? `${data.totals.users.toLocaleString()} operator${data.totals.users === 1 ? '' : 's'}`
        : '—',
      icon: Server,
      bar: 'bg-success',
      tone: 'border-success/25 bg-success/10 text-success',
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="SOC War-Room Overview"
        description="Live threat posture, MITRE ATT&CK kill-chain pressure, and active triage telemetry."
      >
        <RefreshButton spinning={isFetching} onClick={() => refetch()} />
      </PageHeader>

      {/* Command Hero Bento Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Col 1–4: Threat Posture & Readiness Gauge */}
        <section className="surface-hero flex flex-col justify-between gap-4 rounded-lg p-5 lg:col-span-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Threat Posture &amp; Readiness
              </p>
              <h2 className="mt-1 font-display text-lg font-bold tracking-tight text-foreground">
                Command Readiness
              </h2>
            </div>
            {isLoading ? (
              <Skeleton className="h-5 w-24 rounded-full" />
            ) : (
              <span
                className={cn(
                  'inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider',
                  posture.badge,
                )}
              >
                {posture.defcon} · {posture.status}
              </span>
            )}
          </div>

          <div className="flex flex-col items-center gap-3">
            {isLoading ? (
              <Skeleton className="h-32 w-32 shrink-0 rounded-full" />
            ) : (
              <PostureGauge score={posture.score} toneClass={posture.text} />
            )}

            <div className="grid w-full grid-cols-3 gap-2 text-center">
              <div className="rounded-md border border-border/70 bg-muted/40 px-2 py-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  Crit / High
                </div>
                <div className="mt-1 whitespace-nowrap font-mono text-sm font-bold tabular-nums text-foreground">
                  {isLoading
                    ? '—'
                    : `${data?.alerts.criticalOpen ?? 0} / ${data?.alerts.highOpen ?? 0}`}
                </div>
              </div>
              <div className="rounded-md border border-border/70 bg-muted/40 px-2 py-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  Incidents
                </div>
                <div className="mt-1 whitespace-nowrap font-mono text-sm font-bold tabular-nums text-foreground">
                  {isLoading ? '—' : openInc}
                </div>
              </div>
              <div className="rounded-md border border-border/70 bg-muted/40 px-2 py-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  MFA
                </div>
                <div
                  className={cn(
                    'mt-1 inline-flex items-center justify-center gap-1 whitespace-nowrap font-mono text-sm font-bold',
                    me?.mfaEnabled ? 'text-success' : 'text-severity-medium',
                  )}
                >
                  {me?.mfaEnabled ? (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" /> On
                    </>
                  ) : me ? (
                    <>
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0" /> -{posture.mfaPenalty}
                    </>
                  ) : (
                    '—'
                  )}
                </div>
              </div>
            </div>
          </div>

          {me && !me.mfaEnabled ? (
            <div className="flex items-center justify-between gap-2 rounded-md border border-severity-medium/30 bg-severity-medium/10 px-3 py-2">
              <span className="text-xs font-medium text-foreground">
                Enable TOTP MFA to harden SOC access
              </span>
              <Button
                asChild
                size="sm"
                variant="outline"
                className="h-7 shrink-0 border-severity-medium/40 bg-card px-2.5 text-[11px] hover:bg-accent"
              >
                <Link href="/security">
                  Enable MFA <ArrowRight className="h-3 w-3" />
                </Link>
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-between border-t border-border/60 pt-2.5 font-mono text-[10px] text-muted-foreground">
              <span>Live scoring from alerts, incidents &amp; MFA</span>
              <Link href="/alerts" className="font-medium text-primary hover:underline">
                Triage →
              </Link>
            </div>
          )}
        </section>

        {/* Col 5–8: MITRE ATT&CK Kill-Chain Coverage Matrix */}
        <section className="surface-tactical flex flex-col justify-between gap-3 rounded-lg p-5 lg:col-span-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                MITRE ATT&amp;CK Kill-Chain
              </p>
              <h2 className="mt-1 font-display text-lg font-bold tracking-tight text-foreground">
                Tactic Coverage Matrix
              </h2>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-muted-foreground">
              <Crosshair className="h-3 w-3 text-primary" />
              {isLoading ? '—' : `${activeTacticsCount}/4 active`}
            </span>
          </div>

          <div className="grid flex-1 grid-cols-2 gap-2.5">
            {isLoading
              ? Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-24 w-full rounded-md" />
                ))
              : mitreCounts.map((tactic) => {
                  const Icon = tactic.icon;
                  const active = tactic.total > 0;
                  return (
                    <Link
                      key={tactic.id}
                      href={tactic.href}
                      className={cn(
                        'group relative flex flex-col justify-between overflow-hidden rounded-md border p-3 transition-colors',
                        active
                          ? 'border-border bg-card hover:border-primary/40 hover:bg-accent/50'
                          : 'border-border/70 bg-muted/25 hover:bg-accent/40',
                      )}
                    >
                      <span
                        className={cn(
                          'absolute inset-y-0 left-0 w-1',
                          tactic.alertHits > 0
                            ? 'bg-severity-high'
                            : active
                              ? 'bg-primary'
                              : 'bg-border',
                        )}
                      />
                      <div className="flex items-center justify-between gap-1 pl-1">
                        <span className="font-mono text-[10px] font-semibold text-muted-foreground">
                          {tactic.id}
                        </span>
                        <span
                          className={cn(
                            'h-1.5 w-1.5 rounded-full',
                            tactic.alertHits > 0
                              ? 'bg-severity-high'
                              : active
                                ? 'bg-primary'
                                : 'bg-muted-foreground/40',
                          )}
                          title={active ? 'Active telemetry detected' : 'No recent hits'}
                        />
                      </div>
                      <div className="mt-2 pl-1">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground group-hover:text-primary">
                          <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-primary" />
                          <span className="truncate">{tactic.name}</span>
                        </div>
                        <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                          {tactic.shortLabel}
                        </p>
                      </div>
                      <div className="mt-2 flex items-baseline justify-between pl-1 font-mono text-[10px] tabular-nums">
                        <span className="text-sm font-bold text-foreground">
                          {tactic.eventHits.toLocaleString()}
                        </span>
                        <span
                          className={cn(
                            tactic.alertHits > 0
                              ? 'font-semibold text-severity-high'
                              : 'text-muted-foreground',
                          )}
                        >
                          {tactic.alertHits} alert{tactic.alertHits === 1 ? '' : 's'}
                        </span>
                      </div>
                    </Link>
                  );
                })}
          </div>
        </section>

        {/* Col 9–12: 2x2 High-Velocity Telemetry Bento Tiles */}
        <section className="grid grid-cols-2 gap-3 lg:col-span-4">
          {velocityTiles.map(({ label, value, ratio, sub, icon: Icon, bar, tone }) => (
            <div
              key={label}
              className="surface-tactical flex flex-col justify-between rounded-lg p-4 transition-colors hover:border-border/90"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {label}
                </p>
                <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-md border', tone)}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>

              <div className="mt-3">
                {isLoading ? (
                  <Skeleton className="h-9 w-20" />
                ) : (
                  <p className="font-display text-3xl font-bold leading-none tracking-tight tabular-nums text-foreground">
                    {value != null ? value.toLocaleString() : '—'}
                  </p>
                )}
                <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn('h-full rounded-full transition-all duration-200', bar)}
                    style={{ width: `${ratio}%` }}
                  />
                </div>
                <p className="mt-1.5 truncate font-mono text-[10px] tabular-nums text-muted-foreground">
                  {isLoading ? 'Loading…' : sub}
                </p>
              </div>
            </div>
          ))}
        </section>
      </div>

      {/* Severity tactical alert strip */}
      <SeverityCards alerts={data?.alerts} loading={isLoading} />

      {isError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-severity-critical/30 bg-severity-critical/5 px-4 py-3 text-sm"
        >
          <span className="flex items-center gap-2 text-severity-critical">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Failed to load overview telemetry.
          </span>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      )}

      {/* Middle Analytics Deck */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="surface-tactical rounded-lg lg:col-span-8">
          <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-border/60 pb-3">
            <div>
              <CardTitle className="font-display text-sm font-bold text-foreground">
                24h Telemetry Stream
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Hourly ingestion volume segmented by connected source
              </p>
            </div>
            {data && !isLoading && (
              <span className="rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                {data.logSources.series.length} source{data.logSources.series.length === 1 ? '' : 's'}
              </span>
            )}
          </CardHeader>
          <CardContent className="pt-4">
            {isError ? (
              <EmptyState text="Volume telemetry unavailable" />
            ) : isLoading || !data ? (
              <Skeleton className="h-[240px] w-full" />
            ) : data.logSources.series.length === 0 ? (
              <EmptyState text="No events ingested in the last 24 hours" />
            ) : (
              <LogSourcesArea hours={data.logSources.hours} series={data.logSources.series} />
            )}
          </CardContent>
        </div>

        <div className="surface-tactical rounded-lg lg:col-span-4">
          <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-border/60 pb-3">
            <div>
              <CardTitle className="font-display text-sm font-bold text-foreground">
                Event Classification
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Share across event categories
              </p>
            </div>
            {data && !isLoading && (
              <span className="rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                {data.eventTypes.length} type{data.eventTypes.length === 1 ? '' : 's'}
              </span>
            )}
          </CardHeader>
          <CardContent className="pt-4">
            {isError ? (
              <EmptyState text="Breakdown unavailable" />
            ) : isLoading || !data ? (
              <Skeleton className="h-[240px] w-full" />
            ) : data.eventTypes.length === 0 ? (
              <EmptyState text="No events classified yet" />
            ) : (
              <AlertTypesDonut data={data.eventTypes} />
            )}
          </CardContent>
        </div>
      </div>

      {/* Bottom Operations Deck */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 5-col Hostile Source IP Radar */}
        <div className="surface-tactical flex flex-col rounded-lg lg:col-span-5">
          <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-border/60 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2 font-display text-sm font-bold text-foreground">
                <Radar className="h-4 w-4 text-severity-high" />
                Hostile Source IP Radar
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Highest-volume source addresses — pivot directly into Events
              </p>
            </div>
            <Link
              href="/events"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Stream <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="space-y-2 p-4">
                {[0, 1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-11 w-full" />
                ))}
              </div>
            ) : isError || !data ? (
              <EmptyState text="Source IP activity unavailable" className="py-12" />
            ) : data.topIps.length === 0 ? (
              <EmptyState text="No source IP activity recorded" className="py-12" />
            ) : (
              <div className="divide-y divide-border/70">
                {data.topIps.map((item, i) => {
                  const pct =
                    maxIpCount > 0 ? Math.max(5, Math.round((item.count / maxIpCount) * 100)) : 0;
                  const tag =
                    i === 0
                      ? {
                          label: 'PRIMARY',
                          cls: 'border-severity-critical/30 bg-severity-critical/10 text-severity-critical',
                          bar: 'bg-severity-critical',
                        }
                      : i === 1
                        ? {
                            label: 'ELEVATED',
                            cls: 'border-severity-high/30 bg-severity-high/10 text-severity-high',
                            bar: 'bg-severity-high',
                          }
                        : {
                            label: 'ACTIVE',
                            cls: 'border-border bg-muted text-muted-foreground',
                            bar: 'bg-primary',
                          };
                  return (
                    <Link
                      key={item.ip}
                      href={`/events?q=${encodeURIComponent(item.ip)}`}
                      className="group block px-4 py-3 transition-colors hover:bg-accent/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="w-5 shrink-0 font-mono text-[11px] font-semibold tabular-nums text-muted-foreground">
                            {String(i + 1).padStart(2, '0')}
                          </span>
                          <span
                            className="truncate font-mono text-xs font-semibold text-foreground group-hover:text-primary"
                            title={item.ip}
                          >
                            {item.ip}
                          </span>
                          <span
                            className={cn(
                              'hidden rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider sm:inline-flex',
                              tag.cls,
                            )}
                          >
                            {tag.label}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                            {item.count.toLocaleString()}
                          </span>
                          <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-medium text-primary opacity-80 group-hover:opacity-100">
                            Pivot <ArrowUpRight className="h-3 w-3" />
                          </span>
                        </div>
                      </div>
                      <div className="ml-7 mt-2 h-1.5 w-[calc(100%-1.75rem)] overflow-hidden rounded-full bg-muted">
                        <div
                          className={cn('h-full rounded-full transition-all duration-200', tag.bar)}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </div>

        {/* 7-col Live Detection Triage Stream */}
        <div className="surface-tactical flex flex-col rounded-lg lg:col-span-7">
          <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-border/60 pb-3">
            <div>
              <CardTitle className="font-display text-sm font-bold text-foreground">
                Live Detection Triage Stream
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Latest rule-matched alerts ready for analyst investigation
              </p>
            </div>
            <Link
              href="/alerts"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Workbench <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="p-3">
            {isLoading ? (
              <div className="space-y-2.5">
                {[0, 1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-md" />
                ))}
              </div>
            ) : isError ? (
              <EmptyState text="Failed to load recent alerts" className="py-12" />
            ) : !data || data.recentAlerts.length === 0 ? (
              <EmptyState text="No alerts raised yet" className="py-12" />
            ) : (
              <div className="space-y-2">
                {data.recentAlerts.map((al) => (
                  <Link
                    key={al.id}
                    href={`/alerts/${al.id}`}
                    className="group relative flex flex-col justify-between gap-2 overflow-hidden rounded-md border border-border bg-card py-2.5 pl-4 pr-3 transition-colors hover:border-primary/40 hover:bg-accent/50 sm:flex-row sm:items-center"
                  >
                    <span
                      className={cn(
                        'absolute inset-y-0 left-0 w-1',
                        SEV_STRIPE[al.severity] ?? 'bg-border',
                      )}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <SeverityBadge severity={al.severity} />
                        {al.ruleId && (
                          <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {al.ruleId}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[13px] font-medium text-foreground group-hover:text-primary">
                        {al.title}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end sm:gap-1">
                      <StatusBadge status={al.status} />
                      <div className="flex items-center gap-2 font-mono text-[10px] tabular-nums text-muted-foreground">
                        <span title={new Date(al.createdAt).toLocaleString()}>
                          {relativeTime(al.createdAt)}
                        </span>
                        <span className="font-medium text-primary">Investigate →</span>
                      </div>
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

function EmptyState({ text, className }: { text: string; className?: string }) {
  return (
    <div
      className={cn(
        'flex items-center justify-center text-xs text-muted-foreground',
        className ?? 'h-[240px]',
      )}
    >
      {text}
    </div>
  );
}
