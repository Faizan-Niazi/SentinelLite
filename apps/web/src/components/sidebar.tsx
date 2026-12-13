'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard,
  AppWindow,
  ShieldAlert,
  Siren,
  ScrollText,
  SlidersHorizontal,
  History,
  LogOut,
} from 'lucide-react';
import { api, logout } from '@/lib/api';
import type { Overview, UserSummary } from '@/lib/types';
import { cn } from '@/lib/utils';

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: 'alerts' | 'incidents';
};

const NAV: NavItem[] = [
  { href: '/',             label: 'Overview',     icon: LayoutDashboard },
  { href: '/events',       label: 'Events',        icon: ScrollText },
  { href: '/alerts',       label: 'Alerts',        icon: ShieldAlert,       badge: 'alerts' },
  { href: '/incidents',    label: 'Incidents',     icon: Siren,             badge: 'incidents' },
  { href: '/rules',        label: 'Rules',         icon: SlidersHorizontal },
  { href: '/applications', label: 'Applications',  icon: AppWindow },
  { href: '/audit',        label: 'Audit',         icon: History },
];

export function Sidebar({
  className,
  onNavigate,
}: {
  className?: string;
  onNavigate?: () => void;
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

  const openAlerts =
    (overview?.alerts.criticalOpen ?? 0) +
    (overview?.alerts.highOpen ?? 0) +
    (overview?.alerts.mediumOpen ?? 0);
  const hasCritical = (overview?.alerts.criticalOpen ?? 0) > 0;
  const openIncidents = overview?.totals.openIncidents ?? 0;

  return (
    <aside
      className={cn(
        'flex w-56 shrink-0 flex-col border-r border-border bg-card',
        className,
      )}
    >
      {/* Logo */}
      <div className="flex h-12 items-center gap-2.5 border-b border-border px-4">
        <div className="flex h-6 w-6 items-center justify-center rounded bg-primary">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
            <path d="M6 1L11 4v4L6 11 1 8V4L6 1z" stroke="white" strokeWidth="1.25" strokeLinejoin="round"/>
          </svg>
        </div>
        <span className="font-mono text-[13px] font-semibold tracking-tight text-foreground">
          SentinelLite
        </span>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="Main navigation">
        <ul className="space-y-0.5" role="list">
          {NAV.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);
            const Icon = item.icon;

            const badgeCount =
              item.badge === 'alerts' ? openAlerts :
              item.badge === 'incidents' ? openIncidents : 0;
            const badgeRed = item.badge === 'alerts' && hasCritical;

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    'group flex h-8 items-center gap-2.5 rounded px-2.5 text-[13px] transition-colors',
                    active
                      ? 'bg-primary/10 font-medium text-primary'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}
                  aria-current={active ? 'page' : undefined}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={active ? 2 : 1.75} />
                  <span className="flex-1 leading-none">{item.label}</span>
                  {badgeCount > 0 && (
                    <span
                      className={cn(
                        'font-mono text-[10px] font-semibold tabular-nums leading-none',
                        badgeRed ? 'text-severity-critical' : 'text-muted-foreground',
                      )}
                    >
                      {badgeCount}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* User */}
      <div className="border-t border-border p-2">
        <div className="mb-0.5 flex items-center gap-2 rounded px-2.5 py-1.5">
          <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-primary/10 font-mono text-[9px] font-semibold text-primary">
            {(me?.email?.slice(0, 2) ?? '??').toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12px] font-medium text-foreground leading-tight">
              {me?.email ?? '—'}
            </div>
            <div className="font-mono text-[10px] text-muted-foreground leading-tight">
              {me?.role ?? ''}
            </div>
          </div>
        </div>
        <button
          onClick={() => logout()}
          className="flex h-8 w-full items-center gap-2.5 rounded px-2.5 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          Sign out
        </button>
      </div>
    </aside>
  );
}
