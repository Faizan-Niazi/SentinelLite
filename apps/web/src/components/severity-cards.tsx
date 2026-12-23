'use client';

import { Skeleton } from '@/components/ui/skeleton';
import type { Overview } from '@/lib/types';
import { cn } from '@/lib/utils';

interface Props {
  alerts?: Overview['alerts'];
  loading: boolean;
}

interface TileConfig {
  key: 'total' | 'critical' | 'high' | 'medium';
  code: string;
  label: string;
  accentBar: string;
  segmentActive: string;
  valueColor: string;
  badgeStyle: string;
  getOpen: (a: Overview['alerts']) => number;
  getDenominator: (a: Overview['alerts']) => number;
  subLabel: (open: number, total: number) => string;
}

const SEGMENTS = 10;

const TILES: TileConfig[] = [
  {
    key: 'total',
    code: 'ALT-ALL',
    label: 'Total Alerts',
    accentBar: 'bg-primary',
    segmentActive: 'bg-primary',
    valueColor: 'text-foreground',
    badgeStyle: 'border-primary/25 bg-primary/10 text-primary',
    getOpen: (a) => a.criticalOpen + a.highOpen + a.mediumOpen,
    getDenominator: (a) => a.total,
    subLabel: (open, total) => `${open} open of ${total}`,
  },
  {
    key: 'critical',
    code: 'SEV-01',
    label: 'Critical',
    accentBar: 'bg-severity-critical',
    segmentActive: 'bg-severity-critical',
    valueColor: 'text-severity-critical',
    badgeStyle: 'border-severity-critical/30 bg-severity-critical/10 text-severity-critical',
    getOpen: (a) => a.criticalOpen,
    getDenominator: (a) => a.critical,
    subLabel: (open, total) => `${open} / ${total} open`,
  },
  {
    key: 'high',
    code: 'SEV-02',
    label: 'High',
    accentBar: 'bg-severity-high',
    segmentActive: 'bg-severity-high',
    valueColor: 'text-severity-high',
    badgeStyle: 'border-severity-high/30 bg-severity-high/10 text-severity-high',
    getOpen: (a) => a.highOpen,
    getDenominator: (a) => a.high,
    subLabel: (open, total) => `${open} / ${total} open`,
  },
  {
    key: 'medium',
    code: 'SEV-03',
    label: 'Medium',
    accentBar: 'bg-severity-medium',
    segmentActive: 'bg-severity-medium',
    valueColor: 'text-severity-medium',
    badgeStyle: 'border-severity-medium/30 bg-severity-medium/10 text-severity-medium',
    getOpen: (a) => a.mediumOpen,
    getDenominator: (a) => a.medium,
    subLabel: (open, total) => `${open} / ${total} open`,
  },
];

export function SeverityCards({ alerts, loading }: Props) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {TILES.map(
        ({
          key,
          code,
          label,
          accentBar,
          segmentActive,
          valueColor,
          badgeStyle,
          getOpen,
          getDenominator,
          subLabel,
        }) => {
          const total = alerts?.[key] ?? 0;
          const open = alerts ? getOpen(alerts) : 0;
          const denom = alerts ? getDenominator(alerts) : 0;
          const pct = denom > 0 ? Math.min(100, Math.round((open / denom) * 100)) : 0;
          const activeSegments = pct === 0 ? 0 : Math.max(1, Math.round((pct / 100) * SEGMENTS));

          return (
            <div
              key={key}
              className="surface-tactical relative overflow-hidden rounded-md px-5 py-4 transition-colors duration-200 hover:border-primary/40"
            >
              <div className={cn('absolute inset-x-0 top-0 h-0.5', accentBar)} />
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="font-mono text-2xs font-semibold uppercase tracking-widest text-muted-foreground">
                    {label}
                  </span>
                  <span className="hidden font-mono text-2xs text-muted-foreground/60 sm:inline">
                    {code}
                  </span>
                </div>
                {!loading && (
                  <span
                    className={cn(
                      'shrink-0 rounded border px-1.5 py-0.5 font-mono text-2xs font-semibold tabular-nums leading-none',
                      badgeStyle,
                    )}
                  >
                    {pct}% open
                  </span>
                )}
              </div>

              {loading ? (
                <div className="mt-3 space-y-2.5">
                  <Skeleton className="h-8 w-20" />
                  <Skeleton className="h-2 w-full rounded-sm" />
                  <Skeleton className="h-3 w-28" />
                </div>
              ) : (
                <>
                  <div
                    className={cn(
                      'mt-2.5 font-display text-4xl font-bold tabular-nums leading-none tracking-tight',
                      valueColor,
                    )}
                  >
                    {total.toLocaleString()}
                  </div>

                  {/* Tactical 10-segment open ratio bar */}
                  <div className="mt-3.5 grid grid-cols-10 gap-1" aria-hidden>
                    {Array.from({ length: SEGMENTS }).map((_, i) => (
                      <span
                        key={i}
                        className={cn(
                          'h-1.5 rounded-sm transition-colors duration-200',
                          i < activeSegments ? segmentActive : 'bg-muted',
                        )}
                      />
                    ))}
                  </div>

                  <div className="mt-2 flex items-center justify-between font-mono text-2xs tabular-nums text-muted-foreground">
                    <span>{alerts ? subLabel(open, denom) : '—'}</span>
                    <span className="uppercase tracking-wider">Active</span>
                  </div>
                </>
              )}
            </div>
          );
        },
      )}
    </div>
  );
}
