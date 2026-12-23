'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ChevronRight,
  Menu,
  Moon,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import type { Overview, UserSummary } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const ROUTE_LABELS: Record<string, string> = {
  events: 'Event Explorer',
  alerts: 'Alerts',
  incidents: 'Incidents',
  rules: 'Detection Rules',
  ai: 'Sentinel AI',
  applications: 'Applications',
  audit: 'Audit Trail',
  security: 'Security & MFA',
  users: 'Team & Access',
};

function getBreadcrumbs(pathname: string): { label: string; href: string }[] {
  if (pathname === '/') {
    return [{ label: 'Overview', href: '/' }];
  }
  const parts = pathname.split('/').filter(Boolean);
  return parts.map((segment, index) => {
    const href = `/${parts.slice(0, index + 1).join('/')}`;
    const label =
      ROUTE_LABELS[segment] ??
      (segment.length > 14 ? `${segment.slice(0, 8)}…` : segment);
    return { label, href };
  });
}

function getDefconBadge(overview?: Overview) {
  const critical = overview?.alerts.criticalOpen ?? 0;
  const high = overview?.alerts.highOpen ?? 0;
  const incidents = overview?.totals.openIncidents ?? 0;

  if (critical >= 3) {
    return {
      text: 'DEFCON 1 · CRIT',
      dot: 'bg-severity-critical',
      ping: true,
      style: 'border-severity-critical/40 bg-severity-critical/15 text-severity-critical hover:bg-severity-critical/20',
    };
  }
  if (critical >= 1) {
    return {
      text: `DEFCON 2 · ${critical} CRIT`,
      dot: 'bg-severity-critical',
      ping: true,
      style: 'border-severity-critical/35 bg-severity-critical/15 text-severity-critical hover:bg-severity-critical/20',
    };
  }
  if (high >= 3 || incidents >= 2) {
    return {
      text: 'DEFCON 3 · ELEVATED',
      dot: 'bg-severity-high',
      ping: false,
      style: 'border-severity-high/35 bg-severity-high/15 text-severity-high hover:bg-severity-high/20',
    };
  }
  if (high >= 1 || incidents >= 1) {
    return {
      text: 'DEFCON 4 · GUARDED',
      dot: 'bg-severity-medium',
      ping: false,
      style: 'border-severity-medium/35 bg-severity-medium/15 text-severity-medium hover:bg-severity-medium/20',
    };
  }
  return {
    text: 'DEFCON 5 · NOMINAL',
    dot: 'bg-success',
    ping: false,
    style: 'border-success/35 bg-success/10 text-success hover:bg-success/15',
  };
}

function formatTickerCount(value?: number): string {
  if (typeof value !== 'number') return '—';
  if (value >= 100_000) return `${(value / 1_000).toFixed(0)}k`;
  if (value >= 10_000) return `${(value / 1_000).toFixed(1)}k`;
  return value.toLocaleString();
}

export function Topbar({
  onOpenMobileNav,
  onOpenCommand,
}: {
  onOpenMobileNav: () => void;
  onOpenCommand: () => void;
}) {
  const pathname = usePathname();
  const { theme, toggleTheme, refreshMs, setRefreshMs } = useTheme();

  const { data: overview } = useQuery({
    queryKey: ['overview'],
    queryFn: () => api<Overview>('/overview'),
  });

  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => api<UserSummary>('/auth/me'),
  });

  const crumbs = getBreadcrumbs(pathname);
  const criticalOpen = overview?.alerts.criticalOpen ?? 0;
  const openAlerts =
    criticalOpen +
    (overview?.alerts.highOpen ?? 0) +
    (overview?.alerts.mediumOpen ?? 0);
  const openIncidents = overview?.totals.openIncidents ?? 0;
  const events24h = overview?.totals.events24h;
  const defcon = getDefconBadge(overview);
  const mfaEnabled = me?.mfaEnabled === true;

  return (
    <header className="dark sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-shell-border bg-shell/95 px-4 text-shell-foreground backdrop-blur-sm sm:px-6">
      {/* Left: Mobile drawer trigger + live dot + breadcrumb */}
      <div className="flex min-w-0 items-center gap-2.5">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onOpenMobileNav}
          aria-label="Open navigation"
          className="h-8 w-8 text-shell-muted hover:bg-shell-card hover:text-shell-foreground md:hidden"
        >
          <Menu className="h-4 w-4" aria-hidden />
        </Button>

        <span
          className="hidden h-2 w-2 shrink-0 rounded-full sm:inline-block"
          aria-hidden
        >
          <span className={cn('block h-2 w-2 rounded-full', defcon.dot)} />
        </span>

        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 items-center gap-1.5 text-sm"
        >
          <Link
            href="/"
            className="hidden font-mono text-xs uppercase tracking-wider text-shell-muted transition-colors hover:text-shell-foreground sm:inline"
          >
            Console
          </Link>
          {crumbs.map((crumb, idx) => {
            const isLast = idx === crumbs.length - 1;
            return (
              <span key={crumb.href} className="flex min-w-0 items-center gap-1.5">
                <ChevronRight
                  className={cn(
                    'h-3.5 w-3.5 shrink-0 text-shell-muted/60',
                    idx === 0 && 'hidden sm:inline',
                  )}
                  aria-hidden
                />
                {isLast ? (
                  <span className="truncate font-display text-sm font-semibold tracking-tight text-shell-foreground">
                    {crumb.label}
                  </span>
                ) : (
                  <Link
                    href={crumb.href}
                    className="truncate text-xs font-medium text-shell-muted transition-colors hover:text-shell-foreground"
                  >
                    {crumb.label}
                  </Link>
                )}
              </span>
            );
          })}
        </nav>
      </div>

      {/* Right: Search, Telemetry Ticker, DEFCON pill, Refresh, MFA, Theme */}
      <div className="flex shrink-0 items-center gap-2">
        {/* Live Telemetry Ticker Chips */}
        <div
          className="hidden items-center gap-1.5 xl:flex"
          aria-label="Live telemetry counters"
        >
          <Link
            href="/events"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-shell-border bg-shell-card px-2 font-mono text-2xs transition-colors hover:border-primary/40"
          >
            <Activity className="h-3 w-3 text-primary" aria-hidden />
            <span className="uppercase tracking-wider text-shell-muted">24H</span>
            <span className="font-semibold tabular-nums text-shell-foreground">
              {formatTickerCount(events24h)}
            </span>
          </Link>
          <Link
            href="/alerts"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-shell-border bg-shell-card px-2 font-mono text-2xs transition-colors hover:border-primary/40"
          >
            <span className="uppercase tracking-wider text-shell-muted">ALERTS</span>
            <span
              className={cn(
                'font-semibold tabular-nums',
                criticalOpen > 0 ? 'text-severity-critical' : 'text-shell-foreground',
              )}
            >
              {overview ? openAlerts.toLocaleString() : '—'}
            </span>
          </Link>
          <Link
            href="/incidents"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-shell-border bg-shell-card px-2 font-mono text-2xs transition-colors hover:border-primary/40"
          >
            <span className="uppercase tracking-wider text-shell-muted">INC</span>
            <span className="font-semibold tabular-nums text-shell-foreground">
              {overview ? openIncidents.toLocaleString() : '—'}
            </span>
          </Link>
        </div>

        {/* Command Palette Trigger */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onOpenCommand}
          className="h-8 gap-2 border-shell-border bg-shell-card px-2.5 text-xs font-normal text-shell-muted hover:border-primary/40 hover:bg-shell-card hover:text-shell-foreground"
          aria-label="Open command palette"
        >
          <Search className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="hidden 2xl:inline">Command search…</span>
          <kbd className="hidden rounded border border-shell-border bg-shell px-1.5 py-0.5 font-mono text-2xs font-medium text-shell-muted sm:inline-block">
            Ctrl K
          </kbd>
        </Button>

        {/* DEFCON Posture Pill */}
        <Link
          href="/alerts"
          className={cn(
            'hidden h-8 items-center gap-1.5 rounded-md border px-2.5 font-mono text-2xs font-semibold uppercase tracking-wider transition-colors lg:inline-flex',
            defcon.style,
          )}
          title="Current workspace threat posture"
        >
          <span className="relative flex h-2 w-2">
            {defcon.ping && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-severity-critical opacity-75" />
            )}
            <span className={cn('relative inline-flex h-2 w-2 rounded-full', defcon.dot)} />
          </span>
          {defcon.text}
        </Link>

        {/* Auto-Refresh Selector */}
        <div className="hidden sm:block">
          <Select
            value={String(refreshMs)}
            onValueChange={(value) => setRefreshMs(Number(value))}
          >
            <SelectTrigger
              aria-label="Auto-refresh interval"
              className="h-8 w-[104px] border-shell-border bg-shell-card font-mono text-xs text-shell-foreground"
            >
              <SelectValue placeholder="Manual" />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectItem value="0">Manual</SelectItem>
              <SelectItem value="10000">10s live</SelectItem>
              <SelectItem value="30000">30s live</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* MFA Status Pill */}
        <Button
          asChild
          variant="outline"
          size="sm"
          className={cn(
            'hidden h-8 gap-1.5 px-2.5 font-mono text-2xs font-semibold uppercase tracking-wider sm:inline-flex',
            mfaEnabled
              ? 'border-success/35 bg-success/10 text-success hover:bg-success/15 hover:text-success'
              : 'border-severity-medium/35 bg-severity-medium/10 text-severity-medium hover:bg-severity-medium/15 hover:text-severity-medium',
          )}
        >
          <Link href="/security" title="Security & MFA settings">
            {mfaEnabled ? (
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />
            )}
            <span className="hidden 2xl:inline">
              {mfaEnabled ? 'MFA On' : 'Enable MFA'}
            </span>
          </Link>
        </Button>

        {/* Theme Toggle */}
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={toggleTheme}
          aria-label={
            theme === 'dark' ? 'Switch to light workspace' : 'Switch to dark workspace'
          }
          title={
            theme === 'dark' ? 'Switch to light workspace' : 'Switch to dark workspace'
          }
          className="h-8 w-8 border-shell-border bg-shell-card text-shell-muted hover:border-primary/40 hover:bg-shell-card hover:text-shell-foreground"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" aria-hidden />
          ) : (
            <Moon className="h-4 w-4" aria-hidden />
          )}
        </Button>
      </div>
    </header>
  );
}
