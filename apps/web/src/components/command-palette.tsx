'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  AppWindow,
  CornerDownLeft,
  History,
  LayoutDashboard,
  Moon,
  RefreshCw,
  ScrollText,
  Search,
  ShieldAlert,
  ShieldCheck,
  Siren,
  SlidersHorizontal,
  Sun,
  Users,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import type { Overview, UserSummary } from '@/lib/types';
import { cn } from '@/lib/utils';
import { SeverityBadge } from '@/components/badges';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

interface PaletteItem {
  id: string;
  section: string;
  label: string;
  hint?: string;
  keywords: string;
  icon: typeof LayoutDashboard;
  badge?: React.ReactNode;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const { theme, toggleTheme, refreshMs, setRefreshMs } = useTheme();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const { data: overview } = useQuery({
    queryKey: ['overview'],
    queryFn: () => api<Overview>('/overview'),
  });

  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => api<UserSummary>('/auth/me'),
  });

  const isAdmin = me?.role === 'ADMIN';

  const items = useMemo<PaletteItem[]>(() => {
    const closeAnd = (fn: () => void) => () => {
      onOpenChange(false);
      fn();
    };

    const navItems: PaletteItem[] = [
      {
        id: 'nav-overview',
        section: 'Navigation',
        label: 'Overview',
        hint: '/',
        keywords: 'home dashboard telemetry soc metrics',
        icon: LayoutDashboard,
        onSelect: closeAnd(() => router.push('/')),
      },
      {
        id: 'nav-events',
        section: 'Navigation',
        label: 'Event Explorer',
        hint: '/events',
        keywords: 'logs telemetry search siem raw',
        icon: ScrollText,
        onSelect: closeAnd(() => router.push('/events')),
      },
      {
        id: 'nav-alerts',
        section: 'Navigation',
        label: 'Alerts',
        hint: '/alerts',
        keywords: 'triage severity detections critical',
        icon: ShieldAlert,
        onSelect: closeAnd(() => router.push('/alerts')),
      },
      {
        id: 'nav-incidents',
        section: 'Navigation',
        label: 'Incidents',
        hint: '/incidents',
        keywords: 'response cases investigation',
        icon: Siren,
        onSelect: closeAnd(() => router.push('/incidents')),
      },
      {
        id: 'nav-rules',
        section: 'Navigation',
        label: 'Detection Rules',
        hint: '/rules',
        keywords: 'thresholds signatures rules engine',
        icon: SlidersHorizontal,
        onSelect: closeAnd(() => router.push('/rules')),
      },
      {
        id: 'nav-applications',
        section: 'Navigation',
        label: 'Applications',
        hint: '/applications',
        keywords: 'api keys ingestion sources apps',
        icon: AppWindow,
        onSelect: closeAnd(() => router.push('/applications')),
      },
      {
        id: 'nav-audit',
        section: 'Navigation',
        label: 'Audit Trail',
        hint: '/audit',
        keywords: 'governance compliance log history',
        icon: History,
        onSelect: closeAnd(() => router.push('/audit')),
      },
      {
        id: 'nav-security',
        section: 'Navigation',
        label: 'Security & MFA',
        hint: '/security',
        keywords: 'mfa totp 2fa sessions password backup codes',
        icon: ShieldCheck,
        onSelect: closeAnd(() => router.push('/security')),
      },
    ];

    if (isAdmin) {
      navItems.push({
        id: 'nav-users',
        section: 'Navigation',
        label: 'Team & Access',
        hint: '/users',
        keywords: 'iam admin users roles rbac invite',
        icon: Users,
        onSelect: closeAnd(() => router.push('/users')),
      });
    }

    const actionItems: PaletteItem[] = [
      {
        id: 'act-theme',
        section: 'Quick Actions',
        label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        hint: theme === 'dark' ? 'Light' : 'Dark',
        keywords: 'theme appearance dark light color mode',
        icon: theme === 'dark' ? Sun : Moon,
        onSelect: closeAnd(() => toggleTheme()),
      },
      {
        id: 'act-mfa',
        section: 'Quick Actions',
        label: 'Open Security & MFA Settings',
        hint: '/security',
        keywords: 'two factor authenticator sessions password',
        icon: ShieldCheck,
        onSelect: closeAnd(() => router.push('/security')),
      },
      {
        id: 'act-refresh-toggle',
        section: 'Quick Actions',
        label:
          refreshMs === 0
            ? 'Enable 10s Auto-Refresh'
            : refreshMs === 10_000
              ? 'Switch Auto-Refresh to 30s'
              : 'Set Auto-Refresh to Manual',
        hint: refreshMs === 0 ? 'Manual' : `${refreshMs / 1000}s`,
        keywords: 'polling refresh live interval manual',
        icon: RefreshCw,
        onSelect: closeAnd(() =>
          setRefreshMs(
            refreshMs === 0 ? 10_000 : refreshMs === 10_000 ? 30_000 : 0,
          ),
        ),
      },
    ];

    const alertItems: PaletteItem[] = (overview?.recentAlerts ?? [])
      .slice(0, 6)
      .map((alert) => ({
        id: `alert-${alert.id}`,
        section: 'Recent Alerts',
        label: alert.title,
        hint: alert.status,
        keywords: `alert ${alert.severity} ${alert.status} ${alert.title} ${alert.description ?? ''}`,
        icon: ShieldAlert,
        badge: <SeverityBadge severity={alert.severity} />,
        onSelect: closeAnd(() => router.push(`/alerts/${alert.id}`)),
      }));

    return [...navItems, ...alertItems, ...actionItems];
  }, [isAdmin, onOpenChange, overview?.recentAlerts, refreshMs, router, setRefreshMs, theme, toggleTheme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.section.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q),
    );
  }, [items, query]);

  const sections = useMemo(() => {
    const map = new Map<string, { item: PaletteItem; index: number }[]>();
    filtered.forEach((item, index) => {
      const list = map.get(item.section) ?? [];
      list.push({ item, index });
      map.set(item.section, list);
    });
    return Array.from(map.entries());
  }, [filtered]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (filtered.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      filtered[activeIndex]?.onSelect();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl gap-0 overflow-hidden p-0 sm:p-0">
        <DialogTitle className="sr-only">Command Palette</DialogTitle>
        <DialogDescription className="sr-only">
          Jump to pages, inspect recent alerts, or toggle console settings.
        </DialogDescription>

        <div className="flex items-center border-b border-border px-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Jump to page, alert, or action..."
            className="h-12 border-0 bg-transparent px-3 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
          />
          <kbd className="mr-6 hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground sm:inline-block">
            ESC
          </kbd>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No matching pages, alerts, or actions.
            </div>
          ) : (
            sections.map(([section, entries]) => (
              <div key={section} className="mb-2 last:mb-0">
                <div className="px-2.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                  {section}
                </div>
                <ul role="listbox" className="space-y-0.5">
                  {entries.map(({ item, index }) => {
                    const Icon = item.icon;
                    const active = index === activeIndex;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={active}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={item.onSelect}
                          className={cn(
                            'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors',
                            active
                              ? 'bg-primary/10 text-foreground'
                              : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                          )}
                        >
                          <Icon
                            className={cn(
                              'h-4 w-4 shrink-0',
                              active ? 'text-primary' : 'text-muted-foreground',
                            )}
                            aria-hidden
                          />
                          <span className="min-w-0 flex-1 truncate font-medium">
                            {item.label}
                          </span>
                          {item.badge}
                          {item.hint && !item.badge && (
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {item.hint}
                            </span>
                          )}
                          {active && (
                            <CornerDownLeft
                              className="h-3.5 w-3.5 shrink-0 text-primary"
                              aria-hidden
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
