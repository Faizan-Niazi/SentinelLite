'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  AppWindow,
  History,
  LayoutDashboard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Siren,
  SlidersHorizontal,
  Sparkles,
  Users,
} from 'lucide-react';
import { api, logout } from '@/lib/api';
import type { Overview, UserSummary } from '@/lib/types';
import { cn } from '@/lib/utils';
import { MfaBadge, RoleBadge } from '@/components/badges';
import { Button } from '@/components/ui/button';

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: 'alerts' | 'incidents';
  adminOnly?: boolean;
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'TELEMETRY',
    items: [
      { href: '/', label: 'Overview', icon: LayoutDashboard },
      { href: '/events', label: 'Event Explorer', icon: ScrollText },
    ],
  },
  {
    label: 'RESPONSE',
    items: [
      { href: '/alerts', label: 'Alerts', icon: ShieldAlert, badge: 'alerts' },
      { href: '/incidents', label: 'Incidents', icon: Siren, badge: 'incidents' },
    ],
  },
  {
    label: 'DETECTION',
    items: [
      { href: '/rules', label: 'Detection Rules', icon: SlidersHorizontal },
      { href: '/ai', label: 'Sentinel AI', icon: Sparkles },
      { href: '/applications', label: 'Applications', icon: AppWindow },
    ],
  },
  {
    label: 'GOVERNANCE & IAM',
    items: [
      { href: '/audit', label: 'Audit Trail', icon: History },
      { href: '/security', label: 'Security & MFA', icon: ShieldCheck },
      { href: '/users', label: 'Team & Access', icon: Users, adminOnly: true },
    ],
  },
];

interface DefconState {
  level: 1 | 2 | 3 | 4 | 5;
  label: string;
  filled: number;
  segmentClass: string;
  textClass: string;
  badgeClass: string;
  dotClass: string;
}

function computeDefcon(overview?: Overview): DefconState {
  const critical = overview?.alerts.criticalOpen ?? 0;
  const high = overview?.alerts.highOpen ?? 0;
  const incidents = overview?.totals.openIncidents ?? 0;

  if (critical >= 3) {
    return {
      level: 1,
      label: 'CRITICAL',
      filled: 5,
      segmentClass: 'bg-severity-critical',
      textClass: 'text-severity-critical',
      badgeClass: 'border-severity-critical/40 bg-severity-critical/15 text-severity-critical',
      dotClass: 'bg-severity-critical',
    };
  }
  if (critical >= 1) {
    return {
      level: 2,
      label: 'SEVERE',
      filled: 4,
      segmentClass: 'bg-severity-critical',
      textClass: 'text-severity-critical',
      badgeClass: 'border-severity-critical/35 bg-severity-critical/10 text-severity-critical',
      dotClass: 'bg-severity-critical',
    };
  }
  if (high >= 3 || incidents >= 2) {
    return {
      level: 3,
      label: 'ELEVATED',
      filled: 3,
      segmentClass: 'bg-severity-high',
      textClass: 'text-severity-high',
      badgeClass: 'border-severity-high/35 bg-severity-high/15 text-severity-high',
      dotClass: 'bg-severity-high',
    };
  }
  if (high >= 1 || incidents >= 1) {
    return {
      level: 4,
      label: 'GUARDED',
      filled: 2,
      segmentClass: 'bg-severity-medium',
      textClass: 'text-severity-medium',
      badgeClass: 'border-severity-medium/35 bg-severity-medium/15 text-severity-medium',
      dotClass: 'bg-severity-medium',
    };
  }
  return {
    level: 5,
    label: 'NOMINAL',
    filled: 1,
    segmentClass: 'bg-success',
    textClass: 'text-success',
    badgeClass: 'border-success/35 bg-success/15 text-success',
    dotClass: 'bg-success',
  };
}

export function Sidebar({
  className,
  onNavigate,
  collapsed = false,
  onToggleCollapse,
}: {
  className?: string;
  onNavigate?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}) {
  const pathname = usePathname();

  const { data: overview } = useQuery({
    queryKey: ['overview'],
    queryFn: () => api<Overview>('/overview'),
  });

  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => api<UserSummary>('/auth/me'),
  });

  const criticalOpen = overview?.alerts.criticalOpen ?? 0;
  const highOpen = overview?.alerts.highOpen ?? 0;
  const openAlerts =
    criticalOpen + highOpen + (overview?.alerts.mediumOpen ?? 0);
  const openIncidents = overview?.totals.openIncidents ?? 0;
  const isAdmin = me?.role === 'ADMIN';
  const defcon = computeDefcon(overview);

  return (
    <aside
      className={cn(
        'dark flex shrink-0 flex-col border-r border-shell-border bg-shell text-shell-foreground transition-[width] duration-200',
        collapsed ? 'w-16' : 'w-64',
        className,
      )}
    >
      {/* Brand Header */}
      <div
        className={cn(
          'flex h-14 shrink-0 items-center border-b border-shell-border',
          collapsed ? 'justify-center px-2' : 'gap-2.5 px-3.5',
        )}
      >
        <Link
          href="/"
          onClick={onNavigate}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-primary/40 bg-primary/15 text-primary transition-colors hover:bg-primary/25"
          title="SentinelLite Command Cockpit"
          aria-label="SentinelLite Home"
        >
          <Shield className="h-4 w-4" strokeWidth={2.2} aria-hidden />
        </Link>

        {!collapsed && (
          <>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate font-display text-sm font-bold tracking-tight text-shell-foreground">
                  SentinelLite
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded border border-success/35 bg-success/10 px-1.5 py-0.5 font-mono text-2xs font-semibold uppercase leading-none tracking-wider text-success">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-success" />
                  </span>
                  LIVE
                </span>
              </div>
              <div className="font-mono text-2xs uppercase tracking-widest text-shell-muted">
                SOC Cockpit
              </div>
            </div>

            {onToggleCollapse && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onToggleCollapse}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className="h-7 w-7 shrink-0 text-shell-muted hover:bg-shell-card hover:text-shell-foreground"
              >
                <PanelLeftClose className="h-4 w-4" aria-hidden />
              </Button>
            )}
          </>
        )}
      </div>

      {/* Expand rail button when collapsed */}
      {collapsed && onToggleCollapse && (
        <div className="flex justify-center border-b border-shell-border py-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onToggleCollapse}
            title="Expand sidebar"
            aria-label="Expand sidebar"
            className="h-8 w-8 text-shell-muted hover:bg-shell-card hover:text-shell-foreground"
          >
            <PanelLeftOpen className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      )}

      {/* Workspace Threat DEFCON Meter Widget */}
      {collapsed ? (
        <div className="flex justify-center border-b border-shell-border py-2.5">
          <Link
            href="/alerts"
            onClick={onNavigate}
            title={`DEFCON ${defcon.level} · ${defcon.label} (${criticalOpen} crit, ${highOpen} high, ${openIncidents} inc)`}
            aria-label={`Threat posture DEFCON ${defcon.level} ${defcon.label}`}
            className={cn(
              'flex h-8 w-8 items-center justify-center rounded-md border font-mono text-xs font-bold tabular-nums transition-colors',
              defcon.badgeClass,
            )}
          >
            {defcon.level}
          </Link>
        </div>
      ) : (
        <div className="border-b border-shell-border px-3 py-3">
          <Link
            href="/alerts"
            onClick={onNavigate}
            className="block rounded-md border border-shell-border bg-shell-card p-2.5 transition-colors hover:border-primary/40"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-2xs font-semibold uppercase tracking-widest text-shell-muted">
                Threat Level
              </span>
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-2xs font-bold uppercase leading-none tracking-wider',
                  defcon.badgeClass,
                )}
              >
                <span className={cn('h-1.5 w-1.5 rounded-full', defcon.dotClass)} />
                D{defcon.level}
              </span>
            </div>

            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className={cn('font-display text-xs font-bold tracking-wider', defcon.textClass)}>
                DEFCON {defcon.level} · {defcon.label}
              </span>
            </div>

            <div className="mt-2 grid grid-cols-5 gap-1" aria-hidden>
              {[1, 2, 3, 4, 5].map((seg) => (
                <span
                  key={seg}
                  className={cn(
                    'h-1.5 rounded-sm transition-colors duration-200',
                    seg <= defcon.filled ? defcon.segmentClass : 'bg-shell-border/70',
                  )}
                />
              ))}
            </div>

            <div className="mt-2 flex items-center justify-between font-mono text-2xs tabular-nums text-shell-muted">
              <span>{criticalOpen} crit</span>
              <span>{highOpen} high</span>
              <span>{openIncidents} inc</span>
            </div>
          </Link>
        </div>
      )}

      {/* Grouped Navigation */}
      <nav
        className={cn(
          'flex-1 overflow-y-auto py-3',
          collapsed ? 'space-y-3 px-2' : 'space-y-4 px-2.5',
        )}
        aria-label="Main navigation"
      >
        {NAV_GROUPS.map((group, groupIdx) => {
          const visibleItems = group.items.filter(
            (item) => !item.adminOnly || isAdmin,
          );
          if (visibleItems.length === 0) return null;

          return (
            <div
              key={group.label}
              className={cn(
                collapsed && groupIdx > 0 && 'border-t border-shell-border pt-3',
              )}
            >
              {!collapsed && (
                <div className="mb-1.5 px-2.5 font-mono text-2xs font-semibold uppercase tracking-widest text-shell-muted">
                  {group.label}
                </div>
              )}
              <ul className="space-y-0.5" role="list">
                {visibleItems.map((item) => {
                  const active =
                    item.href === '/'
                      ? pathname === '/'
                      : pathname.startsWith(item.href);
                  const Icon = item.icon;

                  const badgeCount =
                    item.badge === 'alerts'
                      ? criticalOpen > 0
                        ? criticalOpen
                        : openAlerts
                      : item.badge === 'incidents'
                        ? openIncidents
                        : 0;
                  const isCriticalBadge =
                    item.badge === 'alerts' && criticalOpen > 0;

                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        title={
                          collapsed
                            ? badgeCount > 0
                              ? `${item.label} (${badgeCount})`
                              : item.label
                            : undefined
                        }
                        aria-label={collapsed ? item.label : undefined}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'group relative flex h-9 items-center rounded-md text-xs transition-colors duration-150',
                          collapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5',
                          active
                            ? 'bg-primary/15 font-semibold text-primary'
                            : 'font-medium text-shell-muted hover:bg-shell-card hover:text-shell-foreground',
                        )}
                      >
                        {active && (
                          <span
                            className="absolute inset-y-1.5 left-0 w-0.5 rounded-r bg-primary"
                            aria-hidden
                          />
                        )}
                        <Icon
                          className="h-4 w-4 shrink-0"
                          strokeWidth={active ? 2.2 : 1.75}
                          aria-hidden
                        />
                        {!collapsed && (
                          <span className="flex-1 truncate leading-none">
                            {item.label}
                          </span>
                        )}
                        {!collapsed && badgeCount > 0 && (
                          <span
                            className={cn(
                              'inline-flex h-5 min-w-5 items-center justify-center rounded border px-1.5 font-mono text-2xs font-semibold tabular-nums leading-none',
                              isCriticalBadge
                                ? 'border-severity-critical/40 bg-severity-critical/15 text-severity-critical'
                                : 'border-shell-border bg-shell-card text-shell-muted',
                            )}
                            title={
                              isCriticalBadge
                                ? `${criticalOpen} open critical alert${criticalOpen === 1 ? '' : 's'}`
                                : `${badgeCount} open`
                            }
                          >
                            {badgeCount}
                          </span>
                        )}
                        {collapsed && badgeCount > 0 && (
                          <span
                            className={cn(
                              'absolute right-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-shell',
                              isCriticalBadge ? 'bg-severity-critical' : 'bg-primary',
                            )}
                            aria-hidden
                          />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Dark Operator Vault Footer */}
      <div className="shrink-0 border-t border-shell-border p-2.5">
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <Link
              href="/security"
              onClick={onNavigate}
              title={me?.email ? `${me.email} (${me.role})` : 'Security & MFA'}
              aria-label="Operator profile and security settings"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-primary/30 bg-primary/15 font-mono text-xs font-bold text-primary transition-colors hover:bg-primary/25"
            >
              {(me?.email?.slice(0, 2) ?? '??').toUpperCase()}
            </Link>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => void logout()}
              title="Sign out"
              aria-label="Sign out"
              className="h-8 w-8 text-shell-muted hover:bg-shell-card hover:text-destructive"
            >
              <LogOut className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        ) : (
          <div className="rounded-md border border-shell-border bg-shell-card p-2.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-mono text-2xs font-semibold uppercase tracking-widest text-shell-muted">
                Operator Vault
              </span>
              <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden />
            </div>

            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-primary/30 bg-primary/15 font-mono text-xs font-bold text-primary">
                {(me?.email?.slice(0, 2) ?? '??').toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div
                  className="truncate text-xs font-semibold text-shell-foreground"
                  title={me?.email ?? undefined}
                >
                  {me?.email ?? '—'}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {me?.role && <RoleBadge role={me.role} />}
                  {typeof me?.mfaEnabled === 'boolean' && (
                    <MfaBadge enabled={me.mfaEnabled} />
                  )}
                </div>
              </div>
            </div>

            <div className="mt-2.5 flex items-center gap-1 border-t border-shell-border pt-2">
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="h-7 flex-1 justify-start px-2 text-xs text-shell-muted hover:bg-shell hover:text-shell-foreground"
              >
                <Link href="/security" onClick={onNavigate}>
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                  Security
                </Link>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void logout()}
                className="h-7 flex-1 justify-start px-2 text-xs text-shell-muted hover:bg-shell hover:text-destructive"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden />
                Sign out
              </Button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
