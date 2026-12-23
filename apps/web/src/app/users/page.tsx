'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { api } from '@/lib/api';
import { relativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AdminUserRecord, UserProfile, UserRole } from '@/lib/types';
import { MfaBadge, RoleBadge } from '@/components/badges';
import { PageHeader, RefreshButton } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

type AccountState = 'ACTIVE' | 'LOCKED' | 'DEACTIVATED';
type ViewMode = 'cards' | 'table';
type ConfirmAction =
  | { kind: 'unlock'; user: AdminUserRecord }
  | { kind: 'reset-mfa'; user: AdminUserRecord }
  | { kind: 'deactivate'; user: AdminUserRecord }
  | { kind: 'activate'; user: AdminUserRecord };

function getAccountState(user: AdminUserRecord): AccountState {
  if (!user.isActive) return 'DEACTIVATED';
  if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
    return 'LOCKED';
  }
  return 'ACTIVE';
}

function generateStrongPassword(length = 16): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*_-+=';
  const all = upper + lower + digits + symbols;

  const pick = (chars: string) => {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return chars[arr[0] % chars.length];
  };

  const result = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (result.length < length) {
    result.push(pick(all));
  }

  for (let i = result.length - 1; i > 0; i--) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const j = arr[0] % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result.join('');
}

function isStrongPassword(pw: string): boolean {
  return (
    pw.length >= 10 &&
    /[A-Z]/.test(pw) &&
    /[a-z]/.test(pw) &&
    /\d/.test(pw) &&
    /[^A-Za-z0-9]/.test(pw)
  );
}

function initialsFromEmail(email: string): string {
  const local = email.split('@')[0] ?? email;
  const parts = local.split(/[._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return local.slice(0, 2).toUpperCase();
}

function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message.trim() ? err.message : fallback;
}

export default function UsersPage() {
  const qc = useQueryClient();

  const [viewMode, setViewMode] = useState<ViewMode>('cards');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [stateFilter, setStateFilter] = useState<'ALL' | AccountState>('ALL');

  const [createOpen, setCreateOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('ANALYST');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [copiedNewPw, setCopiedNewPw] = useState(false);

  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const {
    data: me,
    isLoading: meLoading,
    isError: meError,
    refetch: refetchMe,
  } = useQuery({
    queryKey: ['me'],
    queryFn: () => api<UserProfile>('/auth/me'),
  });

  const isAdmin = me?.role === 'ADMIN';

  const {
    data: users,
    isLoading: usersLoading,
    isError: usersError,
    isFetching: usersFetching,
    refetch: refetchUsers,
  } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => api<AdminUserRecord[]>('/users'),
    enabled: isAdmin,
  });

  const createUserMutation = useMutation({
    mutationFn: () =>
      api<AdminUserRecord>('/users', {
        method: 'POST',
        body: JSON.stringify({
          email: newEmail.trim().toLowerCase(),
          role: newRole,
          password: newPassword,
        }),
      }),
    onSuccess: (created) => {
      setCreateOpen(false);
      setNewEmail('');
      setNewRole('ANALYST');
      setNewPassword('');
      setFeedback({
        type: 'success',
        message: `Provisioned operator ${created.email} (${created.role}).`,
      });
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    },
  });

  const updateUserMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: { role?: UserRole; isActive?: boolean };
    }) =>
      api<AdminUserRecord>(`/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: (updated) => {
      setConfirmAction(null);
      setFeedback({
        type: 'success',
        message: `Updated ${updated.email}.`,
      });
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: errorText(err, 'Failed to update operator.'),
      });
    },
  });

  const unlockMutation = useMutation({
    mutationFn: (id: string) =>
      api<AdminUserRecord>(`/users/${id}/unlock`, { method: 'POST' }),
    onSuccess: (updated) => {
      setConfirmAction(null);
      setFeedback({
        type: 'success',
        message: `Unlocked account ${updated.email}.`,
      });
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: errorText(err, 'Failed to unlock operator.'),
      });
    },
  });

  const resetMfaMutation = useMutation({
    mutationFn: (id: string) =>
      api<AdminUserRecord>(`/users/${id}/reset-mfa`, { method: 'POST' }),
    onSuccess: (updated) => {
      setConfirmAction(null);
      setFeedback({
        type: 'success',
        message: `Reset MFA and revoked active sessions for ${updated.email}.`,
      });
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: errorText(err, 'Failed to reset MFA.'),
      });
    },
  });

  const stats = useMemo(() => {
    const list = users ?? [];
    const total = list.length;
    const mfaEnabled = list.filter((u) => u.mfaEnabled).length;
    const activeSessions = list.reduce((sum, u) => sum + u.activeSessions, 0);
    const locked = list.filter((u) => getAccountState(u) === 'LOCKED').length;
    const inactive = list.filter((u) => !u.isActive).length;
    const mfaPercent = total > 0 ? Math.round((mfaEnabled / total) * 100) : 0;
    return { total, mfaEnabled, mfaPercent, activeSessions, locked, inactive };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (users ?? []).filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      const state = getAccountState(u);
      if (stateFilter !== 'ALL' && state !== stateFilter) return false;
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        (u.lastLoginIp ?? '').toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter, stateFilter]);

  function handleConfirmExecute() {
    if (!confirmAction) return;
    setFeedback(null);
    if (confirmAction.kind === 'unlock') {
      unlockMutation.mutate(confirmAction.user.id);
    } else if (confirmAction.kind === 'reset-mfa') {
      resetMfaMutation.mutate(confirmAction.user.id);
    } else if (confirmAction.kind === 'deactivate') {
      updateUserMutation.mutate({
        id: confirmAction.user.id,
        payload: { isActive: false },
      });
    } else if (confirmAction.kind === 'activate') {
      updateUserMutation.mutate({
        id: confirmAction.user.id,
        payload: { isActive: true },
      });
    }
  }

  const confirmError =
    confirmAction?.kind === 'unlock'
      ? unlockMutation.error
      : confirmAction?.kind === 'reset-mfa'
        ? resetMfaMutation.error
        : confirmAction?.kind === 'deactivate' || confirmAction?.kind === 'activate'
          ? updateUserMutation.error
          : null;

  function openConfirm(action: ConfirmAction) {
    unlockMutation.reset();
    resetMfaMutation.reset();
    updateUserMutation.reset();
    setConfirmAction(action);
  }

  const confirmBusy =
    unlockMutation.isPending || resetMfaMutation.isPending || updateUserMutation.isPending;

  if (meLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="space-y-2">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-3.5 w-80" />
          </div>
          <Skeleton className="h-9 w-36" />
        </div>
        <Skeleton className="h-24 w-full" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (meError) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Team & Access"
          description="IAM operator directory, RBAC role assignments, MFA posture, and account lifecycle."
        />
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-md border border-severity-critical/30 bg-severity-critical/10 px-4 py-3 text-sm text-severity-critical"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Failed to verify your operator permissions.</span>
          </div>
          <Button size="sm" variant="outline" onClick={() => refetchMe()}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Team & Access"
          description="IAM operator directory, RBAC role assignments, MFA posture, and account lifecycle."
        />
        <Card className="surface-tactical mx-auto max-w-lg">
          <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-severity-high/30 bg-severity-high/10 text-severity-high">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-semibold text-foreground">
                Administrator access required
              </h2>
              <p className="text-sm text-muted-foreground">
                Team &amp; IAM management is restricted to operators with the{' '}
                <span className="font-mono text-xs font-semibold text-foreground">ADMIN</span> role.
                You are currently signed in as{' '}
                <span className="font-mono text-xs text-foreground">{me?.role}</span>.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button asChild variant="outline">
                <Link href="/">Return to Overview</Link>
              </Button>
              <Button asChild>
                <Link href="/security">Manage My Security</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Team & Access"
        description="IAM operator directory, MFA compliance tracking, RBAC provisioning, and lockout controls."
      >
        <RefreshButton spinning={usersFetching} onClick={() => refetchUsers()} />
        <Button
          size="sm"
          className="h-8"
          onClick={() => {
            createUserMutation.reset();
            setNewEmail('');
            setNewRole('ANALYST');
            setNewPassword('');
            setShowNewPassword(false);
            setCreateOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          Provision Operator
        </Button>
      </PageHeader>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={cn(
            'flex items-center justify-between gap-3 rounded-md border px-4 py-2.5 text-xs',
            feedback.type === 'error'
              ? 'border-severity-critical/30 bg-severity-critical/10 text-severity-critical'
              : 'border-success/30 bg-success/10 text-success',
          )}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setFeedback(null)}
            className="h-6 px-2 text-xs"
          >
            Dismiss
          </Button>
        </div>
      )}

      {usersError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-md border border-severity-critical/30 bg-severity-critical/10 px-4 py-3 text-sm text-severity-critical"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Failed to load operator directory.</span>
          </div>
          <Button size="sm" variant="outline" onClick={() => refetchUsers()}>
            Retry
          </Button>
        </div>
      )}

      {/* MFA Compliance Progress Banner */}
      <section className="surface-hero rounded-lg p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <h2 className="font-display text-sm font-bold text-foreground">
                Organization MFA Compliance
              </h2>
              {!usersLoading && stats.locked > 0 && (
                <Badge variant="destructive" className="font-mono text-[10px]">
                  {stats.locked} Locked
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {usersLoading
                ? 'Calculating enrollment posture…'
                : `${stats.mfaEnabled} of ${stats.total} operators have RFC 6238 TOTP MFA enabled.`}
            </p>
          </div>
          <div className="font-display text-3xl font-bold tabular-nums text-foreground">
            {usersLoading ? '—' : `${stats.mfaPercent}%`}
          </div>
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              'h-full rounded-full transition-all duration-300',
              stats.mfaPercent >= 80
                ? 'bg-success'
                : stats.mfaPercent >= 40
                  ? 'bg-severity-medium'
                  : 'bg-severity-high',
            )}
            style={{ width: `${stats.mfaPercent}%` }}
          />
        </div>
      </section>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="surface-tactical">
          <CardContent className="flex items-center justify-between p-4">
            <div className="space-y-0.5">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Total Operators
              </div>
              {usersLoading ? (
                <Skeleton className="h-7 w-14" />
              ) : (
                <div className="font-display text-2xl font-bold tabular-nums text-foreground">
                  {stats.total}
                </div>
              )}
              <div className="font-mono text-[10px] text-muted-foreground">
                {stats.total - stats.inactive} active accounts
              </div>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-muted text-primary">
              <Users className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="surface-tactical">
          <CardContent className="flex items-center justify-between p-4">
            <div className="space-y-0.5">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                MFA Enrolled
              </div>
              {usersLoading ? (
                <Skeleton className="h-7 w-14" />
              ) : (
                <div className="font-display text-2xl font-bold tabular-nums text-foreground">
                  {stats.mfaEnabled}
                </div>
              )}
              <div className="font-mono text-[10px] text-muted-foreground">
                {stats.total - stats.mfaEnabled} pending enrollment
              </div>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-success/30 bg-success/10 text-success">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="surface-tactical">
          <CardContent className="flex items-center justify-between p-4">
            <div className="space-y-0.5">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Active Sessions
              </div>
              {usersLoading ? (
                <Skeleton className="h-7 w-14" />
              ) : (
                <div className="font-display text-2xl font-bold tabular-nums text-foreground">
                  {stats.activeSessions}
                </div>
              )}
              <div className="font-mono text-[10px] text-muted-foreground">
                Valid JTI tokens issued
              </div>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-muted text-primary">
              <Laptop className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="surface-tactical">
          <CardContent className="flex items-center justify-between p-4">
            <div className="space-y-0.5">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Locked / Inactive
              </div>
              {usersLoading ? (
                <Skeleton className="h-7 w-14" />
              ) : (
                <div className="font-display text-2xl font-bold tabular-nums text-foreground">
                  {stats.locked + stats.inactive}
                </div>
              )}
              <div className="font-mono text-[10px] tabular-nums text-muted-foreground">
                {stats.locked} locked · {stats.inactive} deactivated
              </div>
            </div>
            <div
              className={cn(
                'flex h-9 w-9 items-center justify-center rounded-md border border-border bg-muted',
                stats.locked > 0 ? 'text-severity-critical' : 'text-muted-foreground',
              )}
            >
              <Lock className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Toolbar + View Switcher */}
      <div className="surface-tactical flex flex-wrap items-center justify-between gap-3 rounded-lg p-3.5">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full max-w-xs">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search email, role, or IP…"
              aria-label="Search operators"
              className="h-8 pl-8 text-xs"
            />
          </div>

          <div className="w-36">
            <Select
              value={roleFilter}
              onValueChange={(v) => setRoleFilter(v as 'ALL' | UserRole)}
            >
              <SelectTrigger className="h-8 text-xs" aria-label="Filter by role">
                <SelectValue placeholder="All roles" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Roles</SelectItem>
                <SelectItem value="ADMIN">Admin</SelectItem>
                <SelectItem value="ANALYST">Analyst</SelectItem>
                <SelectItem value="VIEWER">Viewer</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="w-40">
            <Select
              value={stateFilter}
              onValueChange={(v) => setStateFilter(v as 'ALL' | AccountState)}
            >
              <SelectTrigger className="h-8 text-xs" aria-label="Filter by account state">
                <SelectValue placeholder="All states" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All States</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="LOCKED">Locked</SelectItem>
                <SelectItem value="DEACTIVATED">Deactivated</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {usersLoading ? '…' : `${filteredUsers.length} / ${stats.total}`}
          </span>

          <div
            role="group"
            aria-label="Operator view mode"
            className="inline-flex h-8 items-center rounded-md border border-border bg-card p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={cn(
                'inline-flex h-full items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors',
                viewMode === 'cards'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Operator Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={cn(
                'inline-flex h-full items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors',
                viewMode === 'table'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <List className="h-3.5 w-3.5" />
              Table
            </button>
          </div>
        </div>
      </div>

      {/* Directory Content */}
      {viewMode === 'cards' ? (
        usersLoading ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-48 w-full" />
            ))}
          </div>
        ) : filteredUsers.length === 0 ? (
          <Card className="border-dashed py-12 text-center text-sm text-muted-foreground">
            {search || roleFilter !== 'ALL' || stateFilter !== 'ALL'
              ? 'No operators match the active filters.'
              : 'No operators provisioned yet.'}
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filteredUsers.map((user) => {
              const isSelf = user.id === me.id;
              const state = getAccountState(user);
              return (
                <Card
                  key={user.id}
                  className={cn(
                    'surface-tactical flex flex-col justify-between gap-3 p-4',
                    isSelf && 'border-primary/40',
                  )}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-primary/25 bg-primary/10 font-mono text-xs font-bold text-primary">
                          {initialsFromEmail(user.email)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-display text-sm font-semibold text-foreground">
                              {user.email.split('@')[0]}
                            </span>
                            {isSelf && (
                              <Badge variant="outline" className="rounded-sm text-[10px]">
                                You
                              </Badge>
                            )}
                          </div>
                          <div className="truncate font-mono text-[11px] text-muted-foreground">
                            {user.email}
                          </div>
                        </div>
                      </div>
                      <StateBadge state={state} />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <RoleBadge role={user.role} />
                        <MfaBadge enabled={user.mfaEnabled} />
                      </div>
                      <Select
                        value={user.role}
                        disabled={isSelf || updateUserMutation.isPending}
                        onValueChange={(nextRole) => {
                          if (nextRole !== user.role) {
                            setFeedback(null);
                            updateUserMutation.mutate({
                              id: user.id,
                              payload: { role: nextRole as UserRole },
                            });
                          }
                        }}
                      >
                        <SelectTrigger
                          className="h-7 w-28 text-xs"
                          aria-label={`Change role for ${user.email}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ADMIN">ADMIN</SelectItem>
                          <SelectItem value="ANALYST">ANALYST</SelectItem>
                          <SelectItem value="VIEWER">VIEWER</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-md border border-border/80 bg-muted/35 p-2.5 text-[11px]">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                          Last Sign-In
                        </div>
                        <div className="mt-0.5 truncate font-mono text-foreground">
                          {user.lastLoginIp ?? 'Never'}
                        </div>
                        {user.lastLoginAt && (
                          <div className="font-mono text-[10px] text-muted-foreground">
                            {relativeTime(user.lastLoginAt)}
                          </div>
                        )}
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                          Sessions
                        </div>
                        <div className="mt-0.5 font-display text-base font-bold tabular-nums text-foreground">
                          {user.activeSessions}
                        </div>
                        {state === 'LOCKED' && (
                          <div className="font-mono text-[10px] text-severity-critical">
                            {user.failedLoginAttempts} failed
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-border/60 pt-2.5">
                    {state === 'LOCKED' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openConfirm({ kind: 'unlock', user })}
                        className="h-7 px-2 text-xs"
                      >
                        <Unlock className="h-3 w-3" />
                        Unlock
                      </Button>
                    )}
                    {user.mfaEnabled && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openConfirm({ kind: 'reset-mfa', user })}
                        className="h-7 px-2 text-xs"
                      >
                        <KeyRound className="h-3 w-3" />
                        Reset MFA
                      </Button>
                    )}
                    {!isSelf &&
                      (user.isActive ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => openConfirm({ kind: 'deactivate', user })}
                          className="h-7 px-2 text-xs text-severity-critical hover:bg-severity-critical/10 hover:text-severity-critical"
                        >
                          <UserX className="h-3 w-3" />
                          Deactivate
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => openConfirm({ kind: 'activate', user })}
                          className="h-7 px-2 text-xs"
                        >
                          <UserCheck className="h-3 w-3" />
                          Activate
                        </Button>
                      ))}
                  </div>
                </Card>
              );
            })}
          </div>
        )
      ) : (
        <Card className="surface-tactical overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-xs">Operator</TableHead>
                <TableHead className="text-xs">Role</TableHead>
                <TableHead className="text-xs">State</TableHead>
                <TableHead className="text-xs">MFA</TableHead>
                <TableHead className="text-xs">Last Login</TableHead>
                <TableHead className="text-right text-xs">Sessions</TableHead>
                <TableHead className="text-right text-xs">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {usersLoading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <TableRow key={idx}>
                    <TableCell colSpan={7}>
                      <Skeleton className="h-7 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : filteredUsers.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={7} className="py-12 text-center text-sm text-muted-foreground">
                    {search || roleFilter !== 'ALL' || stateFilter !== 'ALL'
                      ? 'No operators match the active filters.'
                      : 'No operators provisioned yet.'}
                  </TableCell>
                </TableRow>
              ) : (
                filteredUsers.map((user) => {
                  const isSelf = user.id === me.id;
                  const state = getAccountState(user);
                  return (
                    <TableRow key={user.id}>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-medium text-foreground">{user.email}</span>
                          {isSelf && (
                            <Badge variant="outline" className="rounded-sm text-[10px]">
                              You
                            </Badge>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          Joined {new Date(user.createdAt).toLocaleDateString()}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <RoleBadge role={user.role} />
                          <Select
                            value={user.role}
                            disabled={isSelf || updateUserMutation.isPending}
                            onValueChange={(nextRole) => {
                              if (nextRole !== user.role) {
                                setFeedback(null);
                                updateUserMutation.mutate({
                                  id: user.id,
                                  payload: { role: nextRole as UserRole },
                                });
                              }
                            }}
                          >
                            <SelectTrigger
                              className="h-7 w-28 text-xs"
                              aria-label={`Change role for ${user.email}`}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="ADMIN">ADMIN</SelectItem>
                              <SelectItem value="ANALYST">ANALYST</SelectItem>
                              <SelectItem value="VIEWER">VIEWER</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </TableCell>
                      <TableCell>
                        <StateBadge state={state} />
                        {state === 'LOCKED' && (
                          <div className="mt-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
                            {user.failedLoginAttempts} failed
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <MfaBadge enabled={user.mfaEnabled} />
                      </TableCell>
                      <TableCell>
                        {user.lastLoginAt ? (
                          <div>
                            <div className="font-mono text-xs text-foreground">
                              {user.lastLoginIp ?? 'Unknown IP'}
                            </div>
                            <div
                              className="font-mono text-[11px] text-muted-foreground"
                              title={new Date(user.lastLoginAt).toLocaleString()}
                            >
                              {relativeTime(user.lastLoginAt)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">Never</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-medium tabular-nums text-foreground">
                        {user.activeSessions}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {state === 'LOCKED' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => openConfirm({ kind: 'unlock', user })}
                              className="h-7 px-2 text-xs"
                            >
                              <Unlock className="h-3 w-3" />
                              Unlock
                            </Button>
                          )}
                          {user.mfaEnabled && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => openConfirm({ kind: 'reset-mfa', user })}
                              className="h-7 px-2 text-xs"
                            >
                              <KeyRound className="h-3 w-3" />
                              Reset MFA
                            </Button>
                          )}
                          {!isSelf &&
                            (user.isActive ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => openConfirm({ kind: 'deactivate', user })}
                                className="h-7 px-2 text-xs text-severity-critical hover:bg-severity-critical/10 hover:text-severity-critical"
                              >
                                <UserX className="h-3 w-3" />
                                Deactivate
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => openConfirm({ kind: 'activate', user })}
                                className="h-7 px-2 text-xs"
                              >
                                <UserCheck className="h-3 w-3" />
                                Activate
                              </Button>
                            ))}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* Dialog: Provision Operator */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Provision Operator</DialogTitle>
            <DialogDescription>
              Create a new console operator account with a strong initial password and RBAC role.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFeedback(null);
              createUserMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label htmlFor="new-user-email" className="text-xs font-medium text-foreground">
                Work email
              </label>
              <Input
                id="new-user-email"
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="analyst@company.com"
                required
                maxLength={254}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="new-user-role" className="text-xs font-medium text-foreground">
                Role
              </label>
              <Select value={newRole} onValueChange={(v) => setNewRole(v as UserRole)}>
                <SelectTrigger id="new-user-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ADMIN">ADMIN — Full platform &amp; IAM control</SelectItem>
                  <SelectItem value="ANALYST">ANALYST — Triage alerts &amp; incidents</SelectItem>
                  <SelectItem value="VIEWER">VIEWER — Read-only telemetry access</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="new-user-pw" className="text-xs font-medium text-foreground">
                  Initial password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setNewPassword(generateStrongPassword());
                    setShowNewPassword(true);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  <RefreshCw className="h-3 w-3" />
                  Generate strong
                </button>
              </div>
              <div className="flex gap-1.5">
                <div className="relative flex-1">
                  <Input
                    id="new-user-pw"
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="10+ chars, mixed case, digit, symbol"
                    className="pr-9 font-mono text-xs"
                    required
                    maxLength={128}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((p) => !p)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showNewPassword ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={!newPassword}
                  aria-label="Copy initial password"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(newPassword);
                      setCopiedNewPw(true);
                      window.setTimeout(() => setCopiedNewPw(false), 2000);
                    } catch {
                      // Clipboard unavailable
                    }
                  }}
                >
                  {copiedNewPw ? (
                    <Check className="h-4 w-4 text-success" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Requires 10+ characters, uppercase, lowercase, number, and symbol.
              </p>
              {newPassword.length > 0 && !isStrongPassword(newPassword) && (
                <p className="text-[11px] text-severity-critical">
                  Password does not meet all complexity rules yet.
                </p>
              )}
            </div>

            {createUserMutation.isError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-severity-critical/30 bg-severity-critical/10 px-3 py-2 text-xs text-severity-critical"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {errorText(createUserMutation.error, 'Failed to provision operator.')}
                </span>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  createUserMutation.isPending ||
                  !newEmail.trim() ||
                  !isStrongPassword(newPassword)
                }
              >
                {createUserMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Provisioning…
                  </>
                ) : (
                  'Create Operator'
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Security Action Confirmation */}
      <Dialog
        open={!!confirmAction}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
      >
        <DialogContent className="max-w-md">
          {confirmAction && (
            <>
              <DialogHeader>
                <DialogTitle className="font-display">
                  {confirmAction.kind === 'unlock'
                    ? 'Unlock operator account?'
                    : confirmAction.kind === 'reset-mfa'
                      ? 'Reset operator MFA?'
                      : confirmAction.kind === 'deactivate'
                        ? 'Deactivate operator account?'
                        : 'Reactivate operator account?'}
                </DialogTitle>
                <DialogDescription>
                  {confirmAction.kind === 'unlock' &&
                    `Clears failed login attempts and removes the temporary lockout for ${confirmAction.user.email}.`}
                  {confirmAction.kind === 'reset-mfa' &&
                    `Disables TOTP MFA, deletes recovery backup codes, and revokes all active sessions for ${confirmAction.user.email}.`}
                  {confirmAction.kind === 'deactivate' &&
                    `Blocks sign-in and immediately revokes all active sessions for ${confirmAction.user.email}.`}
                  {confirmAction.kind === 'activate' &&
                    `Restores console sign-in access for ${confirmAction.user.email}.`}
                </DialogDescription>
              </DialogHeader>
              {confirmError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-severity-critical/30 bg-severity-critical/10 px-3 py-2 text-xs text-severity-critical"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{errorText(confirmError, 'Action failed. Please try again.')}</span>
                </div>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={confirmBusy}
                  onClick={() => setConfirmAction(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant={
                    confirmAction.kind === 'reset-mfa' ||
                    confirmAction.kind === 'deactivate'
                      ? 'destructive'
                      : 'default'
                  }
                  disabled={confirmBusy}
                  onClick={handleConfirmExecute}
                >
                  {confirmBusy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Processing…
                    </>
                  ) : confirmAction.kind === 'unlock' ? (
                    'Unlock Account'
                  ) : confirmAction.kind === 'reset-mfa' ? (
                    'Reset MFA'
                  ) : confirmAction.kind === 'deactivate' ? (
                    'Deactivate'
                  ) : (
                    'Activate'
                  )}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StateBadge({ state }: { state: AccountState }) {
  if (state === 'DEACTIVATED') {
    return (
      <Badge
        variant="outline"
        className="rounded-sm border-border bg-muted font-mono text-[10px] uppercase tracking-wider text-muted-foreground"
      >
        Deactivated
      </Badge>
    );
  }
  if (state === 'LOCKED') {
    return (
      <Badge
        variant="destructive"
        className="rounded-sm border-severity-critical/30 bg-severity-critical/10 font-mono text-[10px] uppercase tracking-wider text-severity-critical"
      >
        Locked
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="rounded-sm border-success/30 bg-success/10 font-mono text-[10px] uppercase tracking-wider text-success"
    >
      Active
    </Badge>
  );
}
