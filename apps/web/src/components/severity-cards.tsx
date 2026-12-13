'use client';

import { Skeleton } from '@/components/ui/skeleton';
import type { Overview } from '@/lib/types';

interface Props {
  alerts?: Overview['alerts'];
  loading: boolean;
}

const TILES = [
  {
    key: 'total' as const,
    label: 'Total Alerts',
    sub: (a: Overview['alerts']) => `all severities`,
    bar: 'bg-primary',
    text: 'text-foreground',
  },
  {
    key: 'critical' as const,
    label: 'Critical',
    sub: (a: Overview['alerts']) => `${a.criticalOpen} open`,
    bar: 'bg-severity-critical',
    text: 'text-severity-critical',
  },
  {
    key: 'high' as const,
    label: 'High',
    sub: (a: Overview['alerts']) => `${a.highOpen} open`,
    bar: 'bg-severity-high',
    text: 'text-severity-high',
  },
  {
    key: 'medium' as const,
    label: 'Medium',
    sub: (a: Overview['alerts']) => `${a.mediumOpen} open`,
    bar: 'bg-severity-medium',
    text: 'text-severity-medium',
  },
];

export function SeverityCards({ alerts, loading }: Props) {
  return (
    <div className="grid grid-cols-2 gap-px border border-border bg-border lg:grid-cols-4">
      {TILES.map(({ key, label, sub, bar, text }) => (
        <div key={key} className="relative bg-card px-5 py-4">
          {/* top color bar */}
          <div className={`absolute inset-x-0 top-0 h-0.5 ${bar}`} />
          <div className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
            {label}
          </div>
          {loading ? (
            <Skeleton className="mt-3 h-7 w-12" />
          ) : (
            <>
              <div className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${text}`}>
                {alerts?.[key] ?? 0}
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                {alerts ? sub(alerts) : '—'}
              </div>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
